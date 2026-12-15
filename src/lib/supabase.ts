import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { apiUrl } from './api';

export type SupabaseConfigReason =
  | 'verified'
  | 'configured'
  | 'missing'
  | 'invalid_url'
  | 'project_ref_only'
  | 'swapped_url_and_key'
  | 'secret_key_blocked';

export interface SupabaseConnectionStatus {
  configured: boolean;
  reason: SupabaseConfigReason;
  hasUrl: boolean;
  hasKey: boolean;
  authReachable?: boolean;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSecretSupabaseKey(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('sb_secret_')) return true;

  const parts = trimmed.split('.');
  if (parts.length === 3) {
    try {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const payload = JSON.parse(atob(padded)) as { role?: string };
      if (payload.role === 'service_role') return true;
    } catch {
      // Ignore non-JWT keys
    }
  }
  return false;
}

function buildClient(url: string, publishableKey: string): SupabaseClient {
  return createClient(url, publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

function normalizeSupabaseUrl(raw: string | undefined): string {
  const cleaned = (raw ?? '').trim().replace(/^['"]+|['"]+$/g, '').trim();
  if (!cleaned) return '';
  if (/^[a-z0-9]{15,30}$/i.test(cleaned)) {
    return `https://${cleaned.toLowerCase()}.supabase.co`;
  }
  if (/^[a-z0-9-]+\.supabase\.(co|in|net)$/i.test(cleaned)) {
    return `https://${cleaned}`;
  }
  return cleaned;
}

const buildTimeUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const buildTimeKey =
  (
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ||
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
  )?.trim() ?? '';

const buildTimeKeyBlocked = isSecretSupabaseKey(buildTimeKey);
const buildTimeValid =
  isValidHttpUrl(buildTimeUrl) && buildTimeKey.length > 0 && !buildTimeKeyBlocked;

let activeClient: SupabaseClient | null = buildTimeValid
  ? buildClient(buildTimeUrl, buildTimeKey)
  : null;

let activeStatus: SupabaseConnectionStatus = buildTimeKeyBlocked
  ? {
      configured: false,
      reason: 'secret_key_blocked',
      hasUrl: isValidHttpUrl(buildTimeUrl),
      hasKey: false,
    }
  : buildTimeValid
    ? {
        configured: true,
        reason: 'configured',
        hasUrl: true,
        hasKey: true,
      }
    : {
        configured: false,
        reason: buildTimeUrl && !isValidHttpUrl(buildTimeUrl) ? 'invalid_url' : 'missing',
        hasUrl: Boolean(buildTimeUrl),
        hasKey: Boolean(buildTimeKey),
      };

export function getSupabaseClient(): SupabaseClient | null {
  return activeClient;
}

export function getSupabaseStatus(): SupabaseConnectionStatus {
  return activeStatus;
}

export async function ensureSupabaseClient(): Promise<{
  client: SupabaseClient | null;
  status: SupabaseConnectionStatus;
}> {
  if (activeClient) {
    return { client: activeClient, status: activeStatus };
  }

  try {
    const res = await fetch(apiUrl('/api/public-config'));
    if (!res.ok) {
      return { client: activeClient, status: activeStatus };
    }

    const payload = (await res.json()) as {
      configured?: boolean;
      reason?: string;
      authReachable?: boolean;
      hasUrl?: boolean;
      hasKey?: boolean;
      supabaseUrl?: string;
      supabasePublishableKey?: string;
    };

    const url = (payload.supabaseUrl ?? '').trim();
    const key = (payload.supabasePublishableKey ?? '').trim();

    if (key && isSecretSupabaseKey(key)) {
      activeStatus = {
        configured: false,
        reason: 'secret_key_blocked',
        hasUrl: Boolean(url),
        hasKey: false,
      };
      return { client: null, status: activeStatus };
    }

    if (payload.configured && isValidHttpUrl(url) && key.length > 0) {
      activeClient = buildClient(url, key);
      activeStatus = {
        configured: true,
        reason: payload.authReachable ? 'verified' : 'configured',
        hasUrl: true,
        hasKey: true,
        authReachable: Boolean(payload.authReachable),
      };
      return { client: activeClient, status: activeStatus };
    }

    activeStatus = {
      configured: false,
      reason:
        payload.reason === 'secret_key_blocked'
          ? 'secret_key_blocked'
          : payload.reason === 'invalid_url'
            ? 'invalid_url'
            : 'missing',
      hasUrl: Boolean(payload.hasUrl),
      hasKey: Boolean(payload.hasKey),
    };
  } catch {
    // Keep existing status if offline
  }

  return { client: activeClient, status: activeStatus };
}
