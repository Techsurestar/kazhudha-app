-- Migration 011: Create xp_transactions ledger table, RLS, and automatic triggers
-- 1. Create xp_transactions ledger table
CREATE TABLE IF NOT EXISTS public.xp_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL CHECK (amount > 0),
    source_type TEXT NOT NULL, -- 'HAND_WIN' | 'HAND_POSITION' | 'TOURNAMENT_WIN' | 'ACHIEVEMENT' | 'DAILY_BONUS'
    reference_id TEXT,         -- match_id, hand_id, or achievement_id
    description TEXT,          -- "1st place escape in Hand #4"
    created_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Idempotency constraint prevents duplicate rewards
    CONSTRAINT unique_user_reward UNIQUE (user_id, source_type, reference_id)
);

CREATE INDEX IF NOT EXISTS idx_xp_transactions_user ON public.xp_transactions(user_id, created_at DESC);

ALTER TABLE public.xp_transactions ENABLE ROW LEVEL SECURITY;

-- 2. Read: Users can view their own transactions
DROP POLICY IF EXISTS "Users can view their own XP history" ON public.xp_transactions;
CREATE POLICY "Users can view their own XP history"
ON public.xp_transactions
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

-- ============================================================================
-- 3. HYBRID XP TRIGGER: Individual Hand XP + Tournament Bonus
-- Only executes when matches.status changes to 'COMPLETED'
-- ============================================================================

CREATE OR REPLACE FUNCTION public.trg_award_completed_match_xp()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    rec RECORD;
    v_hand_xp INTEGER;
    v_tourney_xp INTEGER;
BEGIN
    -- 1. Guard Condition: Only run when status transitions to 'COMPLETED'
    -- If a match is 'ABANDONED' or stays 'IN_PROGRESS', this trigger does nothing!
    IF NEW.status = 'COMPLETED' AND (OLD.status IS NULL OR OLD.status != 'COMPLETED') THEN
        
        -- ====================================================================
        -- STEP A: ITEMIZE & AWARD XP FOR EACH COMPLETED HAND IN THIS MATCH
        -- ====================================================================
        FOR rec IN
            SELECT 
                mhs.id AS score_id,
                mh.id AS hand_id,
                mh.hand_number,
                mp.user_id,
                mhs.score_awarded,
                mhs.escape_rank
            FROM public.match_hand_scores mhs
            JOIN public.match_hands mh ON mh.id = mhs.hand_id
            JOIN public.match_participants mp ON mp.id = mhs.participant_id
            WHERE mh.match_id = NEW.id
              AND mp.user_id IS NOT NULL -- Only human authenticated players
            ORDER BY mh.hand_number ASC
        LOOP
            -- Map hand score to XP (from Kazhudha hand rules):
            -- 1st Escape (20 pts) -> 12 XP
            -- 2nd Escape (15 pts) ->  8 XP
            -- 3rd Escape (10 pts) ->  5 XP
            -- 4th Escape / Kazhudha (0 pts) -> 2 XP
            CASE rec.score_awarded
                WHEN 20 THEN v_hand_xp := 12;
                WHEN 15 THEN v_hand_xp := 8;
                WHEN 10 THEN v_hand_xp := 5;
                WHEN 0  THEN v_hand_xp := 2;
                ELSE v_hand_xp := 2;
            END CASE;

            -- Insert granular hand ledger entry
            INSERT INTO public.xp_transactions (
                user_id,
                amount,
                source_type,
                reference_id,
                description
            )
            VALUES (
                rec.user_id,
                v_hand_xp,
                'HAND_POSITION',
                rec.score_id::text, -- Unique per player per hand
                'Hand #' || rec.hand_number || ' - ' || rec.score_awarded || ' pts'
            )
            ON CONFLICT (user_id, source_type, reference_id) DO NOTHING;

        END LOOP;

        -- ====================================================================
        -- STEP B: AWARD TOURNAMENT FINAL PLACEMENT BONUS
        -- ====================================================================
        FOR rec IN
            SELECT 
                mp.id AS participant_id,
                mp.user_id,
                mp.final_rank
            FROM public.match_participants mp
            WHERE mp.match_id = NEW.id
              AND mp.user_id IS NOT NULL
        LOOP
            -- Tournament Placement Bonus
            CASE rec.final_rank
                WHEN 1 THEN v_tourney_xp := 100;
                WHEN 2 THEN v_tourney_xp := 50;
                WHEN 3 THEN v_tourney_xp := 25;
                WHEN 4 THEN v_tourney_xp := 10;
                ELSE v_tourney_xp := 10;
            END CASE;

            -- Insert tournament ledger entry
            INSERT INTO public.xp_transactions (
                user_id,
                amount,
                source_type,
                reference_id,
                description
            )
            VALUES (
                rec.user_id,
                v_tourney_xp,
                'TOURNAMENT_WIN',
                NEW.id::text,
                'Tournament Final Rank #' || COALESCE(rec.final_rank, 4)
            )
            ON CONFLICT (user_id, source_type, reference_id) DO NOTHING;

            -- Step C: Update match_participants.xp_earned for historical UI
            UPDATE public.match_participants
            SET xp_earned = (
                SELECT COALESCE(SUM(amount), 0)
                FROM public.xp_transactions
                WHERE user_id = rec.user_id
                  AND (
                      (source_type = 'TOURNAMENT_WIN' AND reference_id = NEW.id::text)
                      OR (source_type = 'HAND_POSITION' AND reference_id IN (
                          SELECT mhs.id::text 
                          FROM public.match_hand_scores mhs
                          JOIN public.match_hands mh ON mh.id = mhs.hand_id
                          WHERE mh.match_id = NEW.id AND mhs.participant_id = rec.participant_id
                      ))
                  )
            )
            WHERE id = rec.participant_id;

        END LOOP;

    END IF;

    RETURN NEW;
END;
$$;

-- Bind trigger to matches table
DROP TRIGGER IF EXISTS on_match_completed_award_all_xp ON public.matches;

CREATE TRIGGER on_match_completed_award_all_xp
AFTER UPDATE ON public.matches
FOR EACH ROW
EXECUTE FUNCTION public.trg_award_completed_match_xp();

-- ============================================================================
-- 4. AUTOMATIC SYNC TRIGGER: xp_transactions -> profiles.xp
-- Keeps profiles.xp (the read cache) atomically synchronized with the ledger
-- ============================================================================
CREATE OR REPLACE FUNCTION public.sync_profile_xp_on_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    UPDATE public.profiles
    SET 
        xp = COALESCE(xp, 0) + NEW.amount,
        updated_at = NOW()
    WHERE id = NEW.user_id;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_profile_xp ON public.xp_transactions;

CREATE TRIGGER trg_sync_profile_xp
AFTER INSERT ON public.xp_transactions
FOR EACH ROW
EXECUTE FUNCTION public.sync_profile_xp_on_insert();
