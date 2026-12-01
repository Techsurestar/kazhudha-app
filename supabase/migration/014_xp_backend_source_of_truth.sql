-- Migration 014: Move match XP calculation to backend as single source of truth
-- 1. Drop the old DB trigger that hardcoded 12/8/5/2 hand XP and 100/50/25/10 tournament XP
DROP TRIGGER IF EXISTS on_match_completed_award_all_xp ON public.matches;
DROP FUNCTION IF EXISTS public.trg_award_completed_match_xp();

-- 2. Allow backend service_role to manage xp_transactions (matching coin_transactions)
DROP POLICY IF EXISTS "Service role manages xp transactions" ON public.xp_transactions;
CREATE POLICY "Service role manages xp transactions"
    ON public.xp_transactions FOR ALL
    TO service_role
    USING (true);

-- Note: `trg_sync_profile_xp` (AFTER INSERT ON public.xp_transactions) remains active
-- so backend inserts into `public.xp_transactions` atomically increment `public.profiles.xp`.
