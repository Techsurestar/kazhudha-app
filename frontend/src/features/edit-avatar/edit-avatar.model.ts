export type AvatarFilterTab = 'all' | 'unlocked' | 'premium';

export interface StoreAvatarRow {
  id: string;
  item_type: 'AVATAR';
  name: string;
  description?: string | null;
  asset_url: string;
  preview_url?: string | null;
  price_coins: number;
  is_default: boolean;
  is_active?: boolean;
  sort_order: number;
  metadata?: Record<string, any> | null;
}

export interface AvatarCatalogItem extends StoreAvatarRow {
  unlocked: boolean;
  isPremium: boolean;
}

export interface AvatarSaveEvent {
  id: string;
  name: string;
  assetUrl: string;
}

export interface AvatarUnlockEvent {
  item: AvatarCatalogItem;
  newBalance: number;
}

/**
 * Fallback/initial avatar catalog matching `public.store_items` rows in
 * `supabase/migration/015_store_catalog_and_inventory.sql`.
 * Note: No real-money premium avatars have been added yet (`is_premium` absent).
 */
export const DEFAULT_AVATAR_CATALOG: readonly StoreAvatarRow[] = [
  { id: 'avatar_cool_donkey', item_type: 'AVATAR', name: 'Cool', asset_url: '/avatar/avatar.webp', price_coins: 0, is_default: true, sort_order: 1 },
  { id: 'avatar_street_donkey', item_type: 'AVATAR', name: 'Street', asset_url: '/avatar/street-donkey.webp', price_coins: 500, is_default: false, sort_order: 2 },
  { id: 'avatar_sporty_donkey', item_type: 'AVATAR', name: 'Sporty', asset_url: '/avatar/sporty-donkey.webp', price_coins: 500, is_default: false, sort_order: 3 },
  { id: 'avatar_scholar_donkey', item_type: 'AVATAR', name: 'Scholar', asset_url: '/avatar/scholar-donkey.webp', price_coins: 500, is_default: false, sort_order: 4 },
  { id: 'avatar_gamer_donkey', item_type: 'AVATAR', name: 'Gamer', asset_url: '/avatar/gamer-donkey.webp', price_coins: 500, is_default: false, sort_order: 5 },
  { id: 'avatar_biker_donkey', item_type: 'AVATAR', name: 'Biker', asset_url: '/avatar/biker-donkey.webp', price_coins: 1000, is_default: false, sort_order: 6 },
  { id: 'avatar_garden_donkey', item_type: 'AVATAR', name: 'Garden', asset_url: '/avatar/garden-donkey.webp', price_coins: 1000, is_default: false, sort_order: 7 },
  { id: 'avatar_magician_donkey', item_type: 'AVATAR', name: 'Magician', asset_url: '/avatar/magician-donkey.webp', price_coins: 1000, is_default: false, sort_order: 8 },
  { id: 'avatar_hawaiian_donkey', item_type: 'AVATAR', name: 'Hawaiian', asset_url: '/avatar/hawaiian-donkey.webp', price_coins: 1000, is_default: false, sort_order: 9 },
  { id: 'avatar_cowboy_donkey', item_type: 'AVATAR', name: 'Cowboy', asset_url: '/avatar/cowboy-donkey.webp', price_coins: 1000, is_default: false, sort_order: 10 },
  { id: 'avatar_tropical_donkey', item_type: 'AVATAR', name: 'Tropical', asset_url: '/avatar/tropical-donkey.webp', price_coins: 2000, is_default: false, sort_order: 11 },
  { id: 'avatar_wise_donkey', item_type: 'AVATAR', name: 'Wise', asset_url: '/avatar/wise-donkey.webp', price_coins: 2000, is_default: false, sort_order: 12 },
  { id: 'avatar_astronaut_donkey', item_type: 'AVATAR', name: 'Astronaut', asset_url: '/avatar/astronaut-donkey.webp', price_coins: 2000, is_default: false, sort_order: 13 },
  { id: 'avatar_pirate_donkey', item_type: 'AVATAR', name: 'Pirate', asset_url: '/avatar/pirate-donkey.webp', price_coins: 2000, is_default: false, sort_order: 14 },
  { id: 'avatar_royal_donkey', item_type: 'AVATAR', name: 'Royal', asset_url: '/avatar/royal-donkey.webp', price_coins: 2000, is_default: false, sort_order: 15 },
];
