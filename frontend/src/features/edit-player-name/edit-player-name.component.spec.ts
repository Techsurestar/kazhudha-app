import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EditPlayerNameComponent } from './edit-player-name.component';
import { AuthService } from '../../core/services/auth.service';

describe('EditPlayerNameComponent', () => {
  let component: EditPlayerNameComponent;
  let fixture: ComponentFixture<EditPlayerNameComponent>;
  let mockAuthService: any;
  let mockRouter: { navigate: ReturnType<typeof vi.fn> };
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    mockRouter = {
      navigate: vi.fn().mockResolvedValue(true),
    };

    mockAuthService = {
      currentUser: vi.fn().mockReturnValue(null),
      userProfile: vi.fn().mockReturnValue(null),
      session: vi.fn().mockReturnValue(null),
      displayName: vi.fn().mockReturnValue('Player123'),
      avatarUrl: vi.fn().mockReturnValue('/avatar/avatar.webp'),
      setProfile: vi.fn(),
      client: null,
    };

    await TestBed.configureTestingModule({
      imports: [EditPlayerNameComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: mockAuthService },
        { provide: Router, useValue: mockRouter },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(EditPlayerNameComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should render header, avatar, input, validation rules, and action buttons', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Edit Player Name');
    expect(el.textContent).toContain('Change Player Name');
    expect(el.textContent).toContain('Choose a unique name to represent you in the game.');
    expect(el.textContent).toContain('Player Name');
    expect(el.textContent).toContain('3 – 20 characters');
    expect(el.textContent).toContain('Letters, numbers, underscore (_) only');
    expect(el.textContent).toContain('Must be unique');
    expect(el.textContent).not.toContain('You can change your name once every 7 days.');
    expect(el.textContent).toContain('Cancel');
    expect(el.textContent).toContain('Save Changes');
    expect(el.querySelector('app-button[variant="secondary"]')).not.toBeNull();
    expect(el.querySelector('app-button[variant="primary"]')).not.toBeNull();
    expect(el.querySelector('img[alt="Kazhudha Club"]')).not.toBeNull();
  });

  it('should validate length (3-20) and character pattern (letters, numbers, underscore only)', () => {
    // Too short
    component.onNameChange('ab');
    fixture.detectChanges();
    expect(component.isLengthValid()).toBe(false);
    expect(component.isPatternValid()).toBe(true);
    expect(component.isFormValid()).toBe(false);

    // Invalid characters (space / hyphen)
    component.onNameChange('Ace Player!');
    fixture.detectChanges();
    expect(component.isLengthValid()).toBe(true);
    expect(component.isPatternValid()).toBe(false);
    expect(component.isFormValid()).toBe(false);

    // Valid name
    component.onNameChange('Ace_Player_99');
    fixture.detectChanges();
    expect(component.isLengthValid()).toBe(true);
    expect(component.isPatternValid()).toBe(true);
    expect(component.isFormValid()).toBe(true);
    expect(component.charCount()).toBe(13);
  });

  it('should clear input when clearName is called', () => {
    component.onNameChange('Ace_99');
    fixture.detectChanges();

    const clearBtn = fixture.nativeElement.querySelector('button[aria-label="Clear player name"]') as HTMLButtonElement;
    expect(clearBtn).not.toBeNull();
    clearBtn.click();
    fixture.detectChanges();

    expect(component.playerNameInput()).toBe('');
    expect(component.charCount()).toBe(0);
    expect(component.isLengthValid()).toBe(false);
  });

  it('should reject duplicate username during saveChanges and show error', async () => {
    const mockLimit = vi.fn().mockResolvedValue({
      data: [{ id: 'other-user-999' }],
      error: null,
    });
    const mockNeq = vi.fn().mockReturnValue({ limit: mockLimit });
    const mockIlike = vi.fn().mockReturnValue({ neq: mockNeq });
    const mockSelect = vi.fn().mockReturnValue({ ilike: mockIlike });
    const mockUpdate = vi.fn();

    mockAuthService.currentUser.mockReturnValue({ id: 'user-123' });
    mockAuthService.client = {
      from: vi.fn().mockReturnValue({
        select: mockSelect,
        update: mockUpdate,
      }),
    };

    component.onNameChange('Taken_Ace');
    await component.saveChanges();
    fixture.detectChanges();

    expect(component.uniquenessStatus()).toBe('taken');
    expect(component.saveError()).toBe('This player name is already taken.');
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockRouter.navigate).not.toHaveBeenCalled();
  });

  it('should persist unique username to Supabase profiles, update AuthService, and navigate to /profile', async () => {
    const mockMaybeSingle = vi.fn().mockResolvedValue({
      data: { username: 'Player123', avatar_url: '/avatar/gamer-donkey.webp' },
      error: null,
    });
    const mockLoadEq = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });

    const mockLimit = vi.fn().mockResolvedValue({ data: [], error: null });
    const mockNeq = vi.fn().mockReturnValue({ limit: mockLimit });
    const mockIlike = vi.fn().mockReturnValue({ neq: mockNeq });

    const mockSelect = vi.fn((cols: string) => {
      if (cols === 'id') return { ilike: mockIlike };
      return { eq: mockLoadEq };
    });

    const mockUpdateMaybeSingle = vi.fn().mockResolvedValue({
      data: { id: 'user-123', username: 'Shadow_Ace_7' },
      error: null,
    });
    const mockUpdateSelect = vi.fn().mockReturnValue({ maybeSingle: mockUpdateMaybeSingle });
    const mockUpdateEq = vi.fn().mockReturnValue({ select: mockUpdateSelect });
    const mockUpdate = vi.fn().mockReturnValue({ eq: mockUpdateEq });

    mockAuthService.currentUser.mockReturnValue({ id: 'user-123' });
    mockAuthService.userProfile.mockReturnValue({
      id: 'user-123',
      username: 'Player123',
      avatar_url: '/avatar/gamer-donkey.webp',
    });
    mockAuthService.client = {
      from: vi.fn().mockReturnValue({
        select: mockSelect,
        update: mockUpdate,
      }),
    };

    await component.ngOnInit();
    fixture.detectChanges();

    expect(component.effectiveAvatarUrl()).toBe('/avatar/gamer-donkey.webp');

    const savedSpy = vi.fn();
    component.nameSaved.subscribe(savedSpy);

    component.onNameChange('Shadow_Ace_7');
    fixture.detectChanges();

    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    const saveBtn = buttons.find((b) => b.textContent?.includes('Save Changes'));
    expect(saveBtn).toBeTruthy();

    await component.saveChanges();

    expect(mockIlike).toHaveBeenCalledWith('username', 'Shadow\\_Ace\\_7');
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'Shadow_Ace_7',
      })
    );
    expect(mockUpdateEq).toHaveBeenCalledWith('id', 'user-123');
    expect(mockUpdateSelect).toHaveBeenCalledWith('id, username');
    expect(mockAuthService.setProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'user-123',
        username: 'Shadow_Ace_7',
      })
    );
    expect(savedSpy).toHaveBeenCalledWith('Shadow_Ace_7');
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/profile']);
  });

  it('should fallback to backend API when direct Supabase update modifies 0 rows (RLS)', async () => {
    const mockLimit = vi.fn().mockResolvedValue({ data: [], error: null });
    const mockNeq = vi.fn().mockReturnValue({ limit: mockLimit });
    const mockIlike = vi.fn().mockReturnValue({ neq: mockNeq });
    const mockSelect = vi.fn().mockReturnValue({ ilike: mockIlike });

    const mockUpdateMaybeSingle = vi.fn().mockResolvedValue({
      data: null,
      error: null,
    });
    const mockUpdateSelect = vi.fn().mockReturnValue({ maybeSingle: mockUpdateMaybeSingle });
    const mockUpdateEq = vi.fn().mockReturnValue({ select: mockUpdateSelect });
    const mockUpdate = vi.fn().mockReturnValue({ eq: mockUpdateEq });

    mockAuthService.currentUser.mockReturnValue({ id: 'user-123' });
    mockAuthService.session.mockReturnValue({ access_token: 'jwt-token-abc' });
    mockAuthService.userProfile.mockReturnValue({
      id: 'user-123',
      username: 'Player123',
    });
    mockAuthService.client = {
      from: vi.fn().mockReturnValue({
        select: mockSelect,
        update: mockUpdate,
      }),
    };

    component.onNameChange('Ace_Backend_1');
    const savePromise = component.saveChanges();

    await new Promise((r) => setTimeout(r, 10));
    const req = httpMock.expectOne((r) => r.url.endsWith('/profile/username'));
    expect(req.request.method).toBe('PATCH');
    expect(req.request.headers.get('Authorization')).toBe('Bearer jwt-token-abc');
    expect(req.request.body).toEqual({ username: 'Ace_Backend_1' });
    req.flush({ success: true, username: 'Ace_Backend_1' });

    await savePromise;

    expect(mockAuthService.setProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'user-123',
        username: 'Ace_Backend_1',
      })
    );
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/profile']);
  });

  it('should show error and not navigate if direct Supabase update modifies 0 rows and backend is unavailable', async () => {
    const mockLimit = vi.fn().mockResolvedValue({ data: [], error: null });
    const mockNeq = vi.fn().mockReturnValue({ limit: mockLimit });
    const mockIlike = vi.fn().mockReturnValue({ neq: mockNeq });
    const mockSelect = vi.fn().mockReturnValue({ ilike: mockIlike });

    const mockUpdateMaybeSingle = vi.fn().mockResolvedValue({
      data: null,
      error: null,
    });
    const mockUpdateSelect = vi.fn().mockReturnValue({ maybeSingle: mockUpdateMaybeSingle });
    const mockUpdateEq = vi.fn().mockReturnValue({ select: mockUpdateSelect });
    const mockUpdate = vi.fn().mockReturnValue({ eq: mockUpdateEq });

    mockAuthService.currentUser.mockReturnValue({ id: 'user-123' });
    mockAuthService.session.mockReturnValue(null);
    mockAuthService.client = {
      from: vi.fn().mockReturnValue({
        select: mockSelect,
        update: mockUpdate,
      }),
    };

    component.onNameChange('Blocked_Name');
    await component.saveChanges();
    fixture.detectChanges();

    expect(component.saveError()).toBeTruthy();
    expect(mockAuthService.setProfile).not.toHaveBeenCalled();
    expect(mockRouter.navigate).not.toHaveBeenCalled();
  });

  it('should trigger saveChanges when Save Changes button is clicked in the template', async () => {
    const mockLimit = vi.fn().mockResolvedValue({ data: [], error: null });
    const mockNeq = vi.fn().mockReturnValue({ limit: mockLimit });
    const mockIlike = vi.fn().mockReturnValue({ neq: mockNeq });
    const mockSelect = vi.fn().mockReturnValue({ ilike: mockIlike });

    const mockUpdateMaybeSingle = vi.fn().mockResolvedValue({
      data: { id: 'user-123', username: 'Button_Save_9' },
      error: null,
    });
    const mockUpdateSelect = vi.fn().mockReturnValue({ maybeSingle: mockUpdateMaybeSingle });
    const mockUpdateEq = vi.fn().mockReturnValue({ select: mockUpdateSelect });
    const mockUpdate = vi.fn().mockReturnValue({ eq: mockUpdateEq });

    mockAuthService.currentUser.mockReturnValue({ id: 'user-123' });
    mockAuthService.client = {
      from: vi.fn().mockReturnValue({
        select: mockSelect,
        update: mockUpdate,
      }),
    };

    component.onNameChange('Button_Save_9');
    // Wait for debounce + uniqueness check to finish so Save Changes button becomes enabled
    await new Promise((r) => setTimeout(r, 300));
    fixture.detectChanges();

    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    const saveBtn = buttons.find((b) => b.textContent?.includes('Save Changes')) as HTMLButtonElement;
    expect(saveBtn).toBeTruthy();
    expect(saveBtn.disabled).toBe(false);

    saveBtn.click();
    await new Promise((r) => setTimeout(r, 20));
    fixture.detectChanges();

    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ username: 'Button_Save_9' })
    );
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/profile']);
  });

  it('should emit back and cancelled and navigate to /profile when Back or Cancel is clicked', () => {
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
