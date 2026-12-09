import {
  GameSessionDurableObject,
  type WorkerEnv,
} from './durable-objects/game-session.do.js';
import { handleWorkerRequest } from './worker-router.js';

export { GameSessionDurableObject };

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleWorkerRequest(request, env);
  },
};
