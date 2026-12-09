import { describe, it, expect, vi } from 'vitest';
import { InvalidMoveException } from '@kazhudha/shared';
import { handleWorkerRequest } from '../worker-router.js';
import type { WorkerEnv } from '../services/durable-object-dispatcher.js';

const baseEnv = {
  SUPABASE_URL: 'https://example.supabase.co',
} as unknown as WorkerEnv;

describe('Cloudflare Worker Fetch Router', () => {
  it('should respond to OPTIONS preflight and /health check', async () => {
    const preflight = await handleWorkerRequest(
      new Request('https://api.example.com/api/game/start', {
        method: 'OPTIONS',
        headers: { origin: 'https://kazhudhaclub.com' },
      }),
      baseEnv
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://kazhudhaclub.com'
    );

    const health = await handleWorkerRequest(
      new Request('https://api.example.com/health'),
      baseEnv
    );
    expect(health.status).toBe(200);
    const body = (await health.json()) as any;
    expect(body.status).toBe('ok');
    expect(body.service).toBe('kazhudha-backend');
  });

  it('should forward /api/game/start with verified user metadata and map InvalidMoveException to 400', async () => {
    const startGame = vi.fn().mockResolvedValue({ gameOver: false, humanHand: [] });
    const playCard = vi
      .fn()
      .mockRejectedValue(new InvalidMoveException('Must follow lead suit'));
    const abandonGame = vi.fn().mockResolvedValue({ success: true, message: 'ok' });

    const startRes = await handleWorkerRequest(
      new Request('https://api.example.com/api/game/start?sessionId=room-9', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid-jwt',
        },
        body: JSON.stringify({ displayName: 'Alex' }),
      }),
      baseEnv,
      {
        gameExecutor: { startGame, playCard, abandonGame },
        verifyToken: async () => ({ id: 'user-99' } as any),
      }
    );

    expect(startRes.status).toBe(200);
    expect(startGame).toHaveBeenCalledWith('room-9', {
      userId: 'user-99',
      displayName: 'Alex',
      avatarUrl: '/avatar/avatar.webp',
    });

    const playRes = await handleWorkerRequest(
      new Request('https://api.example.com/api/game/play?sessionId=room-9', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: 'human',
          card: { suit: 'HEARTS', rank: 'TWO' },
        }),
      }),
      baseEnv,
      { gameExecutor: { startGame, playCard, abandonGame } }
    );

    expect(playRes.status).toBe(400);
    expect(await playRes.json()).toEqual({ error: 'Must follow lead suit' });
  });

  it('should enforce auth on /api/profile/username and update when authenticated', async () => {
    const updateUsername = vi
      .fn()
      .mockResolvedValue({ success: true, status: 200, username: 'KingAce' });

    const unauthRes = await handleWorkerRequest(
      new Request('https://api.example.com/api/profile/username', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'KingAce' }),
      }),
      baseEnv,
      { profileService: { updateUsername } as any }
    );
    expect(unauthRes.status).toBe(401);

    const authRes = await handleWorkerRequest(
      new Request('https://api.example.com/api/profile/username', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-1',
        },
        body: JSON.stringify({ username: 'KingAce' }),
      }),
      baseEnv,
      {
        profileService: { updateUsername } as any,
        verifyToken: async () => ({ id: 'user-1' } as any),
      }
    );
    expect(authRes.status).toBe(200);
    expect(updateUsername).toHaveBeenCalledWith('user-1', 'KingAce');
  });
});
