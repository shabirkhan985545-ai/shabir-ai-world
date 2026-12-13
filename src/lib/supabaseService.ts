import type { User } from '@supabase/supabase-js';
import { getSupabaseClient } from './supabase';
import type { GenerationHistoryRecord, StudioMode, UserProfile } from '../types';

function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      'Supabase client is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
    );
  }
  return client;
}

export async function loadOrCreateProfile(user: User): Promise<UserProfile> {
  const client = requireClient();

  const { data: existing, error: selectError } = await client
    .from('profiles')
    .select('id, email, full_name, avatar_url, created_at, updated_at')
    .eq('id', user.id)
    .maybeSingle();

  if (selectError) {
    throw new Error(selectError.message);
  }

  if (existing) {
    return existing as UserProfile;
  }

  const fallbackName =
    typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name.trim()
      : '';

  const { data: created, error: upsertError } = await client
    .from('profiles')
    .upsert(
      {
        id: user.id,
        email: user.email ?? '',
        full_name: fallbackName || null,
      },
      { onConflict: 'id' },
    )
    .select('id, email, full_name, avatar_url, created_at, updated_at')
    .single();

  if (upsertError) {
    throw new Error(upsertError.message);
  }

  return created as UserProfile;
}

export async function updateProfileName(
  userId: string,
  fullName: string,
): Promise<UserProfile> {
  const client = requireClient();
  const cleanName = fullName.trim();

  const { data, error } = await client
    .from('profiles')
    .update({
      full_name: cleanName || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select('id, email, full_name, avatar_url, created_at, updated_at')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as UserProfile;
}

export async function listUserGenerationHistory(
  userId: string,
): Promise<GenerationHistoryRecord[]> {
  const client = requireClient();

  const { data, error } = await client
    .from('generation_history')
    .select('id, user_id, mode, option_label, prompt, title, output_content, output_json, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as GenerationHistoryRecord[];
}

export async function insertGenerationHistory(input: {
  userId: string;
  mode: StudioMode;
  optionLabel?: string;
  prompt: string;
  title: string;
  outputContent: string;
  outputJson?: Record<string, unknown> | null;
}): Promise<GenerationHistoryRecord> {
  const client = requireClient();

  const { data, error } = await client
    .from('generation_history')
    .insert({
      user_id: input.userId,
      mode: input.mode,
      option_label: input.optionLabel ?? null,
      prompt: input.prompt,
      title: input.title,
      output_content: input.outputContent,
      output_json: input.outputJson ?? null,
    })
    .select('id, user_id, mode, option_label, prompt, title, output_content, output_json, created_at')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as GenerationHistoryRecord;
}

export async function deleteGenerationHistory(
  userId: string,
  recordId: string,
): Promise<void> {
  const client = requireClient();

  const { error } = await client
    .from('generation_history')
    .delete()
    .eq('id', recordId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
