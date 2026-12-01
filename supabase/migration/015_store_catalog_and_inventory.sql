-- 1. Supported item categories
CREATE TYPE store_item_type AS ENUM (
    'AVATAR',
    'CARD_BACK',
    'TABLE_THEME',
    'ACCESSORY',
    'EMOTE'
);

-- 2. Unified Store Catalog Table
CREATE TABLE public.store_items (
    id VARCHAR(50) PRIMARY KEY,              -- e.g. 'avatar_cool_donkey', 'cardback_gold_trim'
    item_type store_item_type NOT NULL,       -- Category filter
    name VARCHAR(100) NOT NULL,
    description TEXT,
    asset_url TEXT NOT NULL,                  -- Main image/sprite/svg
    preview_url TEXT,                         -- Optional thumbnail / preview render
    price_coins INTEGER NOT NULL DEFAULT 0 CHECK (price_coins >= 0),
    is_default BOOLEAN NOT NULL DEFAULT false, -- Free for every new player
    is_active BOOLEAN NOT NULL DEFAULT true,   -- Soft-delete / seasonal retiring
    sort_order INTEGER NOT NULL DEFAULT 0,
    metadata JSONB DEFAULT '{}'::jsonb,        -- Category-specific attributes
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_store_items_type ON public.store_items(item_type, is_active);

CREATE TABLE public.user_inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    item_id VARCHAR(50) NOT NULL REFERENCES public.store_items(id) ON DELETE RESTRICT,
    coins_paid INTEGER NOT NULL DEFAULT 0 CHECK (coins_paid >= 0),
    purchased_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_user_inventory_item UNIQUE (user_id, item_id)
);

CREATE INDEX idx_user_inventory_user ON public.user_inventory(user_id);

ALTER TABLE public.store_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_inventory ENABLE ROW LEVEL SECURITY;

-- Active catalog is publicly viewable by guests & players
CREATE POLICY "Public read active store items"
    ON public.store_items FOR SELECT
    USING (is_active = true);

-- Players can only read their own inventory
CREATE POLICY "Users can view own inventory"
    ON public.user_inventory FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

INSERT INTO public.store_items (id, item_type, name, asset_url, price_coins, is_default, sort_order)
VALUES
    -- Avatars
    ('avatar_royal_donkey',    'AVATAR', 'Royal',    '/avatar/royal-donkey.webp',       2000,   false,  15),
    ('avatar_pirate_donkey', 'AVATAR', 'Pirate', '/avatar/pirate-donkey.webp', 2000,   false,  14),
    ('avatar_astronaut_donkey',     'AVATAR', 'Astronaut',     '/avatar/astronaut-donkey.webp',      2000, false, 13),
    ('avatar_wise_donkey',    'AVATAR', 'Wise',    '/avatar/wise-donkey.webp',  2000, false, 12),
    ('avatar_tropical_donkey',    'AVATAR', 'Tropical',    '/avatar/tropical-donkey.webp',  2000, false, 11),
    ('avatar_cowboy_donkey',    'AVATAR', 'Cowboy',    '/avatar/cowboy-donkey.webp',       1000,   false,  10),
    ('avatar_hawaiian_donkey', 'AVATAR', 'Hawaiian', '/avatar/hawaiian-donkey.webp', 1000,   false,  9),
    ('avatar_magician_donkey',     'AVATAR', 'Magician',     '/avatar/magician-donkey.webp',      1000, false, 8),
    ('avatar_garden_donkey',    'AVATAR', 'Garden',    '/avatar/garden-donkey.webp',  1000, false, 7),
    ('avatar_biker_donkey',    'AVATAR', 'Biker',    '/avatar/biker-donkey.webp',  1000, false, 6),
    ('avatar_gamer_donkey',    'AVATAR', 'Gamer',    '/avatar/gamer-donkey.webp',       500,   false,  5),
    ('avatar_scholar_donkey', 'AVATAR', 'Scholar', '/avatar/scholar-donkey.webp', 500,   false,  4),
    ('avatar_sporty_donkey',     'AVATAR', 'Sporty',     '/avatar/sporty-donkey.webp',      500, false, 3),
    ('avatar_street_donkey',    'AVATAR', 'Street',    '/avatar/street-donkey.webp',  500, false, 2),
    ('avatar_cool_donkey',    'AVATAR', 'Cool',    '/avatar/avatar.webp',  0, true, 1),
    
    -- Future Card Backs (Ready whenever you want them)
    ('cardback_classic_red',  'CARD_BACK', 'Classic Red',  '/assets/cards/red_back.webp', 0,   true,  10),
    ('cardback_gold_dragon',  'CARD_BACK', 'Gold Dragon',  '/assets/cards/gold_dragon.webp', 400, false, 11),
    
    -- Future Table Felts
    ('table_casino_green',    'TABLE_THEME', 'Emerald Felt', '/assets/tables/green.webp', 0,   true,  20),
    ('table_midnight_saloon', 'TABLE_THEME', 'Midnight Saloon', '/assets/tables/purple.webp', 300, false, 21)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.purchase_store_item(
    p_user_id UUID,
    p_item_id VARCHAR(50)
)
RETURNS TABLE (
    success BOOLEAN,
    new_balance BIGINT,
    item_type store_item_type,
    message TEXT
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_item RECORD;
    v_current_coins BIGINT;
    v_already_owned BOOLEAN;
BEGIN
    -- 1. Check if item exists & is active
    SELECT * INTO v_item
    FROM public.store_items
    WHERE id = p_item_id AND is_active = true;

    IF NOT FOUND THEN
        RETURN QUERY SELECT FALSE, 0::BIGINT, NULL::store_item_type, 'Item not found or unavailable';
        RETURN;
    END IF;

    -- 2. Check if already owned
    SELECT EXISTS (
        SELECT 1 FROM public.user_inventory 
        WHERE user_id = p_user_id AND item_id = p_item_id
    ) INTO v_already_owned;

    IF v_already_owned THEN
        RETURN QUERY SELECT FALSE, 0::BIGINT, v_item.item_type, 'Item already owned';
        RETURN;
    END IF;

    -- 3. Lock profile row & check coin balance
    SELECT coins INTO v_current_coins
    FROM public.profiles
    WHERE id = p_user_id
    FOR UPDATE;

    IF v_current_coins < v_item.price_coins THEN
        RETURN QUERY SELECT FALSE, v_current_coins, v_item.item_type, 'Insufficient coins';
        RETURN;
    END IF;

    -- 4. Deduct coins from profile
    UPDATE public.profiles
    SET coins = coins - v_item.price_coins,
        updated_at = now()
    WHERE id = p_user_id;

    -- 5. Add to player's inventory
    INSERT INTO public.user_inventory (user_id, item_id, coins_paid)
    VALUES (p_user_id, p_item_id, v_item.price_coins);

    -- 6. Log transaction into coin ledger (if coin_transactions exists)
    IF v_item.price_coins > 0 THEN
        PERFORM public.transact_player_coins(
            p_user_id,
            -v_item.price_coins,
            'SPENT'::coin_tx_category,
            'STORE_PURCHASE'::coin_tx_type,
            'Purchased: ' || v_item.name,
            v_item.id,
            'buy_' || p_user_id || '_' || v_item.id
        );
    END IF;

    RETURN QUERY SELECT TRUE, (v_current_coins - v_item.price_coins), v_item.item_type, 'Item purchased successfully';
END;
$$;