import { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient } from '../config/supabase.js';

export const VALID_RATINGS = ['poor', 'fair', 'okay', 'good', 'excellent'] as const;
export type FeedbackRating = typeof VALID_RATINGS[number];

export const VALID_CATEGORIES = [
  'gameplay',
  'design',
  'performance',
  'features',
  'bug',
  'suggestion',
  'other',
] as const;
export type FeedbackCategory = typeof VALID_CATEGORIES[number];

export interface CreateFeedbackDTO {
  user_id?: string | null;
  rating: FeedbackRating;
  rating_score?: number;
  category: FeedbackCategory;
  message?: string | null;
  can_contact?: boolean;
  contact_email?: string | null;
  client_meta?: Record<string, any>;
}

export interface FeedbackResult {
  success: boolean;
  id?: string;
  message?: string;
}

export class FeedbackBackendService {
  private readonly supabase: SupabaseClient;

  constructor(supabaseClient?: SupabaseClient) {
    this.supabase = supabaseClient ?? getSupabaseClient();
  }

  /**
   * Maps a rating string to its 1-5 integer score
   */
  public static mapRatingToScore(rating: string): number {
    switch (rating) {
      case 'poor': return 1;
      case 'fair': return 2;
      case 'okay': return 3;
      case 'good': return 4;
      case 'excellent': return 5;
      default: return 5;
    }
  }

  /**
   * Validates and inserts feedback into the Supabase feedback table
   */
  public async submitFeedback(payload: CreateFeedbackDTO): Promise<FeedbackResult> {
    // 1. Validation
    if (!payload.rating || !VALID_RATINGS.includes(payload.rating)) {
      throw new Error(`Invalid rating: ${payload.rating}. Must be one of: ${VALID_RATINGS.join(', ')}`);
    }

    if (!payload.category || !VALID_CATEGORIES.includes(payload.category)) {
      throw new Error(`Invalid category: ${payload.category}. Must be one of: ${VALID_CATEGORIES.join(', ')}`);
    }

    if (payload.message && payload.message.length > 500) {
      throw new Error('Feedback message must not exceed 500 characters.');
    }

    const ratingScore = payload.rating_score && payload.rating_score >= 1 && payload.rating_score <= 5
      ? payload.rating_score
      : FeedbackBackendService.mapRatingToScore(payload.rating);

    const recordToInsert = {
      user_id: payload.user_id || null,
      rating: payload.rating,
      rating_score: ratingScore,
      category: payload.category,
      message: payload.message ? payload.message.trim() : null,
      can_contact: payload.can_contact !== undefined ? !!payload.can_contact : true,
      contact_email: payload.contact_email ? payload.contact_email.trim() : null,
      client_meta: payload.client_meta || {},
      status: 'NEW',
    };

    try {
      const { data, error } = await this.supabase
        .from('feedback')
        .insert(recordToInsert)
        .select('id')
        .single();

      if (error) {
        console.error('FeedbackBackendService: Database insert error:', error);
        return {
          success: false,
          message: error.message || 'Database error inserting feedback',
        };
      }

      return {
        success: true,
        id: data?.id,
        message: 'Feedback submitted successfully',
      };
    } catch (err: any) {
      console.error('FeedbackBackendService: Unexpected error submitting feedback:', err);
      return {
        success: false,
        message: err?.message || 'Unexpected server error while persisting feedback',
      };
    }
  }
}
