import { describe, it, expect, vi } from 'vitest';
import { CoinLedgerService, getCoinLedgerService } from '../services/coin-ledger.service.js';

describe('CoinLedgerService', () => {
  const dummyUserId = 'user-uuid-1111-2222';

  describe('creditCoins', () => {
    it('should successfully credit coins via RPC procedure', async () => {
      const mockRpc = vi.fn().mockResolvedValue({
        data: [
          {
            transaction_id: 'tx-credit-1',
            new_balance: 150,
            already_processed: false,
          },
        ],
        error: null,
      });

      const mockClient: any = { rpc: mockRpc };
      const service = new CoinLedgerService(mockClient);

      const result = await service.creditCoins(
        dummyUserId,
        50,
        'MATCH_WIN',
        'match-123',
        'Won donkey game',
        'idemp-win-1',
        { matchRank: 1 }
      );

      expect(result.success).toBe(true);
      expect(result.transactionId).toBe('tx-credit-1');
      expect(result.newBalance).toBe(150);
      expect(result.alreadyProcessed).toBe(false);

      expect(mockRpc).toHaveBeenCalledWith('transact_player_coins', {
        p_user_id: dummyUserId,
        p_amount: 50,
        p_category: 'EARNED',
        p_tx_type: 'MATCH_WIN',
        p_description: 'Won donkey game',
        p_reference_id: 'match-123',
        p_idempotency_key: 'idemp-win-1',
        p_metadata: { matchRank: 1 },
      });
    });

    it('should auto-map category to ADJUSTED when type is ADMIN_GRANT', async () => {
      const mockRpc = vi.fn().mockResolvedValue({
        data: {
          transaction_id: 'tx-admin-grant',
          new_balance: 200,
          already_processed: false,
        },
        error: null,
      });

      const mockClient: any = { rpc: mockRpc };
      const service = new CoinLedgerService(mockClient);

      const result = await service.creditCoins(dummyUserId, 100, 'ADMIN_GRANT');

      expect(result.success).toBe(true);
      expect(mockRpc).toHaveBeenCalledWith(
        'transact_player_coins',
        expect.objectContaining({
          p_amount: 100,
          p_category: 'ADJUSTED',
          p_tx_type: 'ADMIN_GRANT',
        })
      );
    });

    it('should handle idempotent duplicate requests', async () => {
      const mockRpc = vi.fn().mockResolvedValue({
        data: [
          {
            transaction_id: 'tx-already-done',
            new_balance: 100,
            already_processed: true,
          },
        ],
        error: null,
      });

      const mockClient: any = { rpc: mockRpc };
      const service = new CoinLedgerService(mockClient);

      const result = await service.creditCoins(
        dummyUserId,
        50,
        'MATCH_WIN',
        'match-1',
        'Won match',
        'idemp-duplicate'
      );

      expect(result.success).toBe(true);
      expect(result.transactionId).toBe('tx-already-done');
      expect(result.alreadyProcessed).toBe(true);
    });

    it('should reject invalid userId', async () => {
      const service = new CoinLedgerService({} as any);

      const res1 = await service.creditCoins('', 100);
      expect(res1.success).toBe(false);
      expect(res1.error).toContain('Valid userId is required');

      const res2 = await service.creditCoins('   ', 100);
      expect(res2.success).toBe(false);
      expect(res2.error).toContain('Valid userId is required');
    });

    it('should reject non-positive amounts', async () => {
      const service = new CoinLedgerService({} as any);

      const res1 = await service.creditCoins(dummyUserId, 0);
      expect(res1.success).toBe(false);
      expect(res1.error).toContain('positive number');

      const res2 = await service.creditCoins(dummyUserId, -50);
      expect(res2.success).toBe(false);
      expect(res2.error).toContain('positive number');

      const res3 = await service.creditCoins(dummyUserId, NaN);
      expect(res3.success).toBe(false);
      expect(res3.error).toContain('positive number');
    });
  });

  describe('debitCoins', () => {
    it('should pass negative amount to RPC procedure and return new balance', async () => {
      const mockRpc = vi.fn().mockResolvedValue({
        data: [
          {
            transaction_id: 'tx-debit-1',
            new_balance: 50,
            already_processed: false,
          },
        ],
        error: null,
      });

      const mockClient: any = { rpc: mockRpc };
      const service = new CoinLedgerService(mockClient);

      const result = await service.debitCoins(
        dummyUserId,
        50,
        'STORE_PURCHASE',
        'avatar-pack-1',
        'Purchased golden donkey avatar',
        'idemp-buy-1'
      );

      expect(result.success).toBe(true);
      expect(result.transactionId).toBe('tx-debit-1');
      expect(result.newBalance).toBe(50);

      expect(mockRpc).toHaveBeenCalledWith('transact_player_coins', {
        p_user_id: dummyUserId,
        p_amount: -50,
        p_category: 'SPENT',
        p_tx_type: 'STORE_PURCHASE',
        p_description: 'Purchased golden donkey avatar',
        p_reference_id: 'avatar-pack-1',
        p_idempotency_key: 'idemp-buy-1',
        p_metadata: {},
      });
    });

    it('should auto-map category to ADJUSTED when type is ADMIN_DEDUCT', async () => {
      const mockRpc = vi.fn().mockResolvedValue({
        data: {
          transaction_id: 'tx-deduct',
          new_balance: 10,
          already_processed: false,
        },
        error: null,
      });

      const mockClient: any = { rpc: mockRpc };
      const service = new CoinLedgerService(mockClient);

      const result = await service.debitCoins(dummyUserId, 20, 'ADMIN_DEDUCT');

      expect(result.success).toBe(true);
      expect(mockRpc).toHaveBeenCalledWith(
        'transact_player_coins',
        expect.objectContaining({
          p_amount: -20,
          p_category: 'ADJUSTED',
          p_tx_type: 'ADMIN_DEDUCT',
        })
      );
    });

    it('should return error when RPC fails (e.g. insufficient coins)', async () => {
      const mockRpc = vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Insufficient coins: requested 100, current balance 20' },
      });

      const mockClient: any = { rpc: mockRpc };
      const service = new CoinLedgerService(mockClient);

      const result = await service.debitCoins(dummyUserId, 100);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Insufficient coins');
    });

    it('should reject invalid userId or non-positive amount on debit', async () => {
      const service = new CoinLedgerService({} as any);

      const res1 = await service.debitCoins('', 50);
      expect(res1.success).toBe(false);
      expect(res1.error).toContain('Valid userId is required');

      const res2 = await service.debitCoins(dummyUserId, 0);
      expect(res2.success).toBe(false);
      expect(res2.error).toContain('positive number');

      const res3 = await service.debitCoins(dummyUserId, -10);
      expect(res3.success).toBe(false);
      expect(res3.error).toContain('positive number');
    });
  });

  describe('getTransactionHistory', () => {
    it('should fetch paginated transactions and compute total pages', async () => {
      const mockTransactions = [
        {
          id: 'tx-1',
          user_id: dummyUserId,
          amount: 50,
          balance_before: 0,
          balance_after: 50,
          category: 'EARNED',
          transaction_type: 'MATCH_WIN',
          created_at: '2026-11-30T10:00:00Z',
        },
        {
          id: 'tx-2',
          user_id: dummyUserId,
          amount: -20,
          balance_before: 50,
          balance_after: 30,
          category: 'SPENT',
          transaction_type: 'STORE_PURCHASE',
          created_at: '2026-11-30T11:00:00Z',
        },
      ];

      const rangeMock = vi.fn().mockResolvedValue({
        data: mockTransactions,
        count: 25,
        error: null,
      });
      const orderMock = vi.fn(() => ({ range: rangeMock }));
      const eqMock = vi.fn(() => ({ order: orderMock }));
      const selectMock = vi.fn(() => ({ eq: eqMock }));
      const fromMock = vi.fn(() => ({ select: selectMock }));

      const mockClient: any = { from: fromMock };
      const service = new CoinLedgerService(mockClient);

      const history = await service.getTransactionHistory(dummyUserId, 2, 10);

      expect(history.success).toBe(true);
      expect(history.transactions).toHaveLength(2);
      expect(history.total).toBe(25);
      expect(history.page).toBe(2);
      expect(history.pageSize).toBe(10);
      expect(history.totalPages).toBe(3); // Math.ceil(25 / 10) = 3

      expect(fromMock).toHaveBeenCalledWith('coin_transactions');
      expect(selectMock).toHaveBeenCalledWith('*', { count: 'exact' });
      expect(eqMock).toHaveBeenCalledWith('user_id', dummyUserId);
      expect(orderMock).toHaveBeenCalledWith('created_at', { ascending: false });
      expect(rangeMock).toHaveBeenCalledWith(10, 19); // Page 2, size 10 -> indices 10 to 19
    });

    it('should reject missing or empty userId', async () => {
      const service = new CoinLedgerService({} as any);

      const result = await service.getTransactionHistory('');
      expect(result.success).toBe(false);
      expect(result.error).toContain('Valid userId is required');
      expect(result.transactions).toHaveLength(0);
    });

    it('should handle database error gracefully', async () => {
      const rangeMock = vi.fn().mockResolvedValue({
        data: null,
        count: 0,
        error: { message: 'Database connection failed' },
      });
      const orderMock = vi.fn(() => ({ range: rangeMock }));
      const eqMock = vi.fn(() => ({ order: orderMock }));
      const selectMock = vi.fn(() => ({ eq: eqMock }));
      const fromMock = vi.fn(() => ({ select: selectMock }));

      const mockClient: any = { from: fromMock };
      const service = new CoinLedgerService(mockClient);

      const result = await service.getTransactionHistory(dummyUserId, 1, 10);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Database connection failed');
      expect(result.transactions).toEqual([]);
    });
  });

  describe('fallbackDirectTransaction', () => {
    it('should execute direct fallback when stored procedure does not exist', async () => {
      // 1. RPC fails with "does not exist"
      const mockRpc = vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'function transact_player_coins does not exist', code: '42883' },
      });

      // 2. Mock profiles table & coin_transactions table
      const mockProfileSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: { coins: 100 },
            error: null,
          }),
        })),
      }));

      const mockProfileUpdate = vi.fn(() => ({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }));

      const mockCoinTxInsert = vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: { id: 'tx-fallback-123' },
            error: null,
          }),
        })),
      }));

      const mockClient: any = {
        rpc: mockRpc,
        from: vi.fn((table: string) => {
          if (table === 'profiles') {
            return {
              select: mockProfileSelect,
              update: mockProfileUpdate,
            };
          }
          if (table === 'coin_transactions') {
            return {
              insert: mockCoinTxInsert,
            };
          }
          return {};
        }),
      };

      const service = new CoinLedgerService(mockClient);

      const result = await service.creditCoins(dummyUserId, 50, 'MATCH_WIN');

      expect(result.success).toBe(true);
      expect(result.transactionId).toBe('tx-fallback-123');
      expect(result.newBalance).toBe(150);
      expect(mockProfileUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ coins: 150 })
      );
    });

    it('should return insufficient coins error during fallback debit if balance is low', async () => {
      const mockRpc = vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'function transact_player_coins does not exist', code: '42883' },
      });

      const mockClient: any = {
        rpc: mockRpc,
        from: vi.fn((table: string) => {
          if (table === 'profiles') {
            return {
              select: vi.fn(() => ({
                eq: vi.fn(() => ({
                  single: vi.fn().mockResolvedValue({
                    data: { coins: 10 },
                    error: null,
                  }),
                })),
              })),
            };
          }
          return {};
        }),
      };

      const service = new CoinLedgerService(mockClient);

      const result = await service.debitCoins(dummyUserId, 50);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Insufficient coins');
    });

    it('should return existing record in fallback when idempotency key is matched', async () => {
      const mockRpc = vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'function transact_player_coins does not exist', code: '42883' },
      });

      const mockClient: any = {
        rpc: mockRpc,
        from: vi.fn((table: string) => {
          if (table === 'coin_transactions') {
            return {
              select: vi.fn(() => ({
                eq: vi.fn(() => ({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: { id: 'tx-existing-key', balance_after: 250 },
                    error: null,
                  }),
                })),
              })),
            };
          }
          return {};
        }),
      };

      const service = new CoinLedgerService(mockClient);

      const result = await service.creditCoins(
        dummyUserId,
        50,
        'MATCH_WIN',
        undefined,
        undefined,
        'dup-key-999'
      );

      expect(result.success).toBe(true);
      expect(result.transactionId).toBe('tx-existing-key');
      expect(result.newBalance).toBe(250);
      expect(result.alreadyProcessed).toBe(true);
    });
  });

  describe('getCoinLedgerService factory', () => {
    it('should return a singleton CoinLedgerService instance', () => {
      const instance1 = getCoinLedgerService();
      const instance2 = getCoinLedgerService();

      expect(instance1).toBeInstanceOf(CoinLedgerService);
      expect(instance1).toBe(instance2);
    });
  });
});
