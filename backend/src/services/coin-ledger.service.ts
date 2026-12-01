import { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient } from '../config/supabase.js';

export type CoinTxCategory = 'EARNED' | 'SPENT' | 'REFUNDED' | 'ADJUSTED' | 'PURCHASED';

export type CoinTxType =
  | 'MATCH_WIN'
  | 'ACHIEVEMENT_REWARD'
  | 'STORE_PURCHASE'
  | 'TOURNAMENT_ENTRY'
  | 'ADMIN_GRANT'
  | 'ADMIN_DEDUCT';

export interface CoinTransaction {
  id: string;
  user_id: string;
  amount: number;
  balance_before: number;
  balance_after: number;
  category: CoinTxCategory;
  transaction_type: CoinTxType;
  reference_id?: string | null;
  description: string;
  idempotency_key?: string | null;
  metadata?: Record<string, any>;
  created_at: string;
}

export interface CoinTransactionResult {
  success: boolean;
  transactionId?: string;
  newBalance?: number;
  alreadyProcessed?: boolean;
  error?: string;
}

export interface CoinHistoryResult {
  success: boolean;
  transactions: CoinTransaction[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  error?: string;
}

export class CoinLedgerService {
  private readonly supabase: SupabaseClient;

  constructor(supabaseClient?: SupabaseClient) {
    this.supabase = supabaseClient ?? getSupabaseClient();
  }

  /**
   * Credits coins to a player's wallet and creates an immutable ledger entry.
   *
   * @param userId The UUID of the player in public.profiles
   * @param amount Positive coin amount to credit
   * @param type The operational source type ('MATCH_WIN', 'ACHIEVEMENT_REWARD', etc.)
   * @param referenceId Optional identifier linking to match, achievement, etc.
   * @param description Human-readable explanation of the credit
   * @param idempotencyKey Optional unique key preventing duplicate processing
   * @param metadata Optional JSON data attached to the transaction
   * @param category Optional category (defaults to 'EARNED' or 'ADJUSTED')
   */
  public async creditCoins(
    userId: string,
    amount: number,
    type: CoinTxType = 'MATCH_WIN',
    referenceId?: string | null,
    description?: string,
    idempotencyKey?: string | null,
    metadata?: Record<string, any>,
    category?: CoinTxCategory
  ): Promise<CoinTransactionResult> {
    if (!userId || typeof userId !== 'string' || !userId.trim()) {
      return { success: false, error: 'Valid userId is required' };
    }

    if (amount === undefined || amount === null || typeof amount !== 'number' || isNaN(amount) || amount <= 0) {
      return { success: false, error: 'Credit amount must be a positive number greater than 0' };
    }

    const cleanAmount = Math.round(amount);
    const resolvedCategory: CoinTxCategory = category ?? (type === 'ADMIN_GRANT' ? 'ADJUSTED' : 'EARNED');
    const defaultDescription = description || `Credited ${cleanAmount} coins via ${type}`;

    return this.executeTransaction({
      userId: userId.trim(),
      amount: cleanAmount,
      category: resolvedCategory,
      type,
      referenceId: referenceId ?? null,
      description: defaultDescription,
      idempotencyKey: idempotencyKey ? idempotencyKey.trim() : null,
      metadata: metadata || {}
    });
  }

  /**
   * Debits coins from a player's wallet and creates an immutable ledger entry.
   * Rejects if the player does not have sufficient balance.
   *
   * @param userId The UUID of the player in public.profiles
   * @param amount Positive coin amount to debit (will be stored as negative)
   * @param type The operational source type ('STORE_PURCHASE', 'TOURNAMENT_ENTRY', etc.)
   * @param referenceId Optional identifier linking to store item, tournament, etc.
   * @param description Human-readable explanation of the debit
   * @param idempotencyKey Optional unique key preventing duplicate processing
   * @param metadata Optional JSON data attached to the transaction
   * @param category Optional category (defaults to 'SPENT' or 'ADJUSTED')
   */
  public async debitCoins(
    userId: string,
    amount: number,
    type: CoinTxType = 'STORE_PURCHASE',
    referenceId?: string | null,
    description?: string,
    idempotencyKey?: string | null,
    metadata?: Record<string, any>,
    category?: CoinTxCategory
  ): Promise<CoinTransactionResult> {
    if (!userId || typeof userId !== 'string' || !userId.trim()) {
      return { success: false, error: 'Valid userId is required' };
    }

    if (amount === undefined || amount === null || typeof amount !== 'number' || isNaN(amount) || amount <= 0) {
      return { success: false, error: 'Debit amount must be a positive number greater than 0' };
    }

    const cleanAmount = Math.round(amount);
    const resolvedCategory: CoinTxCategory = category ?? (type === 'ADMIN_DEDUCT' ? 'ADJUSTED' : 'SPENT');
    const defaultDescription = description || `Debited ${cleanAmount} coins via ${type}`;

    // Negative amount for debit in procedure & ledger
    return this.executeTransaction({
      userId: userId.trim(),
      amount: -cleanAmount,
      category: resolvedCategory,
      type,
      referenceId: referenceId ?? null,
      description: defaultDescription,
      idempotencyKey: idempotencyKey ? idempotencyKey.trim() : null,
      metadata: metadata || {}
    });
  }

  /**
   * Retrieves paginated coin transaction history for a player ordered newest first.
   *
   * @param userId The UUID of the player
   * @param page Page index (1-based, default: 1)
   * @param pageSize Number of records per page (default: 10, max: 100)
   */
  public async getTransactionHistory(
    userId: string,
    page: number = 1,
    pageSize: number = 10
  ): Promise<CoinHistoryResult> {
    if (!userId || typeof userId !== 'string' || !userId.trim()) {
      return {
        success: false,
        transactions: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
        error: 'Valid userId is required'
      };
    }

    const validPage = Math.max(1, Math.floor(page) || 1);
    const validPageSize = Math.max(1, Math.min(100, Math.floor(pageSize) || 10));
    const from = (validPage - 1) * validPageSize;
    const to = from + validPageSize - 1;

    try {
      const { data, count, error } = await this.supabase
        .from('coin_transactions')
        .select('*', { count: 'exact' })
        .eq('user_id', userId.trim())
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) {
        return {
          success: false,
          transactions: [],
          total: 0,
          page: validPage,
          pageSize: validPageSize,
          totalPages: 0,
          error: error.message
        };
      }

      const total = count ?? (data?.length || 0);
      const totalPages = Math.ceil(total / validPageSize);

      return {
        success: true,
        transactions: (data || []) as CoinTransaction[],
        total,
        page: validPage,
        pageSize: validPageSize,
        totalPages
      };
    } catch (err: any) {
      return {
        success: false,
        transactions: [],
        total: 0,
        page: validPage,
        pageSize: validPageSize,
        totalPages: 0,
        error: err?.message || 'Failed to fetch coin transaction history'
      };
    }
  }

  /**
   * Internal runner invoking `transact_player_coins` RPC procedure with fallback support.
   */
  private async executeTransaction(params: {
    userId: string;
    amount: number;
    category: CoinTxCategory;
    type: CoinTxType;
    referenceId: string | null;
    description: string;
    idempotencyKey: string | null;
    metadata: Record<string, any>;
  }): Promise<CoinTransactionResult> {
    try {
      // 1. Invoke stored procedure `transact_player_coins`
      const { data, error } = await this.supabase.rpc('transact_player_coins', {
        p_user_id: params.userId,
        p_amount: params.amount,
        p_category: params.category,
        p_tx_type: params.type,
        p_description: params.description,
        p_reference_id: params.referenceId,
        p_idempotency_key: params.idempotencyKey,
        p_metadata: params.metadata
      });

      if (error) {
        // If the stored procedure does not exist in this environment, execute via fallback
        if (error.message?.includes('does not exist') || error.code === '42883') {
          return await this.fallbackDirectTransaction(params);
        }

        return {
          success: false,
          error: error.message || 'Transaction procedure failed'
        };
      }

      const row = Array.isArray(data) ? data[0] : data;
      if (!row) {
        return {
          success: false,
          error: 'No result returned from transaction procedure'
        };
      }

      return {
        success: true,
        transactionId: row.transaction_id,
        newBalance: Number(row.new_balance),
        alreadyProcessed: Boolean(row.already_processed)
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Unexpected transaction error'
      };
    }
  }

  /**
   * Direct database queries fallback if the stored procedure is not installed.
   */
  private async fallbackDirectTransaction(params: {
    userId: string;
    amount: number;
    category: CoinTxCategory;
    type: CoinTxType;
    referenceId: string | null;
    description: string;
    idempotencyKey: string | null;
    metadata: Record<string, any>;
  }): Promise<CoinTransactionResult> {
    // 1. Idempotency check
    if (params.idempotencyKey) {
      const { data: existing } = await this.supabase
        .from('coin_transactions')
        .select('id, balance_after')
        .eq('idempotency_key', params.idempotencyKey)
        .maybeSingle();

      if (existing) {
        return {
          success: true,
          transactionId: existing.id,
          newBalance: Number(existing.balance_after),
          alreadyProcessed: true
        };
      }
    }

    // 2. Fetch current balance
    const { data: profile, error: profileErr } = await this.supabase
      .from('profiles')
      .select('coins')
      .eq('id', params.userId)
      .single();

    if (profileErr || !profile) {
      return { success: false, error: profileErr?.message || 'Profile not found' };
    }

    const currentCoins = Number(profile.coins || 0);
    const newBalance = currentCoins + params.amount;

    if (newBalance < 0) {
      return {
        success: false,
        error: `Insufficient coins: requested ${Math.abs(params.amount)}, current ${currentCoins}`
      };
    }

    // 3. Update profile balance
    const { error: updateErr } = await this.supabase
      .from('profiles')
      .update({ coins: newBalance, updated_at: new Date().toISOString() })
      .eq('id', params.userId);

    if (updateErr) {
      return { success: false, error: updateErr.message };
    }

    // 4. Insert into ledger
    const { data: txRecord, error: insertErr } = await this.supabase
      .from('coin_transactions')
      .insert({
        user_id: params.userId,
        amount: params.amount,
        balance_before: currentCoins,
        balance_after: newBalance,
        category: params.category,
        transaction_type: params.type,
        reference_id: params.referenceId,
        description: params.description,
        idempotency_key: params.idempotencyKey,
        metadata: params.metadata
      })
      .select('id')
      .single();

    if (insertErr) {
      return { success: false, error: insertErr.message };
    }

    return {
      success: true,
      transactionId: txRecord?.id,
      newBalance,
      alreadyProcessed: false
    };
  }
}

let defaultService: CoinLedgerService | null = null;
export function getCoinLedgerService(): CoinLedgerService {
  if (!defaultService) {
    defaultService = new CoinLedgerService();
  }
  return defaultService;
}
