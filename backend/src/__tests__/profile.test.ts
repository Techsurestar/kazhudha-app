import { describe, it, expect, vi } from 'vitest';
import {
  ProfileBackendService,
  escapeIlikePattern,
} from '../services/profile.service.js';
import { ProfileController } from '../controllers/profile.controller.js';
import type { AuthRequest } from '../middleware/auth.middleware.js';

function createMockSupabase(options: {
  existingRows?: Array<{ id: string }>;
  checkError?: any;
  updatedRow?: { id: string; username: string } | null;
  updateError?: any;
}) {
  const mockLimit = vi.fn().mockResolvedValue({
    data: options.existingRows ?? [],
    error: options.checkError ?? null,
  });
  const mockNeq = vi.fn().mockReturnValue({ limit: mockLimit });
  const mockIlike = vi.fn().mockReturnValue({ neq: mockNeq });
  const mockSelect = vi.fn().mockReturnValue({ ilike: mockIlike });

  const mockMaybeSingle = vi.fn().mockResolvedValue({
    data: options.updatedRow !== undefined ? options.updatedRow : { id: 'user-1', username: 'Ace_99' },
    error: options.updateError ?? null,
  });
  const mockUpdateSelect = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
  const mockUpdateEq = vi.fn().mockReturnValue({ select: mockUpdateSelect });
  const mockUpdate = vi.fn().mockReturnValue({ eq: mockUpdateEq });

  const client: any = {
    from: vi.fn().mockReturnValue({
      select: mockSelect,
      update: mockUpdate,
    }),
  };

  return {
    client,
    spies: {
      mockIlike,
      mockNeq,
      mockLimit,
      mockUpdate,
      mockUpdateEq,
      mockUpdateSelect,
      mockMaybeSingle,
    },
  };
}

describe('ProfileBackendService', () => {
  it('escapes ILIKE wildcard characters', () => {
    expect(escapeIlikePattern('Ace_Player%99\\x')).toBe('Ace\\_Player\\%99\\\\x');
  });

  it('rejects invalid usernames (length and characters)', async () => {
    const { client, spies } = createMockSupabase({});
    const service = new ProfileBackendService(client);

    const tooShort = await service.updateUsername('user-1', 'ab');
    expect(tooShort.success).toBe(false);
    expect(tooShort.status).toBe(400);
    expect(tooShort.code).toBe('INVALID_USERNAME');

    const badChars = await service.updateUsername('user-1', 'Ace Player!');
    expect(badChars.success).toBe(false);
    expect(badChars.status).toBe(400);
    expect(badChars.code).toBe('INVALID_USERNAME');

    expect(spies.mockUpdate).not.toHaveBeenCalled();
  });

  it('rejects duplicate username case-insensitively with 409', async () => {
    const { client, spies } = createMockSupabase({
      existingRows: [{ id: 'other-user' }],
    });
    const service = new ProfileBackendService(client);

    const res = await service.updateUsername('user-1', 'Ace_99');
    expect(res.success).toBe(false);
    expect(res.status).toBe(409);
    expect(res.code).toBe('USERNAME_TAKEN');
    expect(spies.mockIlike).toHaveBeenCalledWith('username', 'Ace\\_99');
    expect(spies.mockNeq).toHaveBeenCalledWith('id', 'user-1');
    expect(spies.mockUpdate).not.toHaveBeenCalled();
  });

  it('updates username in public.profiles and returns 200', async () => {
    const { client, spies } = createMockSupabase({
      existingRows: [],
      updatedRow: { id: 'user-1', username: 'Ace_99' },
    });
    const service = new ProfileBackendService(client);

    const res = await service.updateUsername('user-1', '  Ace_99  ');
    expect(res).toEqual({
      success: true,
      status: 200,
      username: 'Ace_99',
      message: 'Player name updated successfully.',
    });
    expect(spies.mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ username: 'Ace_99' })
    );
    expect(spies.mockUpdateEq).toHaveBeenCalledWith('id', 'user-1');
  });

  it('returns 404 if profile row does not exist', async () => {
    const { client } = createMockSupabase({
      existingRows: [],
      updatedRow: null,
    });
    const service = new ProfileBackendService(client);

    const res = await service.updateUsername('missing-user', 'Ace_99');
    expect(res.success).toBe(false);
    expect(res.status).toBe(404);
    expect(res.code).toBe('PROFILE_NOT_FOUND');
  });

  it('maps Postgres 23505 unique constraint error to 409', async () => {
    const { client } = createMockSupabase({
      existingRows: [],
      updatedRow: null,
      updateError: { code: '23505', message: 'duplicate key value' },
    });
    const service = new ProfileBackendService(client);

    const res = await service.updateUsername('user-1', 'Ace_99');
    expect(res.success).toBe(false);
    expect(res.status).toBe(409);
    expect(res.code).toBe('USERNAME_TAKEN');
  });
});

describe('ProfileController', () => {
  it('returns 401 when req.user is missing', async () => {
    const controller = new ProfileController(new ProfileBackendService(createMockSupabase({}).client));
    const req = { body: { username: 'Ace_99' }, user: null } as unknown as AuthRequest;
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const res: any = { status };

    await controller.updateUsername(req, res, vi.fn());

    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
  });

  it('updates username for verified user', async () => {
    const { client } = createMockSupabase({
      updatedRow: { id: 'user-123', username: 'Shadow_Ace' },
    });
    const controller = new ProfileController(new ProfileBackendService(client));
    const req = {
      body: { username: 'Shadow_Ace' },
      user: { id: 'user-123' },
    } as unknown as AuthRequest;
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const res: any = { status };

    await controller.updateUsername(req, res, vi.fn());

    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        username: 'Shadow_Ace',
      })
    );
  });
});
