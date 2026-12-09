import { createClient, SupabaseClient } from '@supabase/supabase-js';

try {
  if (typeof process !== 'undefined' && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile();
  }
} catch {
  // .env file is optional if env vars are passed directly
}

export interface SupabaseEnvConfig {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_KEY?: string;
  SUPABASE_ANON_KEY?: string;
}

const DEFAULT_SUPABASE_URL = 'https://ishkzwbedjcwbkctpgjx.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_5SQcYGgFqE8XRU9qeiCiDw_iXZI1HI7';

let runtimeEnv: SupabaseEnvConfig | null = null;
let cachedClient: SupabaseClient | null = null;

function resolveSupabaseConfig(): { url: string; key: string } {
  const procEnv = typeof process !== 'undefined' ? process.env : {};
  const url =
    runtimeEnv?.SUPABASE_URL ||
    procEnv.SUPABASE_URL ||
    DEFAULT_SUPABASE_URL;
  const key =
    runtimeEnv?.SUPABASE_SERVICE_ROLE_KEY ||
    runtimeEnv?.SUPABASE_KEY ||
    runtimeEnv?.SUPABASE_ANON_KEY ||
    procEnv.SUPABASE_SERVICE_ROLE_KEY ||
    procEnv.SUPABASE_KEY ||
    procEnv.SUPABASE_ANON_KEY ||
    DEFAULT_SUPABASE_KEY;

  return { url, key };
}

/**
 * Configures runtime Supabase credentials (used by Cloudflare Workers `env` bindings).
 * Resets the cached client if credentials changed.
 */
export function configureSupabaseEnv(env?: SupabaseEnvConfig | null): void {
  if (!env) return;
  const next: SupabaseEnvConfig = {
    SUPABASE_URL: env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_KEY: env.SUPABASE_KEY,
    SUPABASE_ANON_KEY: env.SUPABASE_ANON_KEY,
  };

  const changed =
    !runtimeEnv ||
    runtimeEnv.SUPABASE_URL !== next.SUPABASE_URL ||
    runtimeEnv.SUPABASE_SERVICE_ROLE_KEY !== next.SUPABASE_SERVICE_ROLE_KEY ||
    runtimeEnv.SUPABASE_KEY !== next.SUPABASE_KEY ||
    runtimeEnv.SUPABASE_ANON_KEY !== next.SUPABASE_ANON_KEY;

  runtimeEnv = next;
  if (changed) {
    cachedClient = null;
  }
}

export function getSupabaseClient(): SupabaseClient {
  if (!cachedClient) {
    const { url, key } = resolveSupabaseConfig();
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedClient;
}
