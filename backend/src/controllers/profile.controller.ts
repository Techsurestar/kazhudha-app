import type { Request, Response, NextFunction } from 'express';
import { ProfileBackendService } from '../services/profile.service.js';
import type { AuthRequest } from '../middleware/auth.middleware.js';

export class ProfileController {
  private readonly profileService: ProfileBackendService;

  constructor(profileService?: ProfileBackendService) {
    this.profileService = profileService ?? new ProfileBackendService();
  }

  public updateUsername = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const verifiedUser = (req as AuthRequest).user;
      if (!verifiedUser?.id) {
        res.status(401).json({
          success: false,
          message: 'Authentication required to update player name.',
        });
        return;
      }

      const username = req.body?.username;
      const result = await this.profileService.updateUsername(
        verifiedUser.id,
        typeof username === 'string' ? username : ''
      );

      res.status(result.status).json({
        success: result.success,
        ...(result.username ? { username: result.username } : {}),
        ...(result.code ? { code: result.code } : {}),
        ...(result.message ? { message: result.message } : {}),
      });
    } catch (err) {
      next(err);
    }
  };
}
