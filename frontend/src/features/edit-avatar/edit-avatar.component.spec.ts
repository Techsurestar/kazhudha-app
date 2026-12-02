import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { EditAvatarComponent } from './edit-avatar.component';
import { DEFAULT_AVATAR_CATALOG } from './edit-avatar.model';
import { AuthService } from '../../core/services/auth.service';

describe('EditAvatarComponent', () => {
  let component: EditAvatarComponent;
  let fixture: ComponentFixture<EditAvatarComponent>;
  let mockAuthService: any;
  let mockRouter: { navigate: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    mockRouter = {
      navigate: vi.fn().mockResolvedValue(true),
    };

    mockAuthService = {
      currentUser: vi.fn().mockReturnValue(null),
      userProfile: vi.fn().mockReturnValue(null),
      setProfile: vi.fn(),
      client: null,
    };

    await TestBed.configureTestingModule({
      imports: [EditAvatarComponent],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
        { provide: Router, useValue: mockRouter },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EditAvatarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and render header, hero preview, filter tabs, and action buttons', () => {
    expect(component).toBeTruthy();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.textContent).toContain('Edit Avatar');
    expect(el.textContent).toContain('Choose Your Avatar');
    expect(el.textContent).toContain('All');
    expect(el.textContent).toContain('Unlocked (1)');
    expect(el.textContent).toContain('Premium');
    expect(el.textContent).toContain('Save Avatar');
    expect(el.textContent).toContain('Cancel');
    expect(el.querySelector('img[alt="Kazhudha Club"]')).not.toBeNull();
  });

  it('should default to all 15 avatars from 015_store_catalog_and_inventory.sql with Cool unlocked', () => {
    expect(component.avatarOptions()).toHaveLength(DEFAULT_AVATAR_CATALOG.length);
    expect(component.unlockedCount()).toBe(1);
    expect(component.selectedAvatar()?.id).toBe('avatar_cool_donkey');
    expect(component.previewAvatarUrl()).toBe('/avatar/avatar.webp');

    const tiles = fixture.nativeElement.querySelectorAll('.avatar-tile');
    expect(tiles.length).toBe(15);
  });

  it('should filter avatars across All, Unlocked, and Premium tabs', () => {
    fixture.componentRef.setInput('ownedItemIds', ['avatar_gamer_donkey', 'avatar_royal_donkey']);
    fixture.detectChanges();

    expect(component.unlockedCount()).toBe(3);

    // 1. All tab
    component.setTab('all');
    fixture.detectChanges();
    expect(component.filteredAvatars()).toHaveLength(15);
    expect(fixture.nativeElement.querySelectorAll('.avatar-tile').length).toBe(15);

    // 2. Unlocked tab
    component.setTab('unlocked');
    fixture.detectChanges();
    expect(component.filteredAvatars()).toHaveLength(3);
    expect(component.filteredAvatars().map((a) => a.id)).toEqual([
      'avatar_cool_donkey',
      'avatar_gamer_donkey',
      'avatar_royal_donkey',
    ]);
    expect(fixture.nativeElement.querySelectorAll('.avatar-tile').length).toBe(3);

    // 3. Premium tab (no real-money premium avatars added yet)
    component.setTab('premium');
    fixture.detectChanges();
    expect(component.filteredAvatars()).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain('Premium Avatars Coming Soon');
  });

  it('should select an unlocked avatar and emit avatarSaved on Save Avatar', async () => {
    fixture.componentRef.setInput('ownedItemIds', ['avatar_gamer_donkey']);
    fixture.detectChanges();

    const savedSpy = vi.fn();
    component.avatarSaved.subscribe(savedSpy);

    const gamer = component.avatarOptions().find((a) => a.id === 'avatar_gamer_donkey')!;
    component.selectAvatar(gamer);
    fixture.detectChanges();

    expect(component.selectedAvatarId()).toBe('avatar_gamer_donkey');
    expect(component.previewAvatarUrl()).toBe('/avatar/gamer-donkey.webp');

    await component.saveAvatar();
    expect(savedSpy).toHaveBeenCalledWith({
      id: 'avatar_gamer_donkey',
      name: 'Gamer',
      assetUrl: '/avatar/gamer-donkey.webp',
    });
  });

  it('should open Unlock Avatar modal when a locked avatar is clicked and display balance breakdown', () => {
    fixture.componentRef.setInput('coins', 850);
    fixture.detectChanges();

    const lockedSpy = vi.fn();
    component.lockedAvatarClick.subscribe(lockedSpy);

    const gamer = component.avatarOptions().find((a) => a.id === 'avatar_gamer_donkey')!;
    expect(gamer.unlocked).toBe(false);

    // Locked badge should render coin costs alongside locked avatars
    const lockedBadges = Array.from(fixture.nativeElement.querySelectorAll('.locked-badge')) as HTMLElement[];
    expect(lockedBadges).toHaveLength(14);
    expect(lockedBadges.some((b) => b.textContent?.includes('500'))).toBe(true);
    expect(lockedBadges.some((b) => b.textContent?.includes('1000'))).toBe(true);
    expect(lockedBadges.some((b) => b.textContent?.includes('2000'))).toBe(true);

    component.selectAvatar(gamer);
    fixture.detectChanges();

    expect(component.selectedAvatarId()).toBe('avatar_cool_donkey');
    expect(component.unlockModalAvatar()?.id).toBe('avatar_gamer_donkey');
    expect(lockedSpy).toHaveBeenCalledWith(gamer);

    const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('Unlock Avatar');
    expect(dialog.textContent).toContain('Gamer');
    expect(dialog.textContent).toContain('500 Coins');
    expect(dialog.textContent).toContain('Your Coins');
    expect(dialog.textContent).toContain('850');
    expect(dialog.textContent).toContain('Price');
    expect(dialog.textContent).toContain('500');
    expect(dialog.textContent).toContain('Remaining After Purchase');
    expect(dialog.textContent).toContain('350');
    expect(dialog.textContent).toContain('Buy Avatar');

    // Close modal via Cancel
    component.closeUnlockModal();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });

  it('should disable Buy Avatar and warn when user has insufficient coins', () => {
    fixture.componentRef.setInput('coins', 200);
    fixture.detectChanges();

    const royal = component.avatarOptions().find((a) => a.id === 'avatar_royal_donkey')!;
    component.selectAvatar(royal);
    fixture.detectChanges();

    expect(component.canAffordUnlock()).toBe(false);
    expect(component.remainingAfterPurchase()).toBe(-1800);

    const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.textContent).not.toContain('Remaining After Purchase');
    expect(dialog.textContent).not.toContain('-1,800');
    expect(dialog.textContent).toContain('Insufficient coins to unlock this avatar.');
    const buyBtn = Array.from(dialog.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Buy Avatar')
    ) as HTMLButtonElement;
    expect(buyBtn.disabled).toBe(true);
  });

  it('should unlock avatar via purchase_store_item RPC when Buy Avatar is clicked', async () => {
    const mockRpc = vi.fn().mockResolvedValue({
      data: [{ success: true, new_balance: 350, item_type: 'AVATAR', message: 'Item purchased successfully' }],
      error: null,
    });
    const mockProfileSelectSingle = vi.fn().mockResolvedValue({
      data: { avatar_url: '/avatar/avatar.webp', coins: 850 },
      error: null,
    });
    const mockProfileSelectEq = vi.fn().mockReturnValue({ maybeSingle: mockProfileSelectSingle });
    const mockProfileSelect = vi.fn().mockReturnValue({ eq: mockProfileSelectEq });
    const mockOrder = vi.fn().mockResolvedValue({ data: DEFAULT_AVATAR_CATALOG, error: null });
    const mockEqActive = vi.fn().mockReturnValue({ order: mockOrder });
    const mockEqType = vi.fn().mockReturnValue({ eq: mockEqActive });
    const mockCatalogSelect = vi.fn().mockReturnValue({ eq: mockEqType });
    const mockInvEq = vi.fn().mockResolvedValue({ data: [], error: null });
    const mockInvSelect = vi.fn().mockReturnValue({ eq: mockInvEq });

    mockAuthService.currentUser.mockReturnValue({ id: 'user-123' });
    mockAuthService.client = {
      rpc: mockRpc,
      from: vi.fn((table: string) => {
        if (table === 'store_items') return { select: mockCatalogSelect };
        if (table === 'user_inventory') return { select: mockInvSelect };
        if (table === 'profiles') return { select: mockProfileSelect };
        return {};
      }),
    };

    await component.ngOnInit();
    fixture.detectChanges();
    expect(component.userCoins()).toBe(850);

    const unlockedSpy = vi.fn();
    component.avatarUnlocked.subscribe(unlockedSpy);

    const gamer = component.avatarOptions().find((a) => a.id === 'avatar_gamer_donkey')!;
    component.selectAvatar(gamer);
    fixture.detectChanges();

    await component.confirmUnlockAvatar();
    fixture.detectChanges();

    expect(mockRpc).toHaveBeenCalledWith('purchase_store_item', {
      p_user_id: 'user-123',
      p_item_id: 'avatar_gamer_donkey',
    });
    expect(component.userCoins()).toBe(350);
    expect(component.unlockedCount()).toBe(2);
    expect(component.selectedAvatarId()).toBe('avatar_gamer_donkey');
    expect(component.unlockModalAvatar()).toBeNull();
    expect(component.unlockedSuccessAvatar()?.id).toBe('avatar_gamer_donkey');
    expect(unlockedSpy).toHaveBeenCalledWith({
      item: expect.objectContaining({ id: 'avatar_gamer_donkey', unlocked: true }),
      newBalance: 350,
    });

    // Verify Avatar Unlocked modal renders and closes cleanly on Continue
    const successDialog = fixture.nativeElement.querySelector('[aria-labelledby="avatar-unlocked-title"]') as HTMLElement;
    expect(successDialog).not.toBeNull();
    expect(successDialog.textContent).toContain('Avatar Unlocked!');
    expect(successDialog.textContent).toContain('Gamer');
    expect(successDialog.textContent).toContain('Continue');

    const continueBtn = successDialog.querySelector('app-button button') as HTMLButtonElement;
    continueBtn.click();
    fixture.detectChanges();

    expect(component.unlockedSuccessAvatar()).toBeNull();
    expect(fixture.nativeElement.querySelector('[aria-labelledby="avatar-unlocked-title"]')).toBeNull();
  });

  it('should load catalog and user inventory from Supabase and persist avatar_url on save', async () => {
    const mockProfileEq = vi.fn().mockResolvedValue({ error: null });
    const mockProfileUpdate = vi.fn().mockReturnValue({ eq: mockProfileEq });
    const mockProfileMaybeSingle = vi.fn().mockResolvedValue({
      data: { avatar_url: '/avatar/pirate-donkey.webp', coins: 1200 },
      error: null,
    });
    const mockProfileSelectEq = vi.fn().mockReturnValue({ maybeSingle: mockProfileMaybeSingle });
    const mockProfileSelect = vi.fn().mockReturnValue({ eq: mockProfileSelectEq });
    const mockOrder = vi.fn().mockResolvedValue({
      data: DEFAULT_AVATAR_CATALOG,
      error: null,
    });
    const mockEqActive = vi.fn().mockReturnValue({ order: mockOrder });
    const mockEqType = vi.fn().mockReturnValue({ eq: mockEqActive });
    const mockCatalogSelect = vi.fn().mockReturnValue({ eq: mockEqType });

    const mockInvEq = vi.fn().mockResolvedValue({
      data: [{ item_id: 'avatar_pirate_donkey' }],
      error: null,
    });
    const mockInvSelect = vi.fn().mockReturnValue({ eq: mockInvEq });

    mockAuthService.currentUser.mockReturnValue({ id: 'user-123' });
    mockAuthService.userProfile.mockReturnValue({
      id: 'user-123',
      username: 'Ramesh',
      avatar_url: '/avatar/pirate-donkey.webp',
    });
    mockAuthService.client = {
      from: vi.fn((table: string) => {
        if (table === 'store_items') return { select: mockCatalogSelect };
        if (table === 'user_inventory') return { select: mockInvSelect };
        if (table === 'profiles') return { select: mockProfileSelect, update: mockProfileUpdate };
        return {};
      }),
    };

    await component.ngOnInit();
    fixture.detectChanges();

    expect(component.unlockedCount()).toBe(2);
    expect(component.selectedAvatarId()).toBe('avatar_pirate_donkey');

    const gamerOrCool = component.avatarOptions().find((a) => a.id === 'avatar_cool_donkey')!;
    component.selectAvatar(gamerOrCool);
    await component.saveAvatar();

    expect(mockProfileUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        avatar_url: '/avatar/avatar.webp',
      })
    );
    expect(mockProfileEq).toHaveBeenCalledWith('id', 'user-123');
    expect(mockAuthService.setProfile).toHaveBeenCalledWith({
      id: 'user-123',
      username: 'Ramesh',
      avatar_url: '/avatar/avatar.webp',
    });
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/profile']);
  });

  it('should emit back and cancelled and navigate to /profile when Back or Cancel buttons are clicked', () => {
    const backSpy = vi.fn();
    const cancelSpy = vi.fn();
    component.back.subscribe(backSpy);
    component.cancelled.subscribe(cancelSpy);

    const backBtn = fixture.nativeElement.querySelector('button[aria-label="Back"]') as HTMLButtonElement;
    backBtn.click();
    expect(backSpy).toHaveBeenCalledOnce();
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/profile']);

    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    const cancelBtn = buttons.find((b) => b.textContent?.trim() === 'Cancel');
    cancelBtn?.click();
    expect(cancelSpy).toHaveBeenCalledOnce();
    expect(mockRouter.navigate).toHaveBeenCalledTimes(2);
  });
});
