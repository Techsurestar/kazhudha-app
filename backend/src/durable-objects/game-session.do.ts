import {
  DurableObject,
  type DurableObjectNamespace,
  type DurableObjectState,
} from 'cloudflare:workers';
import type { GameViewDTO, PlayRequest } from '@kazhudha/shared';
import {
  BusinessException,
  InvalidMoveException,
  SessionNotFoundException,
} from '@kazhudha/shared';
import {
  configureSupabaseEnv,
  type SupabaseEnvConfig,
} from '../config/supabase.js';
import {
  GameController,
  type GameCommandExecutor,
} from '../controllers/game.controller.js';
import { DurableSessionStore } from '../services/durable-session-store.js';
import type { UserSessionMetadata } from '../services/session-manager.js';

export interface WorkerEnv extends SupabaseEnvConfig {
  GAME_SESSION: DurableObjectNamespace<GameSessionDurableObject>;
  CORS_ORIGIN?: string;
}

function rehydrateRpcError(err: unknown): never {
  if (err instanceof Error) {
    if (err.name === 'InvalidMoveException') {
      throw new InvalidMoveException(err.message);
    }
    if (err.name === 'SessionNotFoundException') {
      throw new SessionNotFoundException(err.message);
    }
    if (err.name === 'BusinessException') {
      throw new BusinessException(err.message);
    }
  }
  throw err;
}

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

/**
 * Dispatches game commands from the stateless Worker router to the Durable Object
 * instance pinned to `sessionId`.
 */
export class DurableObjectGameDispatcher implements GameCommandExecutor {
  constructor(
    private readonly getNamespace: () => DurableObjectNamespace<GameSessionDurableObject>
  ) {}

  private getStub(sessionId = 'default') {
    const normalizedId = sessionId || 'default';
    const namespace = this.getNamespace();
    return {
      normalizedId,
      stub: namespace.get(namespace.idFromName(normalizedId)),
    };
  }

  public async startGame(
    sessionId = 'default',
    userMetadata?: UserSessionMetadata
  ): Promise<GameViewDTO> {
    const { normalizedId, stub } = this.getStub(sessionId);
    try {
      return await stub.startGame(normalizedId, userMetadata);
    } catch (err) {
      rehydrateRpcError(err);
    }
  }

  public async playCard(
    sessionId: string,
    request: PlayRequest
  ): Promise<GameViewDTO> {
    const { normalizedId, stub } = this.getStub(sessionId);
    try {
      return await stub.playCard(normalizedId, request);
    } catch (err) {
      rehydrateRpcError(err);
    }
  }

  public async abandonGame(
    sessionId: string
  ): Promise<{ success: boolean; message: string }> {
    const { normalizedId, stub } = this.getStub(sessionId);
    try {
      return await stub.abandonGame(normalizedId);
    } catch (err) {
      rehydrateRpcError(err);
    }
  }
}
