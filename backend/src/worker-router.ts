import {
  BusinessException,
  InvalidMoveException,
  SessionNotFoundException,
  type PlayRequest,
} from '@kazhudha/shared';
import type { User } from '@supabase/supabase-js';
import {
  configureSupabaseEnv,
  getSupabaseClient,
} from './config/supabase.js';
import type { GameCommandExecutor } from './controllers/game.controller.js';
import {
  DurableObjectGameDispatcher,
  type WorkerEnv,
} from './services/durable-object-dispatcher.js';
import { FeedbackBackendService } from './services/feedback.service.js';
import {
  LeaderboardBackendService,
  type LeaderboardPeriod,
} from './services/leaderboard.service.js';
import { ProfileBackendService } from './services/profile.service.js';

export interface WorkerServices {
  gameExecutor?: GameCommandExecutor;
  leaderboardService?: LeaderboardBackendService;
  feedbackService?: FeedbackBackendService;
  profileService?: ProfileBackendService;
  verifyToken?: (token: string) => Promise<User | null>;
}

function buildCorsHeaders(request: Request, env: WorkerEnv): Headers {
  const headers = new Headers();
  const requestOrigin = request.headers.get('origin');
  const configured = env.CORS_ORIGIN?.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  let allowOrigin = '*';
  if (configured && configured.length > 0) {
    if (requestOrigin && configured.includes(requestOrigin)) {
      allowOrigin = requestOrigin;
    } else {
      allowOrigin = configured[0];
    }
  } else if (requestOrigin) {
    allowOrigin = requestOrigin;
  }

  headers.set('Access-Control-Allow-Origin', allowOrigin);
  headers.set(
    'Access-Control-Allow-Methods',
    'GET, POST, PUT, PATCH, DELETE, OPTIONS'
  );
  headers.set(
    'Access-Control-Allow-Headers',
    request.headers.get('access-control-request-headers') ||
      'Content-Type, Authorization'
  );
  headers.set('Vary', 'Origin');
  return headers;
}

function jsonResponse(
  data: unknown,
  status: number,
  corsHeaders: Headers
): Response {
  const headers = new Headers(corsHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(data), { status, headers });
}

async function parseJsonBody(request: Request): Promise<Record<string, any>> {
  const contentType = request.headers.get('content-type') || '';
  if (!request.body && !contentType.includes('application/json')) {
    return {};
  }
  try {
    const text = await request.text();
    if (!text.trim()) return {};
    return JSON.parse(text) as Record<string, any>;
  } catch {
    return {};
  }
}

async function resolveVerifiedUser(
  request: Request,
  services?: WorkerServices
): Promise<User | null> {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.substring(7).trim();
  if (!token) {
    return null;
  }

  if (services?.verifyToken) {
    try {
      return await services.verifyToken(token);
    } catch {
      return null;
    }
  }

  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.getUser(token);
    if (!error && data?.user) {
      return data.user;
    }
  } catch (err) {
    console.warn('Auth token verification exception:', err);
  }

  return null;
}

function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

export async function handleWorkerRequest(
  request: Request,
  env: WorkerEnv,
  services?: WorkerServices
): Promise<Response> {
  configureSupabaseEnv(env);
  const corsHeaders = buildCorsHeaders(request, env);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const url = new URL(request.url);
  const path = normalizePath(url.pathname);
  const method = request.method.toUpperCase();

  try {
    // Health routes
    if (
      method === 'GET' &&
      (path === '/' ||
        path === '/health' ||
        path === '/healthz' ||
        path === '/api/health' ||
        path === '/health/health' ||
        path === '/health/healthz' ||
        path === '/api/health/health' ||
        path === '/api/health/healthz')
    ) {
      return jsonResponse(
        {
          status: 'ok',
          ...(path === '/' ? { message: 'Kazhudha backend is running' } : {}),
          timestamp: new Date().toISOString(),
          uptime: 0,
          service: 'kazhudha-backend',
        },
        200,
        corsHeaders
      );
    }

    const gameExecutor =
      services?.gameExecutor ??
      new DurableObjectGameDispatcher(() => env.GAME_SESSION);

    // Game routes
    if (path === '/api/game/start' && (method === 'GET' || method === 'POST')) {
      const verifiedUser = await resolveVerifiedUser(request, services);
      const body = method === 'POST' ? await parseJsonBody(request) : {};
      const sessionId =
        url.searchParams.get('sessionId') || body.sessionId || 'default';

      const userMetadata = {
        userId: verifiedUser ? verifiedUser.id : undefined,
        displayName: body.displayName || 'Player 1 (You)',
        avatarUrl: body.avatarUrl || '/avatar/avatar.webp',
      };

      const view = await gameExecutor.startGame(sessionId, userMetadata);
      return jsonResponse(view, 200, corsHeaders);
    }

    if (path === '/api/game/play' && method === 'POST') {
      await resolveVerifiedUser(request, services);
      const body = await parseJsonBody(request);
      const sessionId =
        url.searchParams.get('sessionId') || body.sessionId || 'default';
      const view = await gameExecutor.playCard(sessionId, body as PlayRequest);
      return jsonResponse(view, 200, corsHeaders);
    }

    if (
      path === '/api/game/abandon' &&
      (method === 'GET' || method === 'POST')
    ) {
      await resolveVerifiedUser(request, services);
      const body = method === 'POST' ? await parseJsonBody(request) : {};
      const sessionId =
        url.searchParams.get('sessionId') || body.sessionId || 'default';
      const result = await gameExecutor.abandonGame(sessionId);
      return jsonResponse(result, 200, corsHeaders);
    }

    // Leaderboard routes
    if (
      (path === '/api/leaderboard' || path === '/api/game/leaderboard') &&
      method === 'GET'
    ) {
      const verifiedUser = await resolveVerifiedUser(request, services);
      const period =
        (url.searchParams.get('period') as LeaderboardPeriod) || 'all-time';
      const parsedPage = parseInt(url.searchParams.get('page') || '1', 10);
      const parsedPageSize = parseInt(
        url.searchParams.get('pageSize') || '10',
        10
      );

      const leaderboardService =
        services?.leaderboardService ?? new LeaderboardBackendService();
      const result = await leaderboardService.getLeaderboard(
        period,
        isNaN(parsedPage) ? 1 : parsedPage,
        isNaN(parsedPageSize) ? 10 : parsedPageSize,
        verifiedUser?.id,
        url.searchParams.get('displayName') || undefined,
        url.searchParams.get('avatarUrl') || undefined
      );
      return jsonResponse(result, 200, corsHeaders);
    }

    // Feedback routes
    if (
      (path === '/api/feedback' || path === '/api/game/feedback') &&
      method === 'POST'
    ) {
      const verifiedUser = await resolveVerifiedUser(request, services);
      const body = await parseJsonBody(request);
      const feedbackService =
        services?.feedbackService ?? new FeedbackBackendService();

      try {
        const result = await feedbackService.submitFeedback({
          user_id: verifiedUser?.id || body.user_id || null,
          rating: body.rating,
          rating_score: body.rating_score,
          category: body.category,
          message: body.message,
          can_contact: body.can_contact,
          contact_email: body.contact_email || verifiedUser?.email || null,
          client_meta: {
            ...(body.client_meta || {}),
            ip: request.headers.get('cf-connecting-ip') || undefined,
            userAgent:
              request.headers.get('user-agent') || body.client_meta?.userAgent,
          },
        });

        if (!result.success) {
          return jsonResponse(result, 400, corsHeaders);
        }
        return jsonResponse(result, 201, corsHeaders);
      } catch (err: any) {
        if (
          err?.message &&
          (err.message.includes('Invalid rating') ||
            err.message.includes('Invalid category') ||
            err.message.includes('characters'))
        ) {
          return jsonResponse(
            { success: false, message: err.message },
            400,
            corsHeaders
          );
        }
        throw err;
      }
    }

    // Profile username routes
    if (
      (path === '/api/profile/username' ||
        path === '/api/game/profile/username') &&
      (method === 'PATCH' || method === 'PUT' || method === 'POST')
    ) {
      const verifiedUser = await resolveVerifiedUser(request, services);
      if (!verifiedUser?.id) {
        return jsonResponse(
          {
            success: false,
            message: 'Authentication required to update player name.',
          },
          401,
          corsHeaders
        );
      }

      const body = await parseJsonBody(request);
      const profileService =
        services?.profileService ?? new ProfileBackendService();
      const result = await profileService.updateUsername(
        verifiedUser.id,
        typeof body.username === 'string' ? body.username : ''
      );

      return jsonResponse(
        {
          success: result.success,
          ...(result.username ? { username: result.username } : {}),
          ...(result.code ? { code: result.code } : {}),
          ...(result.message ? { message: result.message } : {}),
        },
        result.status,
        corsHeaders
      );
    }

    return jsonResponse({ error: 'Not found' }, 404, corsHeaders);
  } catch (err: any) {
    if (
      err instanceof InvalidMoveException ||
      err instanceof BusinessException ||
      err instanceof SessionNotFoundException ||
      err?.name === 'InvalidMoveException' ||
      err?.name === 'BusinessException' ||
      err?.name === 'SessionNotFoundException'
    ) {
      return jsonResponse({ error: err.message }, 400, corsHeaders);
    }

    console.error('Unhandled worker error:', err);
    return jsonResponse(
      { error: err?.message || 'Internal server error' },
      500,
      corsHeaders
    );
  }
}
