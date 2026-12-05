import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfigMeta {
  url: string;
  anonKey: string;
}

let cachedClient: SupabaseClient | null | undefined = undefined;
let cachedConfig: SupabaseConfigMeta | null = null;
let initPromise: Promise<SupabaseClient | null> | null = null;

function isValidSupabaseHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function createTypedClient(url: string, anonKey: string): SupabaseClient | null {
  const cleanUrl = url.trim();
  const cleanKey = anonKey.trim();
  if (!cleanUrl || !cleanKey || !isValidSupabaseHttpUrl(cleanUrl)) {
    return null;
  }
  const client = createClient(cleanUrl, cleanKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    realtime: {
      params: {
        eventsPerSecond: 20,
      },
    },
  });
  cachedConfig = { url: cleanUrl, anonKey: cleanKey };
  return client;
}

export function getSupabaseConfigSync(): SupabaseConfigMeta | null {
  return cachedConfig;
}

export function getSupabaseClientSync(): SupabaseClient | null {
  if (cachedClient !== undefined) {
    return cachedClient;
  }
  const env = import.meta.env as Record<string, string | undefined>;
  const envUrl = env.VITE_SUPABASE_URL ?? '';
  const envKey = env.VITE_SUPABASE_ANON_KEY ?? '';
  const client = createTypedClient(envUrl, envKey);
  if (client) {
    cachedClient = client;
    return cachedClient;
  }
  return null;
}

function isStaticOnlyHost(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.protocol === 'file:') return true;
  const host = window.location.hostname.toLowerCase();
  return (
    host.endsWith('.github.io') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.netlify.app')
  );
}

export async function getSupabaseClientAsync(): Promise<SupabaseClient | null> {
  if (cachedClient !== undefined) {
    return cachedClient;
  }
  const syncClient = getSupabaseClientSync();
  if (syncClient) {
    return syncClient;
  }
  if (isStaticOnlyHost()) {
    cachedClient = null;
    return null;
  }
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const res = await fetch('./api/supabase-config', { cache: 'no-store' });
        if (!res.ok) {
          cachedClient = null;
          return null;
        }
        const data = (await res.json()) as {
          url?: unknown;
          anonKey?: unknown;
        };
        if (typeof data.url === 'string' && typeof data.anonKey === 'string') {
          cachedClient = createTypedClient(data.url, data.anonKey);
          return cachedClient;
        }
      } catch {
        // Running without backend config endpoint or Supabase not configured yet
      }
      cachedClient = null;
      return null;
    })();
  }
  return initPromise;
}
