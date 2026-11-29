import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Observable, from, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../../core/services/auth.service';

export type FeedbackRating = 'poor' | 'fair' | 'okay' | 'good' | 'excellent';

export type FeedbackCategory =
  | 'gameplay'
  | 'design'
  | 'performance'
  | 'features'
  | 'bug'
  | 'suggestion'
  | 'other';

export interface FeedbackPayload {
  rating: FeedbackRating;
  rating_score: number;
  category: string;
  message?: string | null;
  can_contact: boolean;
  contact_email?: string | null;
  client_meta?: Record<string, any>;
}

export interface FeedbackResponse {
  success: boolean;
  id?: string;
  message?: string;
}

@Injectable({
  providedIn: 'root',
})
export class FeedbackService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly platformId = inject(PLATFORM_ID);

  private readonly baseUrl = environment.apiUrl
    ? environment.apiUrl.replace(/\/game\/?$/, '')
    : 'http://localhost:8080/api';

  /**
   * Helper to map rating string to numeric score 1-5
   */
  public static mapRatingToScore(rating: FeedbackRating): number {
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
   * Helper to attach user Bearer token if logged in
   */
  private getAuthHeaders(): Record<string, string> {
    const token = this.authService.session()?.access_token;
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
    return {};
  }

  /**
   * Gathers device and environment diagnostics
   */
  private getClientMetadata(extraMeta?: Record<string, any>): Record<string, any> {
    const isBrowser = isPlatformBrowser(this.platformId);
    return {
      ...(extraMeta || {}),
      userAgent: isBrowser && typeof navigator !== 'undefined' ? navigator.userAgent : 'Server',
      screen: isBrowser && typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'N/A',
      platform: isBrowser && typeof navigator !== 'undefined'
        ? ((navigator as any).userAgentData?.platform || navigator.platform || 'Web')
        : 'Web',
      submittedAt: new Date().toISOString(),
      isAuthenticated: this.authService.isAuthenticated(),
    };
  }

  /**
   * Submits user feedback directly to Supabase table 'feedback',
   * with automatic fallback to backend Express API.
   */
  public submitFeedback(payload: FeedbackPayload): Observable<FeedbackResponse> {
    const user = this.authService.currentUser();
    const userId = user?.id || null;
    const contactEmail = payload.contact_email || user?.email || null;
    const clientMeta = this.getClientMetadata(payload.client_meta);

    const client = this.authService.client;

    const recordToInsert = {
      user_id: userId,
      rating: payload.rating,
      rating_score: payload.rating_score || FeedbackService.mapRatingToScore(payload.rating),
      category: payload.category,
      message: payload.message ? payload.message.trim() : null,
      can_contact: payload.can_contact,
      contact_email: contactEmail,
      client_meta: clientMeta,
      status: 'NEW',
    };

    // 1. Primary Strategy: Direct Supabase client query
    if (client) {
      return from(this.submitToSupabaseDirect(client, recordToInsert)).pipe(
        catchError((dbErr) => {
          console.warn('Direct Supabase feedback insertion failed, falling back to backend API:', dbErr);
          return this.submitToBackendApi(recordToInsert);
        })
      );
    }

    // 2. Secondary Strategy: Backend Express API
    return this.submitToBackendApi(recordToInsert);
  }

  /**
   * Direct insert into Supabase 'feedback' table
   */
  private async submitToSupabaseDirect(
    client: any,
    record: Record<string, any>
  ): Promise<FeedbackResponse> {
    const { data, error } = await client
      .from('feedback')
      .insert(record)
      .select('id')
      .single();

    if (error) {
      throw error;
    }

    return {
      success: true,
      id: data?.id,
      message: 'Feedback recorded successfully',
    };
  }

  /**
   * Fallback insert via Backend Express API endpoint (/api/feedback)
   */
  private submitToBackendApi(record: Record<string, any>): Observable<FeedbackResponse> {
    const url = `${this.baseUrl}/feedback`;
    const headers = this.getAuthHeaders();

    return this.http.post<FeedbackResponse>(url, record, { headers }).pipe(
      catchError((httpErr) => {
        console.error('Backend feedback API also failed:', httpErr);
        return of({
          success: false,
          message: httpErr?.error?.message || httpErr?.message || 'Failed to submit feedback. Please try again.',
        });
      })
    );
  }
}
