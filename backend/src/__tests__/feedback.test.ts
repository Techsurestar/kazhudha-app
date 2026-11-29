import { describe, it, expect, vi } from 'vitest';
import { FeedbackBackendService } from '../services/feedback.service.js';
import { FeedbackController } from '../controllers/feedback.controller.js';

describe('FeedbackBackendService', () => {
  function createMockSupabase(insertedId = 'fb-uuid-1234', error: any = null) {
    return {
      from: vi.fn((table: string) => {
        expect(table).toBe('feedback');
        return {
          insert: vi.fn((record: any) => ({
            select: vi.fn(() => ({
              single: vi.fn(() =>
                Promise.resolve({
                  data: error ? null : { id: insertedId },
                  error,
                })
              ),
            })),
          })),
        };
      }),
    } as any;
  }

  it('should successfully submit feedback with valid fields', async () => {
    const mockSupabase = createMockSupabase('fb-uuid-999');
    const service = new FeedbackBackendService(mockSupabase);

    const result = await service.submitFeedback({
      rating: 'excellent',
      category: 'gameplay',
      message: 'Awesome multiplayer gameplay!',
      can_contact: true,
      contact_email: 'player@example.com',
      user_id: 'user-uuid-1',
    });

    expect(result.success).toBe(true);
    expect(result.id).toBe('fb-uuid-999');
    expect(mockSupabase.from).toHaveBeenCalledWith('feedback');
  });

  it('should auto-map rating to rating_score (1 to 5)', () => {
    expect(FeedbackBackendService.mapRatingToScore('poor')).toBe(1);
    expect(FeedbackBackendService.mapRatingToScore('fair')).toBe(2);
    expect(FeedbackBackendService.mapRatingToScore('okay')).toBe(3);
    expect(FeedbackBackendService.mapRatingToScore('good')).toBe(4);
    expect(FeedbackBackendService.mapRatingToScore('excellent')).toBe(5);
  });

  it('should reject invalid ratings', async () => {
    const mockSupabase = createMockSupabase();
    const service = new FeedbackBackendService(mockSupabase);

    await expect(
      service.submitFeedback({
        rating: 'invalid-rating' as any,
        category: 'gameplay',
      })
    ).rejects.toThrow('Invalid rating');
  });

  it('should reject invalid categories', async () => {
    const mockSupabase = createMockSupabase();
    const service = new FeedbackBackendService(mockSupabase);

    await expect(
      service.submitFeedback({
        rating: 'good',
        category: 'unknown-cat' as any,
      })
    ).rejects.toThrow('Invalid category');
  });

  it('should reject feedback messages exceeding 500 characters', async () => {
    const mockSupabase = createMockSupabase();
    const service = new FeedbackBackendService(mockSupabase);

    await expect(
      service.submitFeedback({
        rating: 'good',
        category: 'bug',
        message: 'a'.repeat(501),
      })
    ).rejects.toThrow('must not exceed 500 characters');
  });
});

describe('FeedbackController', () => {
  it('should handle POST /api/feedback and return 201', async () => {
    const mockService = {
      submitFeedback: vi.fn().mockResolvedValue({
        success: true,
        id: 'fb-generated-123',
        message: 'Feedback submitted successfully',
      }),
    } as any;

    const controller = new FeedbackController(mockService);

    const req: any = {
      body: {
        rating: 'excellent',
        category: 'design',
        message: 'Looks great!',
        can_contact: false,
      },
      headers: { 'user-agent': 'TestBrowser/1.0' },
      ip: '127.0.0.1',
      socket: { remoteAddress: '127.0.0.1' },
    };

    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };

    const next = vi.fn();

    await controller.submitFeedback(req, res, next);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        id: 'fb-generated-123',
      })
    );
  });

  it('should return 400 when service validation fails', async () => {
    const mockService = {
      submitFeedback: vi.fn().mockRejectedValue(new Error('Invalid rating: test')),
    } as any;

    const controller = new FeedbackController(mockService);

    const req: any = {
      body: { rating: 'test', category: 'gameplay' },
      headers: {},
      socket: {},
    };

    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };

    const next = vi.fn();

    await controller.submitFeedback(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        message: expect.stringContaining('Invalid rating'),
      })
    );
  });
});
