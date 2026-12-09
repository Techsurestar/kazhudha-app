-- Add female versions of avatar

delete from store_items where id in ('avatar_street_donkey', 'avatar_sporty_donkey','avatar_garden_donkey','avatar_hawaiian_donkey','avatar_astronaut_donkey','avatar_tropical_donkey');

INSERT INTO public.store_items (id, item_type, name, asset_url, price_coins, is_default, sort_order)
VALUES
    -- Avatars
    ('avatar_winking_donkey',    'AVATAR', 'Winking',    '/avatar/winking.webp',       500,   false,  2),
    ('avatar_graduate_donkey', 'AVATAR', 'Graduate', '/avatar/graduate.webp', 500,   false,  3),
    ('avatar_stylish_donkey',     'AVATAR', 'Stylish',     '/avatar/stylish.webp',      1000, false, 7),
    ('avatar_admirable_donkey',    'AVATAR', 'Admirer',    '/avatar/admirable.webp',  1000, false, 9),
    ('avatar_holiday_donkey',    'AVATAR', 'Holiday',    '/avatar/holiday.webp',  2000, false, 13),
    ('avatar_traditional_donkey',    'AVATAR', 'Traditional',    '/avatar/traditional.webp',       2000,   false,  11)
ON CONFLICT (id) DO NOTHING;
