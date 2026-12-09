import type { DurableObjectNamespace } from 'cloudflare:workers';
import type { GameViewDTO, PlayRequest } from '@kazhudha/shared';
import {
  BusinessException,
  InvalidMoveException,
  SessionNotFoundException,
} from '@kazhudha/shared';
import type { SupabaseEnvConfig } from '../config/supabase.js';
import type { GameCommandExecutor } from '../controllers/game.controller.js';
import type { GameSessionDurableObject } from '../durable-objects/game-session.do.js';
import type { UserSessionMetadata } from './session-manager.js';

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
