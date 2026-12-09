import {
  DurableObject,
  type DurableObjectState,
} from 'cloudflare:workers';
import type { GameViewDTO, PlayRequest } from '@kazhudha/shared';
import { configureSupabaseEnv } from '../config/supabase.js';
import { GameController } from '../controllers/game.controller.js';
import {
  DurableObjectGameDispatcher,
  type WorkerEnv,
} from '../services/durable-object-dispatcher.js';
import { DurableSessionStore } from '../services/durable-session-store.js';
import type { UserSessionMetadata } from '../services/session-manager.js';

export { DurableObjectGameDispatcher, type WorkerEnv };

/**
 * Cloudflare Durable Object that owns and persists a single Kazhudha game session.
 *
 * All start / play / abandon operations for a given `sessionId` are serialized inside
 * this object and backed by SQLite storage + idle expiration alarms.
 */
export class GameSessionDurableObject extends DurableObject<WorkerEnv> {
  private readonly store: DurableSessionStore;
  private readonly controller: GameController;

  constructor(ctx: DurableObjectState, env: WorkerEnv) {
    super(ctx, env);
    configureSupabaseEnv(env);
    this.store = new DurableSessionStore(ctx.storage.sql, ctx.storage);
    this.controller = new GameController(
      undefined,
      undefined,
      undefined,
      this.store
    );

    void ctx.blockConcurrencyWhile(async () => {
      this.store.ensureSchema();
    });
  }

  public async startGame(
    sessionId = 'default',
    userMetadata?: UserSessionMetadata
  ): Promise<GameViewDTO> {
    configureSupabaseEnv(this.env);
    this.store.ensureLoaded(sessionId);
    const view = await this.controller.startGame(sessionId, userMetadata);
    await this.store.persist(sessionId);
    return view;
  }

  public async playCard(
    sessionId: string,
    request: PlayRequest
  ): Promise<GameViewDTO> {
    configureSupabaseEnv(this.env);
    this.store.ensureLoaded(sessionId);
    const view = await this.controller.playCard(sessionId, request);
    await this.store.persist(sessionId);
    return view;
  }

  public async abandonGame(
    sessionId: string
  ): Promise<{ success: boolean; message: string }> {
    configureSupabaseEnv(this.env);
    this.store.ensureLoaded(sessionId);
    const result = await this.controller.abandonGame(sessionId);
    await this.store.persist(sessionId);
    return result;
  }

  public override async alarm(): Promise<void> {
    await this.store.handleAlarm();
  }
}
