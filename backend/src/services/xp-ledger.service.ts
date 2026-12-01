import { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient } from '../config/supabase.js';

export type XpSourceType =
  | 'HAND_WIN'
  | 'HAND_POSITION'
  | 'TOURNAMENT_WIN'
  | 'ACHIEVEMENT'
  | 'DAILY_BONUS';

export interface XpTransactionResult {
  success: boolean;
  transactionId?: string;
  alreadyProcessed?: boolean;
  error?: string;
}

export class XpLedgerService {
  private readonly supabase: SupabaseClient;

  constructor(supabaseClient?: SupabaseClient) {
    this.supabase = supabaseClient ?? getSupabaseClient();
  }

  /**
   * Credits XP to a player by inserting into public.xp_transactions.
   * PostgreSQL trigger `trg_sync_profile_xp` atomically increments public.profiles.xp,
   * and `unique_user_reward` prevents duplicate awards for the same (user_id, source_type, reference_id).
   */
  public async creditXp(
    userId: string,
    amount: number,
    sourceType: XpSourceType = 'TOURNAMENT_WIN',
    referenceId?: string | null,
    description?: string
  ): Promise<XpTransactionResult> {
    if (!userId || typeof userId !== 'string' || !userId.trim()) {
      return { success: false, error: 'Valid userId is required' };
    }

    if (
      amount === undefined ||
      amount === null ||
      typeof amount !== 'number' ||
      isNaN(amount) ||
      amount <= 0
    ) {
      return {
        success: false,
        error: 'XP amount must be a positive number greater than 0',
      };
    }

    const cleanUserId = userId.trim();
    const cleanAmount = Math.round(amount);
    const cleanRefId = referenceId ?? null;
    const resolvedDescription =
      description || `Credited ${cleanAmount} XP via ${sourceType}`;

    try {
      const { data, error } = await this.supabase
        .from('xp_transactions')
        .insert({
          user_id: cleanUserId,
          amount: cleanAmount,
          source_type: sourceType,
          reference_id: cleanRefId,
          description: resolvedDescription,
        })
        .select('id')
        .single();

      if (error) {
        if (error.code === '23505') {
          return {
            success: true,
            alreadyProcessed: true,
          };
        }
        return {
          success: false,
          error: error.message || 'Failed to insert XP transaction',
        };
      }

      return {
        success: true,
        transactionId: data?.id,
        alreadyProcessed: false,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Unexpected XP transaction error',
      };
    }
  }
}
