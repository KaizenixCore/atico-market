// ─── ماژول‌ها — API ماژول‌های قابل فعال‌سازی فروشگاه ───────────────────────
import { adminApiFetch } from './medusa-client';

export interface ModuleItem {
  id: string;
  key: string;
  name: string;
  description: string | null;
  icon: string | null;
  is_active: boolean;
  config: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ModuleListResponse {
  modules: ModuleItem[];
  count: number;
}

/**
 * دریافت لیست همهٔ ماژول‌ها
 * GET /admin/modules
 */
export async function getModules(): Promise<ModuleListResponse> {
  return adminApiFetch<ModuleListResponse>('/admin/modules');
}

/**
 * تغییر وضعیت فعال/غیرفعال یک ماژول بر اساس key
 * POST /admin/modules/:key/toggle
 */
export async function toggleModule(key: string): Promise<{ module: ModuleItem }> {
  return adminApiFetch<{ module: ModuleItem }>(
    `/admin/modules/${encodeURIComponent(key)}/toggle`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );
}