import { describe, it, expect, vi } from 'vitest';
import { XpLedgerService } from '../services/xp-ledger.service.js';

describe('XpLedgerService', () => {
  it('should insert an xp_transactions row on creditXp', async () => {
    const mockSingle = vi.fn().mockResolvedValue({
      data: { id: 'xp-tx-1' },
      error: null,
    });
    const mockSelect = vi.fn().mockReturnValue({ single: mockSingle });
    const mockInsert = vi.fn().mockReturnValue({ select: mockSelect });
    const mockClient: any = {
      from: vi.fn().mockReturnValue({ insert: mockInsert }),
    };

    const service = new XpLedgerService(mockClient);
    const result = await service.creditXp(
      'user-123',
      90,
      'TOURNAMENT_WIN',
      'match-123',
      'Match completed (Rank #1: 40 hand + 50 match bonus)'
    );

    expect(result).toEqual({
      success: true,
      transactionId: 'xp-tx-1',
      alreadyProcessed: false,
    });
    expect(mockClient.from).toHaveBeenCalledWith('xp_transactions');
    expect(mockInsert).toHaveBeenCalledWith({
      user_id: 'user-123',
      amount: 90,
      source_type: 'TOURNAMENT_WIN',
      reference_id: 'match-123',
      description: 'Match completed (Rank #1: 40 hand + 50 match bonus)',
    });
  });

  it('should handle unique_user_reward conflict (23505) idempotently', async () => {
    const mockSingle = vi.fn().mockResolvedValue({
      data: null,
      error: { code: '23505', message: 'duplicate key value violates unique constraint' },
    });
    const mockSelect = vi.fn().mockReturnValue({ single: mockSingle });
    const mockInsert = vi.fn().mockReturnValue({ select: mockSelect });
    const mockClient: any = {
      from: vi.fn().mockReturnValue({ insert: mockInsert }),
    };

    const service = new XpLedgerService(mockClient);
    const result = await service.creditXp('user-123', 90, 'TOURNAMENT_WIN', 'match-123');

    expect(result).toEqual({
      success: true,
      alreadyProcessed: true,
    });
  });

  it('should reject invalid userId or non-positive amount', async () => {
    const service = new XpLedgerService({} as any);

    const badUser = await service.creditXp('', 50);
    expect(badUser.success).toBe(false);

    const zeroXp = await service.creditXp('user-123', 0);
    expect(zeroXp.success).toBe(false);

    const negXp = await service.creditXp('user-123', -10);
    expect(negXp.success).toBe(false);
  });
});
