// ─── Telegram Module — API Client ───────────────────────────────────────
import { adminApiFetch } from './medusa-client';

export interface TelegramStatus {
  state: 'configured' | 'connected' | 'disconnected';
  connected: boolean;
  checkedAt: string | null;
  detail: string;
  lastError: string | null;
  apiBase: string;
  usingRelay: boolean;
  hasToken: boolean;
  hasApiBase: boolean;
  hasRelaySecret: boolean;
  apiBaseHost: string | null;
  diagnostic: string | null;
}

export interface TelegramCategoryToggle {
  id: string;
  name: string;
  enabled: boolean;
}

export interface TelegramSettings {
  channel_id: string | null;
  auto_send: boolean;
  send_media: boolean;
  caption: string | null;
  storefront_url: string | null;
  schedule: { enabled: boolean; times: string[] };
  categories: TelegramCategoryToggle[];
}

export interface TelegramPublicSettings {
  config: TelegramSettings;
  env: {
    hasToken: boolean;
    hasApiBase: boolean;
    hasRelaySecret: boolean;
    apiBase: string;
    usingRelay: boolean;
  };
}

export interface TelegramQueueItem {
  id: string;
  product_id: string;
  title: string;
  thumbnail: string | null;
  handle: string | null;
  status: string;
  send_attempts: number;
  last_error: string | null;
  telegram_message_id: string | null;
  chat_id: string | null;
  created_at: string;
  updated_at: string;
  sent_at: string | null;
}

export interface TelegramLogItem {
  id: string;
  event_type: string;
  event_name: string | null;
  message: string | null;
  detail: Record<string, unknown> | null;
  created_at: string;
}

export interface TelegramCredentials {
  source: 'db' | 'env';
  hasBotToken: boolean;
  botTokenMasked: string;
  hasRelaySecret: boolean;
  relaySecretFingerprint: string;
  apiBase: string;
  apiBaseHost: string;
  channelId: string;
  envHasToken: boolean;
}

export interface TestConnectionResult {
  ok: boolean;
  connected: boolean;
  message: string;
  diagnostic: string | null;
  username: string | null;
}

/** کلاینت متمرکز همهٔ اکشن‌های ماژول تلگرام */
export const telegramApi = {
  // ── اتصال ──
  status() {
    return adminApiFetch<TelegramStatus>('/admin/telegram/status');
  },
  testConnection() {
    return adminApiFetch<TelegramStatus>('/admin/telegram/check', { method: 'POST' });
  },
  testConnectionDetailed() {
    return adminApiFetch<TestConnectionResult>('/admin/telegram/connection-check', { method: 'POST' });
  },
  getSettings() {
    return adminApiFetch<TelegramPublicSettings>('/admin/telegram/settings');
  },
  saveSettings(config: Partial<TelegramSettings>) {
    return adminApiFetch<TelegramPublicSettings>('/admin/telegram/settings', {
      method: 'PUT',
      body: JSON.stringify(config),
    });
  },
  getCredentials() {
    return adminApiFetch<TelegramCredentials>('/admin/telegram/credentials');
  },
  saveCredentials(cfg: {
    botToken?: string;
    relaySecret?: string;
    apiBase?: string;
    channelId?: string;
  }) {
    return adminApiFetch<TelegramCredentials>('/admin/telegram/credentials', {
      method: 'PUT',
      body: JSON.stringify(cfg),
    });
  },

  // ── صف ارسال ──
  getQueue(params?: { limit?: number; offset?: number; status?: string; q?: string; category?: string }) {
    return adminApiFetch<{ items: any[]; count: number }>('/admin/telegram/queue', { params });
  },
  getQueueV2(params?: { page?: number; limit?: number; status?: string; q?: string; category?: string }) {
    return adminApiFetch<{ items: any[]; total: number; page: number; limit: number; pageCount: number; counts: { posted: number; notPosted: number; failed: number } }>(
      '/admin/telegram/queue',
      { params: { ...params } }
    );
  },
  bulkSendProductIds(productIds: string[]) {
    return adminApiFetch<{ results: { id: string; status: string; plan?: string; reason?: string }[] }>('/admin/telegram/queue/bulk-send', {
      method: 'POST',
      body: JSON.stringify({ product_ids: productIds }),
    });
  },
  verifyQueue(productIds: string[]) {
    return adminApiFetch<{ results: { product_id: string; channel_state: string; verified_at: string | null; verify_error: string | null }[] }>('/admin/telegram/queue/verify', {
      method: 'POST',
      body: JSON.stringify({ product_ids: productIds }),
    });
  },
  enqueueProduct(productId: string) {
    return adminApiFetch<{ added: boolean; reason?: string }>('/admin/telegram/queue', {
      method: 'POST',
      body: JSON.stringify({ product_id: productId }),
    });
  },
  removeQueueItem(id: string) {
    return adminApiFetch<{ success: boolean }>(`/admin/telegram/queue/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  deleteFromChannel(id: string) {
    return adminApiFetch<{ success: boolean }>(
      `/admin/telegram/queue/${encodeURIComponent(id)}/delete-from-channel`,
      { method: 'POST' }
    );
  },
  sendNow() {
    return adminApiFetch<{ dispatched: number; failed: number }>('/admin/telegram/queue/send-now', { method: 'POST' });
  },

  // ── دسته‌بندی‌ها ──
  getCategories() {
    return adminApiFetch<{ categories: TelegramCategoryToggle[] }>('/admin/telegram/categories');
  },
  setCategory(categoryId: string, name: string, enabled: boolean) {
    return adminApiFetch<{ categories: TelegramCategoryToggle[] }>('/admin/telegram/categories', {
      method: 'PUT',
      body: JSON.stringify({ category_id: categoryId, name, enabled }),
    });
  },

  // ── لاگ‌ها ──
  getLogs(page?: { limit?: number; offset?: number; eventType?: string }) {
    return adminApiFetch<{ items: TelegramLogItem[]; count: number }>('/admin/telegram/logs', { params: page });
  },
  purgeLogs(days = 30) {
    return adminApiFetch<{ deleted: number }>('/admin/telegram/logs/purge', {
      method: 'POST',
      body: JSON.stringify({ days }),
    });
  },
  deleteLogs(opts: { mode: 'older_than' | 'all' | 'by_type'; days?: number; event_type?: string }) {
    return adminApiFetch<{ deleted: number; remaining: number; mode: string }>('/admin/telegram/logs', {
      method: 'DELETE',
      body: JSON.stringify(opts),
    });
  },

  // ── قالب پست محصول (F13.1) ──
  getTemplate() {
    return adminApiFetch<{ template: any; variables: { key: string; desc: string; sample: string }[] }>(
      '/admin/telegram/template'
    );
  },
  saveTemplate(patch: Record<string, unknown>) {
    return adminApiFetch<{ template: any; ok: boolean }>('/admin/telegram/template', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },
  previewTemplate(productId?: string, template?: any) {
    return adminApiFetch<any>('/admin/telegram/template/preview', {
      method: 'POST',
      body: JSON.stringify({ productId, template }),
    });
  },
  testSendTemplate(productId: string, force = false) {
    return adminApiFetch<any>('/admin/telegram/template/send-message', {
      method: 'POST',
      body: JSON.stringify({ productId, force }),
    });
  },
  resetTemplate() {
    return adminApiFetch<{ ok: boolean; template: any }>('/admin/telegram/template/reset', { method: 'POST' });
  },
  getPosts(params?: { limit?: number; offset?: number }) {
    return adminApiFetch<{ items: any[]; count: number }>('/admin/telegram/posts', { params });
  },
};
