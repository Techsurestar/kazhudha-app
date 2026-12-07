import { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient } from '../config/supabase.js';

export const USERNAME_PATTERN = /^[A-Za-z0-9_]+$/;
export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 20;

export interface UpdateUsernameResult {
  success: boolean;
  status: number;
  username?: string;
  code?: 'INVALID_USERNAME' | 'USERNAME_TAKEN' | 'PROFILE_NOT_FOUND' | 'DB_ERROR';
  message?: string;
}

export function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export class ProfileBackendService {
  private readonly supabase: SupabaseClient;

  constructor(supabaseClient?: SupabaseClient) {
    this.supabase = supabaseClient ?? getSupabaseClient();
  }

  public async updateUsername(
    userId: string,
    rawUsername: string
  ): Promise<UpdateUsernameResult> {
    const trimmed = typeof rawUsername === 'string' ? rawUsername.trim() : '';

    if (
      trimmed.length < MIN_USERNAME_LENGTH ||
      trimmed.length > MAX_USERNAME_LENGTH
    ) {
      return {
        success: false,
        status: 400,
        code: 'INVALID_USERNAME',
        message: 'Player name must be between 3 and 20 characters.',
      };
    }

    if (!USERNAME_PATTERN.test(trimmed)) {
      return {
        success: false,
        status: 400,
        code: 'INVALID_USERNAME',
        message: 'Player name may only contain letters, numbers, and underscores (_).',
      };
    }

    try {
      const { data: existingRows, error: checkError } = await this.supabase
        .from('profiles')
        .select('id')
        .ilike('username', escapeIlikePattern(trimmed))
        .neq('id', userId)
        .limit(1);

      if (checkError) {
        return {
          success: false,
          status: 500,
          code: 'DB_ERROR',
          message: checkError.message || 'Could not verify player name availability.',
        };
      }

      if (Array.isArray(existingRows) && existingRows.length > 0) {
        return {
          success: false,
          status: 409,
          code: 'USERNAME_TAKEN',
          message: 'This player name is already taken.',
        };
      }

      const { data, error } = await this.supabase
        .from('profiles')
        .update({
          username: trimmed,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId)
        .select('id, username')
        .maybeSingle();

      if (error) {
        if (error.code === '23505') {
          return {
            success: false,
            status: 409,
            code: 'USERNAME_TAKEN',
            message: 'This player name is already taken.',
          };
        }
        return {
          success: false,
          status: 500,
          code: 'DB_ERROR',
          message: error.message || 'Could not update player name.',
        };
      }

      if (!data) {
        return {
          success: false,
          status: 404,
          code: 'PROFILE_NOT_FOUND',
          message: 'Player profile not found.',
        };
      }

      return {
        success: true,
        status: 200,
        username: data.username || trimmed,
        message: 'Player name updated successfully.',
      };
    } catch (err: any) {
      return {
        success: false,
        status: 500,
        code: 'DB_ERROR',
        message: err?.message || 'Unexpected error updating player name.',
      };
    }
  }
}
