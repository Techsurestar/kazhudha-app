import { Router } from 'express';
import { ProfileController } from '../controllers/profile.controller.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';

export function createProfileRoutes(
  profileController: ProfileController,
  authMiddleware = createAuthMiddleware()
): Router {
  const router = Router();
  router.use(authMiddleware);

  router.patch('/username', profileController.updateUsername);
  router.put('/username', profileController.updateUsername);
  router.post('/username', profileController.updateUsername);

  return router;
}
