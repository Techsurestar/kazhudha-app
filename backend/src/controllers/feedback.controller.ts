import type { Request, Response, NextFunction } from 'express';
import {
  FeedbackBackendService,
  type CreateFeedbackDTO,
} from '../services/feedback.service.js';
import type { AuthRequest } from '../middleware/auth.middleware.js';

export class FeedbackController {
  private readonly feedbackService: FeedbackBackendService;

  constructor(feedbackService?: FeedbackBackendService) {
    this.feedbackService = feedbackService ?? new FeedbackBackendService();
  }

  public submitFeedback = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const verifiedUser = (req as AuthRequest).user;
      const body = req.body || {};

      const payload: CreateFeedbackDTO = {
        user_id: verifiedUser?.id || body.user_id || null,
        rating: body.rating,
        rating_score: body.rating_score,
        category: body.category,
        message: body.message,
        can_contact: body.can_contact,
        contact_email: body.contact_email || verifiedUser?.email || null,
        client_meta: {
          ...(body.client_meta || {}),
          ip: req.ip || req.socket.remoteAddress,
          userAgent: req.headers['user-agent'] || body.client_meta?.userAgent,
        },
      };

      const result = await this.feedbackService.submitFeedback(payload);

      if (!result.success) {
        res.status(400).json(result);
        return;
      }

      res.status(201).json(result);
    } catch (err: any) {
      if (err.message && (err.message.includes('Invalid rating') || err.message.includes('Invalid category') || err.message.includes('characters'))) {
        res.status(400).json({
          success: false,
          message: err.message,
        });
        return;
      }
      next(err);
    }
  };
}
