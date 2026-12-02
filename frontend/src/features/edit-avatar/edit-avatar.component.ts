import {
  Component,
  ChangeDetectionStrategy,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { resolveAvatarUrl } from '../../core/utils/avatar.util';
import { AvatarUnlockedModalComponent } from './avatar-unlocked-modal/avatar-unlocked-modal.component';
import {
  DEFAULT_AVATAR_CATALOG,
  type AvatarCatalogItem,
  type AvatarFilterTab,
  type AvatarSaveEvent,
  type AvatarUnlockEvent,
  type StoreAvatarRow,
} from './edit-avatar.model';

@Component({
  selector: 'app-edit-avatar',
  standalone: true,
  imports: [CommonModule, AvatarUnlockedModalComponent],
  templateUrl: './edit-avatar.component.html',
  styleUrls: ['./edit-avatar.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditAvatarComponent implements OnInit {
  private readonly authService = inject(AuthService, { optional: true });
  private readonly router = inject(Router, { optional: true });

  /** Optional catalog override (defaults to Supabase `store_items` with fallback to `DEFAULT_AVATAR_CATALOG`) */
  readonly avatars = input<readonly StoreAvatarRow[] | undefined>(undefined);

  /** Optional list of owned store item IDs (merged with Supabase `user_inventory`) */
  readonly ownedItemIds = input<readonly string[] | undefined>(undefined);

  /** Optional currently equipped avatar URL */
  readonly currentAvatarUrl = input<string | undefined>(undefined);

  /** Optional user coin balance override (defaults to Supabase `profiles.coins`) */
  readonly coins = input<number | undefined>(undefined);

  /** Emitted when the user clicks the top-left back arrow */
  readonly back = output<void>();

  /** Emitted when the user clicks Cancel */
  readonly cancelled = output<void>();

  /** Emitted when the user saves an unlocked avatar selection */
  readonly avatarSaved = output<AvatarSaveEvent>();

  /** Emitted when the user taps a locked avatar */
  readonly lockedAvatarClick = output<AvatarCatalogItem>();

  /** Emitted when a locked avatar is purchased & unlocked */
  readonly avatarUnlocked = output<AvatarUnlockEvent>();

  /** Loaded store catalog rows */
  private readonly loadedCatalog = signal<readonly StoreAvatarRow[]>(DEFAULT_AVATAR_CATALOG);

  /** Owned item IDs loaded from `public.user_inventory` */
  private readonly loadedOwnedIds = signal<string[]>([]);

  /** User's current coin balance loaded from `public.profiles` */
  private readonly loadedUserCoins = signal<number>(0);

  /** Active filter tab */
  readonly activeTab = signal<AvatarFilterTab>('all');

  /** Currently previewed/selected avatar ID */
  readonly selectedAvatarId = signal<string>('avatar_cool_donkey');

  /** Currently open unlock modal target avatar (null when closed) */
  readonly unlockModalAvatar = signal<AvatarCatalogItem | null>(null);

  /** Unlocked avatar awaiting confirmation dismissal in the success modal */
  readonly unlockedSuccessAvatar = signal<AvatarCatalogItem | null>(null);

  /** Purchase in-flight state */
  readonly isPurchasing = signal<boolean>(false);

  /** Purchase error message displayed inside the unlock modal */
  readonly purchaseError = signal<string | null>(null);

  /** Optional hint message */
  readonly statusMessage = signal<string | null>(null);

  /** Saving state for Save Avatar button */
  readonly isSaving = signal<boolean>(false);

  /** Effective user coin balance */
  readonly userCoins = computed<number>(() => {
    const override = this.coins();
    if (typeof override === 'number' && !isNaN(override)) {
      return Math.max(0, override);
    }
    return this.loadedUserCoins();
  });

  /** Remaining balance after purchasing the modal's target avatar */
  readonly remainingAfterPurchase = computed<number>(() => {
    const target = this.unlockModalAvatar();
    if (!target) return this.userCoins();
    return this.userCoins() - target.price_coins;
  });

  /** Whether the user can afford the avatar currently in the unlock modal */
  readonly canAffordUnlock = computed<boolean>(() => {
    const target = this.unlockModalAvatar();
    if (!target) return false;
    return this.userCoins() >= target.price_coins;
  });

  /** Effective catalog combining input override or Supabase-loaded rows */
  readonly effectiveCatalog = computed<readonly StoreAvatarRow[]>(() => {
    const override = this.avatars();
    if (override && override.length > 0) {
      return override;
    }
    return this.loadedCatalog();
  });

  /** Effective set of owned item IDs (merges input override with any items unlocked in-session) */
  readonly effectiveOwnedSet = computed<Set<string>>(() => {
    const override = this.ownedItemIds() ?? [];
    return new Set([...override, ...this.loadedOwnedIds()]);
  });

  /** Normalized avatar items with `unlocked` and `isPremium` flags, unlocked first then sorted by `sort_order` */
  readonly avatarOptions = computed<AvatarCatalogItem[]>(() => {
    const ownedSet = this.effectiveOwnedSet();
    const mapped = this.effectiveCatalog().map((item) => {
      const unlocked = Boolean(item.is_default || ownedSet.has(item.id));
      const isPremium = Boolean(
        item.metadata?.['is_premium'] === true || item.metadata?.['tier'] === 'PREMIUM'
      );
      return {
        ...item,
        asset_url: resolveAvatarUrl(item.asset_url),
        unlocked,
        isPremium,
      };
    });

    return mapped.sort((a, b) => {
      if (a.unlocked !== b.unlocked) {
        return a.unlocked ? -1 : 1;
      }
      return a.sort_order - b.sort_order;
    });
  });

  /** Count of unlocked avatars shown in the "Unlocked (N)" tab */
  readonly unlockedCount = computed<number>(() => {
    return this.avatarOptions().filter((a) => a.unlocked).length;
  });

  /** Count of real-money premium avatars */
  readonly premiumCount = computed<number>(() => {
    return this.avatarOptions().filter((a) => a.isPremium).length;
  });

  /** Filtered avatar list for the active tab */
  readonly filteredAvatars = computed<AvatarCatalogItem[]>(() => {
    const tab = this.activeTab();
    const items = this.avatarOptions();
    if (tab === 'unlocked') {
      return items.filter((a) => a.unlocked);
    }
    if (tab === 'premium') {
      return items.filter((a) => a.isPremium);
    }
    return items;
  });

  /** Currently selected avatar object for the hero preview */
  readonly selectedAvatar = computed<AvatarCatalogItem | null>(() => {
    const items = this.avatarOptions();
    if (items.length === 0) return null;
    const match = items.find((a) => a.id === this.selectedAvatarId());
    if (match) return match;
    return items.find((a) => a.unlocked) ?? items[0];
  });

  /** Hero preview image URL */
  readonly previewAvatarUrl = computed<string>(() => {
    const selected = this.selectedAvatar();
    if (selected) {
      return selected.asset_url;
    }
    return resolveAvatarUrl(this.currentAvatarUrl());
  });

  async ngOnInit(): Promise<void> {
    this.syncInitialSelectionFromUrl(this.currentAvatarUrl());
    await this.loadAvatarsFromSupabase();
  }

  private syncInitialSelectionFromUrl(rawUrl?: string | null): void {
    if (!rawUrl) return;
    const resolved = resolveAvatarUrl(rawUrl);
    const match = this.avatarOptions().find((a) => a.asset_url === resolved);
    if (match && match.unlocked) {
      this.selectedAvatarId.set(match.id);
    }
  }

  async loadAvatarsFromSupabase(): Promise<void> {
    const client = this.authService?.client;
    if (!client) return;

    try {
      const { data: catalogData, error: catalogError } = await client
        .from('store_items')
        .select('id, item_type, name, description, asset_url, preview_url, price_coins, is_default, is_active, sort_order, metadata')
        .eq('item_type', 'AVATAR')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (!catalogError && Array.isArray(catalogData) && catalogData.length > 0) {
        this.loadedCatalog.set(catalogData as StoreAvatarRow[]);
      }

      let user = this.authService?.currentUser();
      if (!user && this.authService && typeof (this.authService as any).waitForAuthReady === 'function') {
        await (this.authService as any).waitForAuthReady();
        user = this.authService.currentUser();
      }

      if (user) {
        const { data: inventoryData, error: inventoryError } = await client
          .from('user_inventory')
          .select('item_id')
          .eq('user_id', user.id);

        if (!inventoryError && Array.isArray(inventoryData)) {
          this.loadedOwnedIds.set(inventoryData.map((row: any) => row.item_id));
        }

        let profileUrl =
          this.currentAvatarUrl() ?? this.authService?.userProfile()?.avatar_url;

        const { data: profileData } = await client
          .from('profiles')
          .select('avatar_url, coins')
          .eq('id', user.id)
          .maybeSingle();

        if (profileData) {
          if (!profileUrl && profileData.avatar_url) {
            profileUrl = profileData.avatar_url;
          }
          if (typeof profileData.coins === 'number') {
            this.loadedUserCoins.set(profileData.coins);
          }
        }

        this.syncInitialSelectionFromUrl(profileUrl);
      }
    } catch (err) {
      console.warn('EditAvatarComponent: Failed to load avatar catalog from Supabase', err);
    }
  }

  setTab(tab: AvatarFilterTab): void {
    this.activeTab.set(tab);
    this.statusMessage.set(null);
  }

  selectAvatar(avatar: AvatarCatalogItem): void {
    if (!avatar.unlocked) {
      this.statusMessage.set(null);
      this.purchaseError.set(null);
      this.unlockModalAvatar.set(avatar);
      this.lockedAvatarClick.emit(avatar);
      return;
    }

    this.statusMessage.set(null);
    this.selectedAvatarId.set(avatar.id);
  }

  closeUnlockModal(): void {
    if (this.isPurchasing()) return;
    this.unlockModalAvatar.set(null);
    this.purchaseError.set(null);
  }

  async confirmUnlockAvatar(): Promise<void> {
    const target = this.unlockModalAvatar();
    if (!target || this.isPurchasing()) return;

    if (!this.canAffordUnlock()) {
      this.purchaseError.set('Insufficient coins to unlock this avatar.');
      return;
    }

    const user = this.authService?.currentUser();
    const client = this.authService?.client;

    if (!user || !client) {
      this.purchaseError.set('Please sign in to unlock avatars.');
      return;
    }

    this.isPurchasing.set(true);
    this.purchaseError.set(null);

    try {
      const { data, error } = await client.rpc('purchase_store_item', {
        p_user_id: user.id,
        p_item_id: target.id,
      });

      if (error) {
        this.purchaseError.set(error.message || 'Could not unlock avatar. Please try again.');
        return;
      }

      const row = Array.isArray(data) ? data[0] : data;
      if (!row || !row.success) {
        this.purchaseError.set(row?.message || 'Could not unlock avatar. Please try again.');
        return;
      }

      const newBalance =
        typeof row.new_balance === 'number'
          ? row.new_balance
          : Math.max(0, this.userCoins() - target.price_coins);

      this.loadedUserCoins.set(newBalance);
      this.loadedOwnedIds.update((ids) =>
        ids.includes(target.id) ? ids : [...ids, target.id]
      );
      this.selectedAvatarId.set(target.id);
      this.unlockModalAvatar.set(null);
      this.unlockedSuccessAvatar.set({ ...target, unlocked: true });
      this.statusMessage.set(null);

      this.avatarUnlocked.emit({
        item: { ...target, unlocked: true },
        newBalance,
      });
    } catch (err: any) {
      this.purchaseError.set(err?.message || 'Could not unlock avatar. Please try again.');
    } finally {
      this.isPurchasing.set(false);
    }
  }

  closeUnlockedSuccessModal(): void {
    this.unlockedSuccessAvatar.set(null);
  }

  isSelected(avatar: AvatarCatalogItem): boolean {
    return this.selectedAvatar()?.id === avatar.id;
  }

  async saveAvatar(): Promise<void> {
    const chosen = this.selectedAvatar();
    if (!chosen || !chosen.unlocked || this.isSaving()) return;

    this.isSaving.set(true);
    this.statusMessage.set(null);

    try {
      const user = this.authService?.currentUser();
      const client = this.authService?.client;

      if (user && client) {
        const { error } = await client
          .from('profiles')
          .update({
            avatar_url: chosen.asset_url,
            updated_at: new Date().toISOString(),
          })
          .eq('id', user.id);

        if (error) {
          this.statusMessage.set('Could not save avatar. Please try again.');
          return;
        }

        const existingProfile = this.authService?.userProfile();
        if (existingProfile && typeof this.authService?.setProfile === 'function') {
          this.authService.setProfile({
            ...existingProfile,
            avatar_url: chosen.asset_url,
          });
        }
      }

      this.avatarSaved.emit({
        id: chosen.id,
        name: chosen.name,
        assetUrl: chosen.asset_url,
      });

      if (this.router) {
        await this.router.navigate(['/profile']);
      }
    } finally {
      this.isSaving.set(false);
    }
  }

  handleBack(): void {
    this.back.emit();
    if (this.router) {
      this.router.navigate(['/profile']);
    }
  }

  handleCancel(): void {
    this.cancelled.emit();
    if (this.router) {
      this.router.navigate(['/profile']);
    }
  }
}
