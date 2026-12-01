-- 1. Create Transaction Category & Type Enumerations
CREATE TYPE coin_tx_category AS ENUM ('EARNED', 'SPENT', 'REFUNDED', 'ADJUSTED', 'PURCHASED');
CREATE TYPE coin_tx_type AS ENUM (
    'MATCH_WIN',
    'ACHIEVEMENT_REWARD',
    'STORE_PURCHASE',
    'TOURNAMENT_ENTRY',
    'ADMIN_GRANT',
    'ADMIN_DEDUCT'
);

-- 2. Create the Ledger Table
CREATE TABLE public.coin_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    amount BIGINT NOT NULL CHECK (amount != 0), -- Positive for earnings, negative for spendings
    balance_before BIGINT NOT NULL CHECK (balance_before >= 0),
    balance_after BIGINT NOT NULL CHECK (balance_after >= 0),
    category coin_tx_category NOT NULL,
    transaction_type coin_tx_type NOT NULL,
    reference_id VARCHAR(100), -- match_id, item_id, achievement_id, etc.
    description TEXT NOT NULL,
    idempotency_key VARCHAR(120) UNIQUE, -- Prevents duplicate transactions
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Indexes for fast query performance
CREATE INDEX idx_coin_tx_user_created ON public.coin_transactions (user_id, created_at DESC);
CREATE INDEX idx_coin_tx_reference ON public.coin_transactions (reference_id);
CREATE INDEX idx_coin_tx_type ON public.coin_transactions (transaction_type);

-- 4. Row Level Security
ALTER TABLE public.coin_transactions ENABLE ROW LEVEL SECURITY;
-- Players can only read their own transactions
CREATE POLICY "Users can view their own coin transactions"
    ON public.coin_transactions FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);
-- Only backend service-role or database functions can insert/modify transactions
CREATE POLICY "Service role manages coin transactions"
    ON public.coin_transactions FOR ALL
    TO service_role
    USING (true);

CREATE OR REPLACE FUNCTION public.transact_player_coins(
    p_user_id UUID,
    p_amount BIGINT,
    p_category coin_tx_category,
    p_tx_type coin_tx_type,
    p_description TEXT,
    p_reference_id VARCHAR(100) DEFAULT NULL,
    p_idempotency_key VARCHAR(120) DEFAULT NULL,
    p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS TABLE (
    transaction_id UUID,
    new_balance BIGINT,
    already_processed BOOLEAN
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_current_balance BIGINT;
    v_new_balance BIGINT;
    v_tx_id UUID;
BEGIN
    -- 1. Idempotency Check: Return existing record if already handled
    IF p_idempotency_key IS NOT NULL THEN
        SELECT id, balance_after INTO v_tx_id, v_new_balance
        FROM public.coin_transactions
        WHERE idempotency_key = p_idempotency_key;
        
        IF FOUND THEN
            RETURN QUERY SELECT v_tx_id, v_new_balance, TRUE;
            RETURN;
        END IF;
    END IF;

    -- 2. Lock the user's profile row to serialize concurrent writes
    SELECT coins INTO v_current_balance
    FROM public.profiles
    WHERE id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Profile with ID % not found', p_user_id;
    END IF;

    -- 3. Validate sufficient balance on debit
    v_new_balance := v_current_balance + p_amount;
    IF v_new_balance < 0 THEN
        RAISE EXCEPTION 'Insufficient coins: requested %, current %', ABS(p_amount), v_current_balance;
    END IF;

    -- 4. Update the profiles cache
    UPDATE public.profiles
    SET coins = v_new_balance,
        updated_at = now()
    WHERE id = p_user_id;

    -- 5. Insert audit ledger entry
    INSERT INTO public.coin_transactions (
        user_id,
        amount,
        balance_before,
        balance_after,
        category,
        transaction_type,
        reference_id,
        description,
        idempotency_key,
        metadata
    )
    VALUES (
        p_user_id,
        p_amount,
        v_current_balance,
        v_new_balance,
        p_category,
        p_tx_type,
        p_reference_id,
        p_description,
        p_idempotency_key,
        p_metadata
    )
    RETURNING id INTO v_tx_id;

    RETURN QUERY SELECT v_tx_id, v_new_balance, FALSE;
END;
$$;