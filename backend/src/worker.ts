import { httpServerHandler } from 'cloudflare:node';
import { env } from 'cloudflare:workers';
import { createApp } from './app.js';
import { configureSupabaseEnv } from './config/supabase.js';
import {
  DurableObjectGameDispatcher,
  GameSessionDurableObject,
  type WorkerEnv,
} from './durable-objects/game-session.do.js';

const workerEnv = env as unknown as WorkerEnv;
configureSupabaseEnv(workerEnv);

const parsedOrigins = workerEnv.CORS_ORIGIN
  ? workerEnv.CORS_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
  : undefined;

const app = createApp({
  gameExecutor: new DurableObjectGameDispatcher(
    () => (env as unknown as WorkerEnv).GAME_SESSION
  ),
  corsOrigin: parsedOrigins && parsedOrigins.length > 0 ? parsedOrigins : true,
  onRequest: (_req, _res, next) => {
    configureSupabaseEnv(env as unknown as WorkerEnv);
    next();
  },
});

const port = 8080;
app.listen(port);

export { GameSessionDurableObject };
export default httpServerHandler({ port });
