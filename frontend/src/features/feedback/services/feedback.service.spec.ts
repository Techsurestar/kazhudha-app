import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { FeedbackService, FeedbackPayload } from './feedback.service';
import { AuthService } from '../../../core/services/auth.service';

describe('FeedbackService', () => {
  let service: FeedbackService;
  let httpMock: HttpTestingController;
  let mockAuthService: any;
  let mockSupabaseClient: any;

  beforeEach(() => {
    mockSupabaseClient = {
      from: vi.fn().mockReturnValue({
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: { id: 'test-feedback-uuid-123' },
              error: null,
            }),
          }),
        }),
      }),
    };

    mockAuthService = {
      currentUser: vi.fn().mockReturnValue({ id: 'user-456', email: 'test@kazhudha.com' }),
      isAuthenticated: vi.fn().mockReturnValue(true),
      session: vi.fn().mockReturnValue({ access_token: 'test-token' }),
      client: mockSupabaseClient,
    };

    TestBed.configureTestingModule({
      providers: [
        FeedbackService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: mockAuthService },
      ],
    });

    service = TestBed.inject(FeedbackService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should map ratings to correct scores 1-5', () => {
    expect(FeedbackService.mapRatingToScore('poor')).toBe(1);
    expect(FeedbackService.mapRatingToScore('fair')).toBe(2);
    expect(FeedbackService.mapRatingToScore('okay')).toBe(3);
    expect(FeedbackService.mapRatingToScore('good')).toBe(4);
    expect(FeedbackService.mapRatingToScore('excellent')).toBe(5);
  });

  it('should insert feedback directly to Supabase table "feedback" when client is available', async () => {
    const payload: FeedbackPayload = {
      rating: 'excellent',
      rating_score: 5,
      category: 'gameplay',
      message: 'Awesome app experience!',
      can_contact: true,
    };

    const res = await new Promise<any>((resolve) => {
      service.submitFeedback(payload).subscribe(resolve);
    });

    expect(res.success).toBe(true);
    expect(res.id).toBe('test-feedback-uuid-123');
    expect(mockSupabaseClient.from).toHaveBeenCalledWith('feedback');
  });

  it('should fallback to backend API when direct Supabase insert throws an error', async () => {
    mockSupabaseClient.from.mockReturnValue({
      insert: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockRejectedValue(new Error('Network error on Supabase')),
        }),
      }),
    });

    const payload: FeedbackPayload = {
      rating: 'good',
      rating_score: 4,
      category: 'design',
      message: 'Nice cards!',
      can_contact: false,
    };

    let result: any;
    service.submitFeedback(payload).subscribe((res) => {
      result = res;
    });

    // Wait for promise rejection to propagate to http fallback
    await new Promise((r) => setTimeout(r, 10));

    const req = httpMock.expectOne((r) => r.url.includes('/feedback'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body.category).toBe('design');
    req.flush({ success: true, id: 'backend-fb-uuid-789' });

    expect(result.success).toBe(true);
    expect(result.id).toBe('backend-fb-uuid-789');
  });
});
