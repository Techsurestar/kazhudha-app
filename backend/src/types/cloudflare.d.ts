declare module 'cloudflare:workers' {
  export interface SqlStorageCursor<T = Record<string, unknown>> {
    toArray(): T[];
    one(): T;
  }

  export interface SqlStorage {
    exec<T = Record<string, unknown>>(
      query: string,
      ...bindings: unknown[]
    ): SqlStorageCursor<T>;
  }

  export interface DurableObjectStorage {
    readonly sql: SqlStorage;
    getAlarm(): Promise<number | null>;
    setAlarm(scheduledTime: number | Date): Promise<void>;
    deleteAlarm(): Promise<void>;
    deleteAll(): Promise<void>;
  }

  export interface DurableObjectState {
    readonly storage: DurableObjectStorage;
    blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T>;
  }

  export interface DurableObjectStub<T = Record<string, unknown>> {
    fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
  }

  export type DurableObjectRpcStub<T> = {
    [K in keyof T]: T[K] extends (...args: infer A) => infer R
      ? (...args: A) => Promise<Awaited<R>>
      : T[K];
  };

  export interface DurableObjectNamespace<T = unknown> {
    idFromName(name: string): unknown;
    get(id: unknown): DurableObjectRpcStub<T>;
  }

  export class DurableObject<Env = Record<string, unknown>> {
    protected readonly ctx: DurableObjectState;
    protected readonly env: Env;
    constructor(ctx: DurableObjectState, env: Env);
    fetch?(request: Request): Response | Promise<Response>;
    alarm?(): void | Promise<void>;
  }

  export const env: Record<string, unknown>;
}

declare module 'cloudflare:node' {
  export function httpServerHandler(options: {
    port: number;
  }): {
    fetch(request: Request, env: unknown, ctx: unknown): Promise<Response>;
  };
}
