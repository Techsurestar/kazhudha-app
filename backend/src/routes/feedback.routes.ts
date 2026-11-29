import { Router } from 'express';
import { FeedbackController } from '../controllers/feedback.controller.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';

export function createFeedbackRoutes(
  feedbackController: FeedbackController,
  authMiddleware = createAuthMiddleware()
): Router {
  const router = Router();
  // Optional auth middleware: verifies JWT if present, otherwise proceeds as guest
  router.use(authMiddleware);

  router.post('/', feedbackController.submitFeedback);

  return router;
}
