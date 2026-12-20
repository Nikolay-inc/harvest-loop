// Где лежит облачное сохранение. Интерфейс отдельно от Supabase — в тестах подменяется заглушкой.

import type { SupabaseClient } from '@supabase/supabase-js';
import type { CloudPayload } from '../state/merge';

export interface CloudStore {
  /** Сырые данные из облака (приводит к формату mergeSaves → migrate) или null, если сохранения нет. */
  load(userId: string): Promise<unknown>;
  save(userId: string, payload: CloudPayload): Promise<void>;
}

/** Таблица public.saves (supabase/001_init.sql): одна строка на игрока, доступ только к своей (RLS). */
export function supabaseStore(client: SupabaseClient): CloudStore {
  return {
    async load(userId) {
      const { data, error } = await client.from('saves').select('data').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return data?.data ?? null;
    },
    async save(userId, payload) {
      const { error } = await client
        .from('saves')
        .upsert({ user_id: userId, version: payload.version, data: payload, updated_at: payload.updatedAt });
      if (error) throw error;
    },
  };
}
