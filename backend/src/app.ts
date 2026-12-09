import express, { type Express, type RequestHandler } from 'express';
import cors from 'cors';
import {
  GameController,
  type GameCommandExecutor,
} from './controllers/game.controller.js';
import { LeaderboardController } from './controllers/leaderboard.controller.js';
import { FeedbackController } from './controllers/feedback.controller.js';
import { ProfileController } from './controllers/profile.controller.js';
import { createGameRoutes } from './routes/game.routes.js';
import { createLeaderboardRoutes } from './routes/leaderboard.routes.js';
import { createFeedbackRoutes } from './routes/feedback.routes.js';
import { createProfileRoutes } from './routes/profile.routes.js';
import { createHealthRoutes } from './routes/health.routes.js';
import { errorHandler } from './middleware/error-handler.js';

export interface CreateAppOptions {
  gameExecutor?: GameCommandExecutor;
  corsOrigin?: string | string[] | boolean;
  onRequest?: RequestHandler;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();

  app.use(
    cors(
      options.corsOrigin !== undefined
        ? { origin: options.corsOrigin }
        : undefined
    )
  );
  app.use(express.json());
  if (options.onRequest) {
    app.use(options.onRequest);
  }

  // Public health check routes (for uptime probes and health monitoring)
  const healthRoutes = createHealthRoutes();
  app.use('/health', healthRoutes);
  app.use('/api/health', healthRoutes);
  app.use('/healthz', healthRoutes);
  app.get('/', (_req, res) => {
    const uptime =
      typeof process !== 'undefined' && typeof process.uptime === 'function'
        ? Math.floor(process.uptime())
        : 0;
    res.status(200).json({
      status: 'ok',
      message: 'Kazhudha backend is running',
      timestamp: new Date().toISOString(),
      uptime,
      service: 'kazhudha-backend',
    });
  });

  const gameExecutor = options.gameExecutor ?? new GameController();
  const leaderboardController = new LeaderboardController();
  const feedbackController = new FeedbackController();
  const profileController = new ProfileController();

  app.use('/api/game', createGameRoutes(gameExecutor));
  app.use('/api/leaderboard', createLeaderboardRoutes(leaderboardController));
  app.use('/api/game/leaderboard', createLeaderboardRoutes(leaderboardController));
  app.use('/api/feedback', createFeedbackRoutes(feedbackController));
  app.use('/api/game/feedback', createFeedbackRoutes(feedbackController));
  app.use('/api/profile', createProfileRoutes(profileController));
  app.use('/api/game/profile', createProfileRoutes(profileController));

  app.use(errorHandler);

  return app;
}
