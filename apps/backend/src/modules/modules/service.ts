import { MedusaService } from "@medusajs/framework/utils";
import Module from "./models/module";
import TelegramQueueItem from "./models/telegram-queue-item";
import TelegramLog from "./models/telegram-log";
import TelegramCredential from "./models/telegram-credential";
import TelegramPostTemplate from "./models/telegram-post-template";
import TelegramPostLog from "./models/telegram-post-log";
import TelegramProductPost from "./models/telegram-post";
import TelegramPostMap from "./models/telegram-post-map";
import {
  callTelegramApi,
  getTelegramConfigError,
  getTelegramEnv,
  getProductPathPrefix,
  getStorefrontBaseUrl,
} from "../../lib/telegram";
import {
  encryptSecret,
  decryptSecret,
  fingerprintSecret,
  getSecretsKey,
} from "../../lib/telegram-encryption";
import {
  renderTemplate,
  buildKeyboard,
  toHashtag,
  hashtagList,
  validateButtonUrl,
  htmlToText,
  truncateHtmlSafe,
} from "./template-engine";
import {
  TELEGRAM_CAPTION_MAX,
  TELEGRAM_MESSAGE_MAX,
  DEFAULT_CAPTION_TEMPLATE,
  DEFAULT_CTA_TEXT,
  DEFAULT_BUTTONS,
  TELEGRAM_MEDIA_GROUP_MAX,
  TEMPLATE_VARS,
} from "./telegram-constants";
import {
  resolveMediaUrls,
  downloadToBuffer,
  normalizeImageUrl,
} from "./media-utils";
import {
  buildProductPostContext as buildProductCtx,
  type ProductPostContext,
} from "../telegram/product-context";
import {
  classifyMedia,
  fetchImageBuffer,
  buildMediaGroupForm,
} from "../telegram/media-pipeline";
import {
  verifyChannelPost,
  type ChannelVerifyResult,
  type ChannelState,
} from "../telegram/channel-verify";
import { createHash } from "crypto";
import type { TemplateButton } from "./template-engine";

export const TELEGRAM_MODULE_KEY = "telegram_bot";

const CONFIG_CACHE_TTL_MS = 30_000;
const STATUS_CACHE_TTL_MS = 60_000;
const MAX_SEND_ATTEMPTS = 3;

interface TelegramCategoryToggle {
  id: string;
  name: string;
  enabled: boolean;
}
interface TelegramScheduleConfig {
  enabled: boolean;
  times: string[];
}
interface TelegramConfig {
  channel_id: string | null;
  auto_send: boolean;
  send_media: boolean;
  caption: string | null;
  storefront_url: string | null;
  schedule: TelegramScheduleConfig;
  categories: TelegramCategoryToggle[];
}
interface TelegramStatusResult {
  state: "configured" | "connected" | "disconnected";
  connected: boolean;
  checkedAt: string | null;
  detail: string;
  lastError: string | null;
  apiBase: string;
  usingRelay: boolean;
  /** وضعیت فقط-خواندنی env (بدون مقدار خام توکن/سکرت) */
  hasToken: boolean;
  hasApiBase: boolean;
  hasRelaySecret: boolean;
  apiBaseHost: string | null;
  /** پیام تشخیصی ریشه (body طبقه‌بندی‌شده، redacted، بدون secret) */
  diagnostic: string | null;
}

const DEFAULT_CONFIG: TelegramConfig = {
  channel_id: "-1002296920201",
  auto_send: false,
  send_media: true,
  caption: null,
  storefront_url: "https://aticomarket.com",
  schedule: { enabled: false, times: ["09:00", "14:00", "21:00"] },
  categories: [],
};

function normalizeConfig(raw: Record<string, unknown>): TelegramConfig {
  const s = (raw.schedule && typeof raw.schedule === "object"
    ? raw.schedule
    : {}) as Record<string, unknown>;
  const times = Array.isArray(s.times)
    ? (s.times as unknown[])
        .filter((t) => typeof t === "string")
        .map((t) => (t as string).trim())
        .filter(Boolean)
    : DEFAULT_CONFIG.schedule.times;
  const categories: TelegramCategoryToggle[] = Array.isArray(raw.categories)
    ? (raw.categories as any[])
        .filter((c) => c && typeof c.id === "string")
        .map((c) => ({
          id: c.id,
          name: String(c.name || c.id),
          enabled: c.enabled !== false,
        }))
    : [];
  return {
    channel_id:
      typeof raw.channel_id === "string" && raw.channel_id.trim()
        ? raw.channel_id.trim()
        : DEFAULT_CONFIG.channel_id,
    auto_send: Boolean(raw.auto_send),
    send_media:
      typeof raw.send_media === "boolean"
        ? raw.send_media
        : DEFAULT_CONFIG.send_media,
    caption:
      typeof raw.caption === "string" && raw.caption.trim()
        ? raw.caption.trim()
        : null,
    storefront_url:
      typeof raw.storefront_url === "string" && raw.storefront_url.trim()
        ? raw.storefront_url.trim()
        : DEFAULT_CONFIG.storefront_url,
    schedule: { enabled: Boolean(s.enabled), times },
    categories,
  };
}

class ModulesService extends MedusaService({
  Module,
  TelegramQueueItem,
  TelegramLog,
  TelegramCredential,
  TelegramPostTemplate,
  TelegramPostLog,
  TelegramProductPost,
  TelegramPostMap,
}) {
  private configCache: { config: TelegramConfig; fetchedAt: number } | null =
    null;
  private statusCache: {
    status: TelegramStatusResult;
    fetchedAt: number;
  } | null = null;
  private dispatching = false;
  /** F13.5 P1.4 — دلیل ارسالِ مجدد (بعد از حذف در کانال / بات بیگانه) */
  private resentReason: string | null = null;

  /**
   * لیست همهٔ ماژول‌ها (به ترتیب ایجاد)
   */
  async getModules() {
    return this.listModules({}, { order: { created_at: "ASC" } })
  }

  /**
   * تغییر وضعیت فعال/غیرفعال یک ماژول بر اساس key
   */
  async toggleModule(key: string) {
    const [existing] = await this.listModules({ key }, { take: 1 })

    if (!existing) {
      throw new Error(`Module with key "${key}" not found`)
    }

    const [updated] = await this.updateModules({
      selector: { id: existing.id },
      data: { is_active: !existing.is_active },
    })

    return updated
  }

  /**
   * G63-TOROB-1 — ابزارهای عمومی ماژول‌ها (استفاده در api/torob و admin/torob).
   */
  async isModuleActive(key: string): Promise<boolean> {
    const [mod] = await this.listModules({ key }, { take: 1, select: ["id", "is_active"] })
    return Boolean(mod?.is_active)
  }

  async getModuleConfig(key: string): Promise<Record<string, unknown> | null> {
    const [mod] = await this.listModules({ key }, { take: 1 })
    return mod?.config && typeof mod.config === "object"
      ? (mod.config as Record<string, unknown>)
      : null
  }

  async mergeModuleConfig(
    key: string,
    patch: Record<string, unknown>
  ): Promise<Record<string, unknown> | null> {
    const [mod] = await this.listModules({ key }, { take: 1 })
    if (!mod) {
      throw new Error(`Module with key "${key}" not found`)
    }
    const next = { ...((mod.config as Record<string, unknown>) || {}), ...patch }
    await this.updateModules({ selector: { id: mod.id }, data: { config: next } })
    return next
  }

  // ── Telegram: وضعیت ماژول و تنظیمات (کش سبک درون‌فرآیند) ─────────

  async isTelegramActive(): Promise<boolean> {
    const [mod] = await this.listModules(
      { key: TELEGRAM_MODULE_KEY },
      { take: 1, select: ["id", "is_active"] }
    );
    return Boolean(mod?.is_active);
  }

  async getTelegramConfig(): Promise<TelegramConfig> {
    const now = Date.now();
    if (this.configCache && now - this.configCache.fetchedAt < CONFIG_CACHE_TTL_MS) {
      return this.configCache.config;
    }
    const [mod] = await this.listModules({ key: TELEGRAM_MODULE_KEY }, { take: 1 });
    const config = normalizeConfig((mod?.config as Record<string, unknown>) || {});
    this.configCache = { config, fetchedAt: now };
    return config;
  }

  async saveTelegramConfig(patch: Partial<TelegramConfig>): Promise<TelegramConfig> {
    const current = await this.getTelegramConfig();
    const next = normalizeConfig({
      ...current,
      ...patch,
      schedule: { ...current.schedule, ...(patch.schedule || {}) },
    });
    const [mod] = await this.listModules({ key: TELEGRAM_MODULE_KEY }, { take: 1 });
    if (!mod) {
      throw new Error(`Module with key "${TELEGRAM_MODULE_KEY}" not found`);
    }
    await this.updateModules({
      selector: { id: mod.id },
      data: { config: next as unknown as Record<string, unknown> },
    });
    this.configCache = { config: next, fetchedAt: Date.now() };
    return next;
  }

  async getPublicSettings() {
    const env = getTelegramEnv();
    return {
      config: await this.getTelegramConfig(),
      env: {
        hasToken: env.hasToken,
        hasApiBase: env.hasApiBase,
        hasRelaySecret: env.hasRelaySecret,
        apiBase: env.apiBase,
        usingRelay: env.usingRelay,
      },
    };
  }

  // ── Telegram: وضعیت اتصال (health check سبک با کش ۶۰ ثانیه) ─────────

  async getTelegramStatus(force = false): Promise<TelegramStatusResult> {
    const now = Date.now();
    if (!force && this.statusCache && now - this.statusCache.fetchedAt < STATUS_CACHE_TTL_MS) {
      return this.statusCache.status;
    }
    const env = getTelegramEnv();
    const creds = await this.resolveTelegramCredentials();

    const botToken = creds.botToken;
    const relaySecret = creds.relaySecret;
    const apiBase = creds.apiBase;

    const base = {
      checkedAt: new Date().toISOString(),
      apiBase: env.apiBase,
      usingRelay: Boolean(env.apiBase),
      hasToken: Boolean(botToken),
      hasApiBase: Boolean(env.apiBase),
      hasRelaySecret: Boolean(relaySecret),
      get apiBaseHost(): string | null {
        try {
          return apiBase ? new URL(apiBase).host : null;
        } catch {
          return null;
        }
      },
    };

    if (!botToken || !relaySecret || !apiBase) {
      const detail = !botToken
        ? "توکن ربات تنظیم نشده است"
        : !relaySecret
        ? "RELAY_SECRET تنظیم نشده است"
        : "رلهٔ تلگرام تنظیم نشده است (TELEGRAM_API_BASE)";
      const status: TelegramStatusResult = {
        state: "configured",
        connected: false,
        detail,
        lastError: detail,
        diagnostic: null,
        ...base,
      };
      this.statusCache = { status, fetchedAt: now };
      return status;
    }

    try {
      const user = await callTelegramApi<{ first_name?: string; username?: string }>(
        "getMe",
        {},
        { botToken, relaySecret, apiBase }
      );
      const status: TelegramStatusResult = {
        state: "connected",
        connected: true,
        detail: `اتصال برقرار است (${user.username ? "@" + user.username : user.first_name || "تأیید شده"})`,
        lastError: null,
        diagnostic: null,
        ...base,
      };
      this.statusCache = { status, fetchedAt: now };
      return status;
    } catch (err: any) {
      const status: TelegramStatusResult = {
        state: "disconnected",
        connected: false,
        detail: String(err?.message || "خطا در اتصال به تلگرام"),
        lastError: String(err?.message || ""),
        diagnostic: String(err?.diagnostic || err?.rawDescription || "").slice(0, 300) || null,
        ...base,
      };
      this.statusCache = { status, fetchedAt: now };
      return status;
    }
  }

  async testTelegramConnection() {
    const result = await this.getTelegramStatus(true);
    const isAuth =
      Boolean(result.lastError) &&
      (result.lastError!.includes("401") ||
        result.lastError!.includes("Unauthorized"));
    await this.logTelegram(
      result.connected ? "success" : "error",
      result.connected
        ? "test_connection"
        : isAuth
        ? "auth_error"
        : "test_connection_failed",
      result.connected
        ? "تست اتصال به تلگرام موفق بود"
        : "تست اتصال تلگرام ناموفق بود",
      { detail: result.detail, lastError: result.lastError }
    );
    return result;
  }

  // ── Telegram: اعتبارنامه‌ها (DB رمزنگاری‌شده با fallback به env) ─────────

  private credentialCache: {
    botToken: string;
    relaySecret: string;
    apiBase: string;
    channelId: string;
    sourceDb: boolean;
    envHasToken: boolean;
    fetchedAt: number;
  } | null = null;

  private async getCredentialRow() {
    const rows = await this.listTelegramCredentials({ slot: "default" }, { take: 1 });
    return rows?.[0] || null;
  }

  /** بازگشت اعتبارنامهٔ مؤثر: DB (رمزگشایی‌شده) → fallback به env */
  async resolveTelegramCredentials() {
    const now = Date.now();
    if (this.credentialCache && now - this.credentialCache.fetchedAt < CONFIG_CACHE_TTL_MS) return this.credentialCache;

    const env = getTelegramEnv();
    const row = await this.getCredentialRow();
    const key = getSecretsKey();

    let botToken = "";
    let relaySecret = "";
    let apiBase = "";
    let channelId = "";
    let sourceDb = false;

    if (row && key) {
      const keyFpMatch =
        row.telegram_secrets_key_fp === fingerprintSecret(key.toString("hex"));
      const decToken = keyFpMatch ? decryptSecret(row.bot_token_enc || "") : null;
      const decSecret = keyFpMatch ? decryptSecret(row.relay_secret_enc || "") : null;
      if (decToken) {
        botToken = decToken;
        sourceDb = true;
      }
      if (decSecret) {
        relaySecret = decSecret;
        sourceDb = true;
      }
      if (row.api_base) apiBase = row.api_base;
      if (row.channel_id) channelId = row.channel_id;
    }

    // fallback به env برای مقادیر خالی
    if (!botToken) botToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
    if (!relaySecret) relaySecret = (process.env.RELAY_SECRET || "").trim();
    if (!apiBase) apiBase = env.apiBase;
    if (!channelId) {
      const cfg = await this.getTelegramConfig();
      channelId = cfg.channel_id || "";
    }

    const result = {
      botToken,
      relaySecret,
      apiBase: apiBase.replace(/\/+$/, ""),
      channelId,
      sourceDb,
      envHasToken: env.hasToken,
    };
    this.credentialCache = { ...result, fetchedAt: now };
    return result;
  }

  /** برای callTelegramApi: فقط فیلدهای حساس موردنیاز */
  async credentialsArg(): Promise<{ botToken: string; relaySecret: string; apiBase: string }> {
    const cr = await this.resolveTelegramCredentials();
    return { botToken: cr.botToken, relaySecret: cr.relaySecret, apiBase: cr.apiBase };
  }

  /** ذخیره/به‌روزرسانی اعتبارنامه‌ها (رمزنگاری‌شده). undefined/خالی = بدون تغییر */
  async saveTelegramCredentials(input: {
    botToken?: string;
    relaySecret?: string;
    apiBase?: string;
    channelId?: string;
  }) {
    const row = await this.getCredentialRow();
    const key = getSecretsKey();
    const data: Record<string, unknown> = {};

    if (!key) throw new Error("TELEGRAM_SECRETS_KEY تنظیم نشده است");

    if (input.botToken) data.bot_token_enc = encryptSecret(input.botToken);
    if (input.relaySecret) data.relay_secret_enc = encryptSecret(input.relaySecret);
    if (input.apiBase !== undefined) data.api_base = input.apiBase ? input.apiBase.replace(/\/+$/, "") : null;
    if (input.channelId !== undefined) data.channel_id = input.channelId || null;

    if (row) {
      if (Object.keys(data).length > 0) data.telegram_secrets_key_fp = fingerprintSecret(key.toString("hex"));
      await this.updateTelegramCredentials({ selector: { id: row.id }, data });
    } else {
      data.slot = "default";
      data.telegram_secrets_key_fp = fingerprintSecret(key.toString("hex"));
      await this.createTelegramCredentials(data);
    }

    this.credentialCache = null;
    return this.getCredentialSettings(true);
  }

  /** خروجی امن (هرگز مقدار خام برنگردان) */
  async getCredentialSettings(force = false) {
    const resolved = await this.resolveTelegramCredentials();

    const maskedToken = (v: string) => {
      if (!v) return "";
      if (v.length <= 8) return v.slice(0, 2) + "…" + v.slice(-2);
      return v.slice(0, 4) + "…" + v.slice(-3);
    };

    return {
      source: resolved.sourceDb ? "db" : "env",
      hasBotToken: Boolean(resolved.botToken),
      botTokenMasked: maskedToken(resolved.botToken),
      hasRelaySecret: Boolean(resolved.relaySecret),
      relaySecretFingerprint: resolved.relaySecret ? fingerprintSecret(resolved.relaySecret) : "",
      apiBase: resolved.apiBase,
      apiBaseHost: resolved.apiBase
        ? (() => { try { return new URL(resolved.apiBase).host; } catch { return ""; } })()
        : "",
      channelId: resolved.channelId,
      envHasToken: resolved.envHasToken,
    };
  }

  async getCategoryToggles(): Promise<TelegramCategoryToggle[]> {
    const config = await this.getTelegramConfig();
    return config.categories.filter((c) => c.enabled);
  }

  async setCategoryToggle(categoryId: string, name: string, enabled: boolean) {
    const config = await this.getTelegramConfig();
    const categories: TelegramCategoryToggle[] = config.categories.filter(
      (c) => c.id !== categoryId
    );
    if (enabled) {
      categories.push({ id: categoryId, name: name || categoryId, enabled: true });
    }
    return (await this.saveTelegramConfig({ categories })).categories.filter(
      (c) => c.enabled
    );
  }

  // ── Telegram: صف ارسال ─────────

  async enqueueProductSnapshot(product: {
    product_id: string;
    title: string;
    thumbnail?: string | null;
    handle?: string | null;
  }) {
    const title = product.title || product.product_id;
    const existing = await this.listTelegramQueueItems(
      { product_id: product.product_id },
      { take: 1, select: ["id"] }
    );
    if (existing && existing.length > 0) {
      return { added: false, reason: "already_queued" };
    }
    await this.createTelegramQueueItems({
      product_id: product.product_id,
      title,
      thumbnail: product.thumbnail || null,
      handle: product.handle || null,
    });
    await this.logTelegram(
      "info",
      "queue_added",
      `محصول «${title}» به صف ارسال اضافه شد`,
      { product_id: product.product_id }
    );
    return { added: true };
  }

  async listQueue({
    limit = 20,
    offset = 0,
    status,
  }: {
    limit?: number;
    offset?: number;
    status?: string;
  }) {
    const filters: Record<string, unknown> = {};
    if (status && status !== "all") filters.status = status;
    const [items, count] = await this.listAndCountTelegramQueueItems(filters, {
      take: Math.min(Math.max(Number(limit) || 20, 1), 100),
      skip: Math.max(Number(offset) || 0, 0),
      order: { created_at: "DESC" },
    });
    return { items, count };
  }

  async removeQueueItem(id: string) {
    const [item] = await this.listTelegramQueueItems({ id }, { take: 1 });
    if (!item) return { removed: false };
    await this.deleteTelegramQueueItems(id);
    await this.logTelegram(
      "info",
      "queue_removed",
      `محصول «${item.title}» از صف حذف شد`,
      { product_id: item.product_id }
    );
    return { removed: true };
  }

  async deleteFromChannel(queueId: string) {
    const [item] = await this.listTelegramQueueItems({ id: queueId }, { take: 1 });
    if (!item) throw new Error("آیتم صف یافت نشد");
    if (!item.telegram_message_id || !item.chat_id) {
      throw new Error("این پست پیام ذخیره‌شده‌ای در کانال ندارد؛ حذف از کانال ممکن نیست");
    }
    await callTelegramApi(
      "deleteMessage",
      {
        chat_id: item.chat_id,
        message_id: Number(item.telegram_message_id),
      },
      await this.credentialsArg()
    );
    await this.updateTelegramQueueItems({
      selector: { id: item.id },
      data: {
        telegram_message_id: null,
        chat_id: null,
        last_error: "حذف از کانال توسط مدیر",
      },
    });
    await this.logTelegram(
      "success",
      "channel_deleted",
      `پست «${item.title}» از کانال حذف شد`,
      { product_id: item.product_id }
    );
    return { removed: true };
  }

  // ── Telegram: ارسال صف (Job / ارسال فوری) ─────────

  async dispatchDue(query: any, { limit = 5 }: { limit?: number } = {}) {
    if (this.dispatching) return { dispatched: 0, failed: 0 };
    const config = await this.getTelegramConfig();
    if (!config.channel_id) return { dispatched: 0, failed: 0 };

    const [pending] = await this.listAndCountTelegramQueueItems(
      { status: "pending" },
      {
        take: Math.min(Math.max(Number(limit) || 5, 1), 50),
        order: { created_at: "ASC" },
      }
    );
    if (pending.length === 0) return { dispatched: 0, failed: 0 };

    this.dispatching = true;
    let dispatched = 0;
    let failed = 0;
    try {
      for (const item of pending) {
        try {
          // Single Source of Truth — همان مسیر «ارسال تست»
          const result = await this.publishProduct(query, item.product_id, {
            force: false,
            chatId: item.chat_id || config.channel_id,
          });
          const msgId = result.replyMessageId || result.albumMessageIds?.[0] || null;
          await this.updateTelegramQueueItems({
            selector: { id: item.id },
            data: {
              status: result.status === "skipped" ? "sent" : "sent",
              send_attempts: item.send_attempts + 1,
              telegram_message_id: msgId ? String(msgId) : null,
              chat_id: String(config.channel_id),
              sent_at: new Date(),
              last_error: result.reason ? `reason=${result.reason}` : null,
            },
          });
          await this.logTelegram(
            "success",
            "send_success",
            `پست «${item.title}» از طریق publishProduct ارسال شد (plan=${result.plan})`,
            { product_id: item.product_id, plan: result.plan }
          );
          dispatched++;
        } catch (err: any) {
          const attempts = item.send_attempts + 1;
          const tooMany = attempts >= MAX_SEND_ATTEMPTS;
          const errorMsg = String(err?.message || "").slice(0, 400);
          await this.updateTelegramQueueItems({
            selector: { id: item.id },
            data: {
              send_attempts: attempts,
              status: tooMany ? "failed" : "pending",
              last_error: errorMsg || null,
            },
          });
          await this.logTelegram(
            "error",
            tooMany ? "send_failed" : "send_retry",
            `ارسال «${item.title}» ناموفق بود: ${errorMsg.slice(0, 200)}`,
            { product_id: item.product_id }
          );
          failed++;
        }
      }
    } finally {
      this.dispatching = false;
    }
    return { dispatched, failed };
  }

  private async sendToChannel(
    chatId: string,
    text: string,
    thumbnail: string | null,
    productLink: string | null
  ): Promise<{ message_id: number; chat: { id: number | string } }> {
    const cc = await this.credentialsArg();
    const replyMarkup = productLink
      ? {
          inline_keyboard: [
            [{ text: "مشاهده و خرید", url: productLink }],
          ],
        }
      : undefined;

    if (thumbnail) {
      try {
        return await callTelegramApi(
          "sendPhoto",
          {
            chat_id: chatId,
            photo: thumbnail,
            caption: text.slice(0, 1024),
            parse_mode: "HTML",
            ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
          },
          cc
        );
      } catch {
        // اگر ارسال عکس ناموفق بود، به پیام متنی fallback می‌کنیم
      }
    }
    return callTelegramApi(
      "sendMessage",
      {
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      },
      cc
    );
  }

  // ── Telegram: لاگ سبک + پاک‌سازی ─────────

  async listLogs({
    limit = 20,
    offset = 0,
    eventType,
  }: {
    limit?: number;
    offset?: number;
    eventType?: string;
  }) {
    const filters: Record<string, unknown> = {};
    if (eventType && eventType !== "all") filters.event_type = eventType;
    const [items, count] = await this.listAndCountTelegramLogs(filters, {
      take: Math.min(Math.max(Number(limit) || 20, 1), 100),
      skip: Math.max(Number(offset) || 0, 0),
      order: { created_at: "DESC" },
    });
    return { items, count };
  }

  async purgeLogs(days = 30): Promise<{ deleted: number }> {
    return this.deleteLogs({ mode: "older_than", days });
  }

  /**
   * F13.5 P3.1 — حذف واقعی لاگ‌ها (hard delete) با شمارش واقعی.
   * mode: 'older_than' | 'all' | 'by_type'
   */
  async deleteLogs(opts: { mode?: string; days?: number; event_type?: string } = {}): Promise<{ deleted: number; remaining: number; mode: string }> {
    const mode = opts.mode || "older_than";
    let filter: Record<string, unknown> = {};
    if (mode === "older_than") {
      const days = Math.min(Math.max(Number(opts.days) || 30, 1), 365);
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      filter = { created_at: { $lt: cutoff } } as any;
    } else if (mode === "by_type") {
      const et = (opts.event_type || "").trim();
      if (!et) return { deleted: 0, remaining: await this.countLogs(), mode };
      filter = { event_type: et };
    } else if (mode === "all") {
      filter = {};
    }
    const [targets] = await this.listAndCountTelegramLogs(filter as any, { take: 10000, select: ["id"] });
    let deleted = 0;
    if (targets.length > 0) {
      await this.deleteTelegramLogs(targets.map((o: any) => o.id));
      deleted = targets.length;
    }
    let remaining = await this.countLogs();
    if (mode === "all") {
      // ثبت audit لاگ دربارهٔ حذف کامل
      await this.createTelegramLogs({ event_type: "info", event_name: "logs_purged_all", message: `حذف کامل لاگ‌ها توسط ادمین (${deleted} لاگ)` } as any).catch(() => {});
      // remaining بعد از ثبت audit
      const after = await this.listAndCountTelegramLogs({} as any, { take: 1, select: ["id"] });
      remaining = after[1];
    }
    return { deleted, remaining, mode };
  }

  private async countLogs(): Promise<number> {
    try { const [, c] = await this.listAndCountTelegramLogs({} as any, { take: 1, select: ["id"] }); return c; } catch { return 0; }
  }

  private async logTelegram(
    eventType: string,
    eventName: string,
    message?: string,
    detail?: Record<string, unknown>
  ): Promise<void> {
    try {
      await this.createTelegramLogs({
        event_type: eventType,
        event_name: eventName,
        message: message || "",
        detail: (detail as any) || null,
      });
    } catch (err: any) {
      console.error("[telegram] log write failed:", err?.message);
    }
  }

  // ═══ F13.1 — قالب پست محصول (PHASE B/C/D) ═══════════════════════════════

  private templateCache: { v: any; t: number } | null = null;

  async getPostTemplate(force = false): Promise<any> {
    if (!force && this.templateCache && Date.now() - this.templateCache.t < 30000) return this.templateCache.v;
    const rows = await this.listTelegramPostTemplates({ id: "default" }, { take: 1 });
    const row = rows?.[0];
    const value = row
      ? { ...row, buttons: Array.isArray(row.buttons) ? row.buttons : [] }
      : {
          id: "default",
          caption_template: DEFAULT_CAPTION_TEMPLATE,
          cta_text: DEFAULT_CTA_TEXT,
          parse_mode: "HTML",
          send_mode: "auto",
          max_images: 5,
          truncate_desc_at: 300,
          hashtags_enabled: true,
          buttons: DEFAULT_BUTTONS as any,
        };
    this.templateCache = { v: value, t: Date.now() };
    return value;
  }

  async savePostTemplate(patch: any): Promise<any> {
    const current = (await this.listTelegramPostTemplates({ id: "default" }, { take: 1 }))?.[0];
    const data: Record<string, unknown> = {};
    const set = (k: string, v: unknown) => { if (v !== undefined) data[k] = v; };
    set("caption_template", patch.caption_template);
    set("cta_text", patch.cta_text);
    set("parse_mode", patch.parse_mode);
    set("send_mode", patch.send_mode);
    set("max_images", patch.max_images !== undefined ? Number(patch.max_images) : undefined);
    set("truncate_desc_at", patch.truncate_desc_at !== undefined ? Number(patch.truncate_desc_at) : undefined);
    set("hashtags_enabled", patch.hashtags_enabled);
    set("buttons", patch.buttons);

    if (current) {
      if (Object.keys(data).length) await this.updateTelegramPostTemplates({ selector: { id: "default" }, data });
    } else {
      await this.createTelegramPostTemplates({
        id: "default",
        caption_template: patch.caption_template ?? DEFAULT_CAPTION_TEMPLATE,
        cta_text: patch.cta_text ?? DEFAULT_CTA_TEXT,
        parse_mode: patch.parse_mode ?? "HTML",
        send_mode: patch.send_mode ?? "auto",
        max_images: Number(patch.max_images ?? 5),
        truncate_desc_at: Number(patch.truncate_desc_at ?? 300),
        hashtags_enabled: patch.hashtags_enabled ?? true,
        buttons: patch.buttons ?? (DEFAULT_BUTTONS as any),
      });
    }
    this.templateCache = null;
    return this.getPostTemplate();
  }

  async resetPostTemplate(): Promise<any> {
    const current = await this.listTelegramPostTemplates({ id: "default" }, { take: 1 });
    if (current?.[0]) {
      await this.updateTelegramPostTemplates({
        selector: { id: "default" },
        data: {
          caption_template: DEFAULT_CAPTION_TEMPLATE,
          cta_text: DEFAULT_CTA_TEXT,
          parse_mode: "HTML",
          send_mode: "auto",
          max_images: 5,
          truncate_desc_at: 300,
          hashtags_enabled: true,
          buttons: DEFAULT_BUTTONS as any,
        },
      });
    }
    this.templateCache = null;
    return this.getPostTemplate();
  }

  async templateValue(key: string, fallback: unknown): Promise<any> {
    const t = await this.getPostTemplate();
    const v = t?.[key];
    return v === undefined || v === null ? fallback : v;
  }

  // ── ساخت context محصول ──

  async buildProductPostContext(productModule: any, productId: string): Promise<{
    product: any;
    images: string[];
    context: Record<string, unknown>;
    warnings: string[];
  }> {
    const warnings: string[] = [];
    const product = await productModule.retrieveProduct(productId, {
      relations: ["categories"],
    } as any);
    if (!product) throw new Error("محصول یافت نشد");

    let images: string[] = [];
    try {
      const withImages = await productModule.retrieveProduct(productId, {
        relations: ["images"],
      } as any);
      images = (withImages?.images || []).map((i: any) => i.url || i.file || "").filter(Boolean);
    } catch {
      images = [];
    }
    if (images.length === 0 && product.thumbnail) images = [product.thumbnail];
    const variants = product.variants || [];
    const firstVariant = variants[0];
    const rawPrice = firstVariant?.prices?.[0]?.amount ?? 0;
    const price = Math.round(Number(rawPrice) / 10); // ریال → تومان
    const discount = firstVariant?.prices?.[0]?.original_amount
      ? Math.round(Number(firstVariant.prices[0].original_amount) / 10)
      : price;
    const has_discount = discount > price;

    const fullDesc = product.description || "";
    const truncate = Number(await this.templateValue("truncate_desc_at", 300)) || 300;
    const shortDesc = fullDesc.length > truncate ? fullDesc.slice(0, truncate) + "…" : fullDesc;

    const categories = product.categories || [];
    const categoryNames = categories.map((c: any) => c.name || "").filter(Boolean);
    const category = categoryNames.join("، ");
    const hashtagsEnabled = Boolean(await this.templateValue("hashtags_enabled", true));

    // normalize آدرس تصاویر (localhost → MEDIA_PUBLIC_BASE)
    const mediaBase = (process.env.MEDIA_PUBLIC_BASE || getStorefrontBaseUrl() || "").trim();
    images = images.map((u: string) => normalizeImageUrl(u, mediaBase));

    const stock = variants.some((v: any) => {
      const q = v.inventory_quantity ?? v.inventory?.[0]?.quantity ?? 0;
      return Number(q) > 0;
    });

    const optionsSet = new Set<string>();
    for (const v of variants) {
      for (const o of v.options || []) {
        const val = o.value || o.option?.value || "";
        if (val) optionsSet.add(String(val));
      }
    }
    const options = [...optionsSet].slice(0, 5).join("، ");

    const baseUrl = getStorefrontBaseUrl() || "";
    const prefix = getProductPathPrefix();
    const handle = product.handle || product.id;
    const product_url = `${baseUrl}${prefix}${encodeURIComponent(handle)}`;

    const context: Record<string, unknown> = {
      title: product.title || "",
      title_hashtag: toHashtag(product.title, hashtagsEnabled),
      sku: firstVariant?.sku || product.handle || product.id,
      brand: product.brand?.title || product.brand?.name || "",
      price,
      final_price: price,
      original_price: discount,
      discount_percent: has_discount && discount ? Math.round(((discount - price) / discount) * 100) : 0,
      has_discount: has_discount,
      currency: "تومان",
      short_description: shortDesc,
      full_description: fullDesc,
      category,
      category_hashtags: hashtagList(category, hashtagsEnabled),
      options,
      options_label: "رنگ‌بندی",
      variants_summary: `${variants.length} گزینه`,
      stock_status: stock ? "✅ موجود" : "❌ ناموجود",
      product_url,
      images,
    };
    return { product, images, context, warnings };
  }

  /**
   * رندر قالب برای یک محصول (بدون ارسال) — PHASE E preview
   */
  async previewProductPost(query: any, productId: string, templateOverride?: any) {
    const tpl = (templateOverride || (await this.getPostTemplate())) as any;
    const built = await buildProductCtx(query, productId);

    return this.renderPreviewTemplate(tpl, built);
  }

  /** پیش‌نمایش با آبجکت نمونهٔ داخلی (fake product) — وقتی هیچ محصولی در DB نیست (B.2.3) */
  async previewFakeProduct(templateOverride?: any) {
    const tpl = (templateOverride || (await this.getPostTemplate())) as any;
    const built = await this.fakeProductContext();
    return this.renderPreviewTemplate(tpl, built);
  }

  /** بازسازی context محصول از لایهٔ product-context */
  private renderPreviewTemplate(
    tpl: any,
    built: ProductPostContext
  ) {
    const { context, images } = built;

    const captionHtml = renderTemplate(tpl.caption_template as string, context);
    const textLimit =
      captionHtml.html.length > TELEGRAM_MESSAGE_MAX
        ? truncateHtmlSafe(captionHtml.html, TELEGRAM_MESSAGE_MAX)
        : captionHtml.html;
    if (captionHtml.html.length > TELEGRAM_MESSAGE_MAX) {
      captionHtml.warnings.push(`متن بیش از حد مجاز بود و روی مرز کلمه کوتاه شد (${TELEGRAM_MESSAGE_MAX})`);
    }

    const buttons: TemplateButton[] = (tpl.buttons || []).map((b: any) => ({
      key: String(b.key || ""),
      enabled: b.enabled !== false,
      row: Number(b.row || 1),
      order: Number(b.order || 0),
      label: String(b.label || ""),
      url: String(b.url || ""),
    }));

    const maxImages = Math.max(1, Math.min(Number(tpl.max_images || 5), TELEGRAM_MEDIA_GROUP_MAX));

    const classified = classifyMedia(images, { maxItems: maxImages, backendBase: process.env.MEDUSA_BACKEND_URL });
    const previewImages = classified.items.map((i) => i.url);

    const plan =
      previewImages.length >= 2 ? "album+reply"
      : previewImages.length === 1 ? "photo+reply"
      : "text-only";

    const { keyboard, warnings: kbWarnings } = this.runtimeKeyboard(buttons, context);

    const capText = htmlToText(textLimit);
    return {
      renderedCaption: textLimit,
      plainText: capText,
      captionLength: capText.length,
      captionLimit: TELEGRAM_MESSAGE_MAX,
      mediaCaptionMax: TELEGRAM_CAPTION_MAX,
      overLimit: capText.length > TELEGRAM_MESSAGE_MAX,
      images: previewImages,
      imageCount: previewImages.length,
      imagesBufferable: classified.internalCount,
      imagesRejected: classified.rejected,
      priceUnavailable: built.priceUnavailable,
      inlineKeyboard: keyboard,
      warnings: [...captionHtml.warnings, ...built.warnings, ...classified.warnings, ...kbWarnings],
      sendPlan: plan,
      sendMode: tpl.send_mode,
      ctaText: tpl.cta_text,
      shortDescription: String(context.short_description || ""),
    };
  }

  /** context نمونه برای preview بدون محصول */
  private async fakeProductContext(): Promise<ProductPostContext> {
    const context: Record<string, unknown> = {};
    for (const v of TEMPLATE_VARS) {
      if (v.key === "has_discount") context[v.key] = true;
      else context[v.key] = v.sample;
    }
    context.images = [];
    context.stock_status = "✅ موجود";
    context.out_of_stock = false;
    return {
      product: {},
      images: [],
      context,
      warnings: ["پیش‌نمایش با نمون محصول (بدون محصول واقعی)"],
      priceUnavailable: false,
      prices: null,
    };
  }
  private runtimeKeyboard(
    buttons: TemplateButton[],
    context: Record<string, unknown>
  ): { keyboard: { text: string; url: string }[][] | null; warnings: string[] } {
    const warnings: string[] = [];
    const rawKeyboard = buildKeyboard(buttons, context);
    if (!rawKeyboard) return { keyboard: null, warnings };

    const filtered: { text: string; url: string }[][] = [];
    for (const row of rawKeyboard) {
      const clean: { text: string; url: string }[] = [];
      for (const btn of row) {
        if (!btn.url || !btn.url.trim()) {
          warnings.push(`دکمه «${btn.text}» رد شد: آدرس خالی است`);
          continue;
        }
        const vu = validateButtonUrl(btn.url.trim(), context);
        if (!vu.ok) {
          warnings.push(`دکمه «${btn.text}» رد شد: ${vu.error}`);
          continue;
        }
        clean.push({ text: btn.text, url: btn.url.trim() });
      }
      if (clean.length > 0) filtered.push(clean);
    }
    if (filtered.length === 0) return { keyboard: null, warnings };
    return { keyboard: filtered, warnings };
  }

  // ── ارسال واقعی (PHASE D) ──

  /**
   * publishProduct(productModule, productId, opts?)
   * opts: { force?: boolean, chatId?: string, dedupHours?: number }
   * خروجی: { sent, status, messageId?, plan?, logId?, skippedReason? }
   */
async publishProduct(query: any, productId: string, opts: any = {}) {
  const tpl = await this.getPostTemplate();
  const creds = await this.resolveTelegramCredentials();
  const channelId = opts.chatId || creds.channelId;
  if (!channelId) throw new Error("شناسه کانال تنظیم نشده است");
  if (!creds.botToken || !creds.relaySecret || !creds.apiBase) throw new Error("اعتبارنامه‌های رله ناقص است");
  const cc = { botToken: creds.botToken, relaySecret: creds.relaySecret, apiBase: creds.apiBase };

  const built = await buildProductCtx(query, productId);
  if (built.priceUnavailable) {
    await this.createTelegramPostLogs({ product_id: productId, chat_id: channelId, status: "failed", error_code: "PRICE_UNAVAILABLE", error_message: "قیمت محاسبه نشد", images_count: built.images.length } as any);
    throw new Error("قیمت محصول محاسبه‌نشد");
  }

  const prev = this.renderPreviewTemplate(tpl, built);
  // ══ P2.3 کپی ‌با محدودیت تلگرام — اول short_description کوتاه شود ══
  const prev2 = this.enforceCaptionLimit(prev, built, tpl, TELEGRAM_CAPTION_MAX);
  const keyboard = prev2.inlineKeyboard;
  const replyMarkup = keyboard && keyboard.length > 0 ? { inline_keyboard: keyboard } : undefined;
  const plainText = prev2.plainText;
  const maxImages = Math.max(1, Math.min(Number(tpl.max_images || 5), TELEGRAM_MEDIA_GROUP_MAX));

  const classified = classifyMedia(built.images, { maxItems: maxImages, backendBase: process.env.MEDUSA_BACKEND_URL });
  const mediaItems = classified.items;
  const prepared: { data: Buffer; filename: string; url: string }[] = [];
  for (const it of mediaItems) {
    try { const buf = await fetchImageBuffer(it.url); prepared.push({ data: buf, filename: `img${prepared.length}.jpg`, url: it.url }); } catch { /* skip */ }
  }
  const mediaCount = prepared.length;
  let plan: string = mediaCount >= 2 ? "album+reply" : mediaCount === 1 ? "photo+reply" : "text-only";

  const ctaTemplate = (tpl.cta_text || "🛍 برای خرید کلیک کنید 👇").trim();
  const ctaText = renderTemplate(ctaTemplate, built.context).html.trim() || ctaTemplate;

  const sha = (s: string) => createHash("sha256").update(s || "").digest("hex");
  const captionHash = sha(plainText);
  const mediaHash = sha(mediaItems.map((i) => i.url).sort().join("|"));
  const keyboardHash = sha(JSON.stringify(keyboard || []));
  const currentBotId = String((creds.botToken || process.env.TELEGRAM_BOT_TOKEN || "").split(":")[0] || "").trim();
  const force = Boolean(opts.force);

  let mapping: any = null;
  if (!force) {
    const found = await this.listTelegramPostMaps({ product_id: productId, chat_id: channelId }, { take: 1 });
    mapping = found?.[0] || null;
  }

  // ══ P1.4 ویرایش وقتی پست قبلی هست — با CHANNEL TRUTH CHECK ══
  if (mapping && !force) {
    const probePayload = { keyboard: keyboard || [], caption: plainText, parseMode: tpl.parse_mode || "HTML" };
    const vres = await this.verifyChannelAndPersist(mapping, channelId, currentBotId, cc, probePayload);
    // سل:
    //   present      => همان منطق F13.4
    //   deleted      => انتقال message_id حال به previous + ارسال تازه
    //   foreign_bot  => همان مسیر deleted (اربسال تازه با بات فعلی)
    //   no_access    => STOP (خطای فارسی)
    //   unknown      => STOP (جلوگیری از پست تکراری)
    if (vres.state === "no_access") {
      await this.createTelegramPostLogs({ product_id: productId, chat_id: channelId, status: "failed", error_code: "CHANNEL_NO_ACCESS", error_message: "ربات به کانال دسترسی ندارد یا ادمین نیست", plan } as any);
      throw new Error("ربات به کانال دسترسی ندارد یا ادمین نیست");
    }
    if (vres.state === "unknown") {
      await this.createTelegramPostLogs({ product_id: productId, chat_id: channelId, status: "failed", error_code: "CHANNEL_UNKNOWN", error_message: "وضعیت پست در کانال نامشخص است، دوباره تلاش کنید", plan } as any);
      throw new Error("وضعیت پست در کانال نامشخص است، دوباره تلاش کنید");
    }

    if (vres.state === "deleted" || vres.state === "foreign_bot") {
      // نگاشت را نابود نکن — message_idهای فعلی به previous منتقل + null و revision++
      const prevIds = {
        album: Array.isArray(mapping.album_message_ids) ? mapping.album_message_ids.map(Number) : null,
        reply: mapping.reply_message_id != null ? Number(mapping.reply_message_id) : null,
        buttons: mapping.buttons_message_id != null ? Number(mapping.buttons_message_id) : null,
        message: mapping.message_id || null,
      };
      await this.updateTelegramPostMaps({
        selector: { id: mapping.id },
        data: {
          channel_state: vres.state,
          verified_at: new Date(),
          previous_message_ids: prevIds as any,
          album_message_ids: null,
          reply_message_id: null,
          buttons_message_id: null,
          message_id: null,
          caption_hash: null,
          media_hash: null,
          keyboard_hash: null,
          revision: (Number(mapping.revision) || 1) + 1,
        },
      } as any);
      mapping = { ...mapping, album_message_ids: null, reply_message_id: null, buttons_message_id: null, message_id: null, revision: (Number(mapping.revision) || 1) + 1 };
      this.resentReason = vres.state === "deleted" ? "resent_after_channel_delete" : "resent_foreign_bot";
      // fall-through به ارسال کامل تازه
    } else {
      // present — منطق قبلی F13.4
      if (mapping.bot_id && currentBotId && mapping.bot_id !== currentBotId) {
        await this.deleteMapping(mapping);
        mapping = null;
      } else {
        const sameAll = mapping.caption_hash === captionHash && mapping.media_hash === mediaHash && mapping.keyboard_hash === keyboardHash;
        if (sameAll) return { status: "skipped", reason: "unchanged", plan };
        const capChanged = mapping.caption_hash !== captionHash;
        const kbChanged = mapping.keyboard_hash !== keyboardHash;
        const mediaChanged = mapping.media_hash !== mediaHash;
        if (capChanged && !kbChanged && !mediaChanged && mediaCount >= 1 && mapping.album_message_ids?.[0]) {
          const heal = await this.resolveSelf(() => callTelegramApi("editMessageCaption", { chat_id: channelId, message_id: Number(mapping.album_message_ids[0]), caption: plainText.slice(0, TELEGRAM_CAPTION_MAX), parse_mode: tpl.parse_mode }, cc), "caption");
          if (heal.healed && !heal.deleteRequired) { await this.updateTelegramPostMaps({ selector: { id: mapping.id }, data: { caption_hash: captionHash, last_edited_at: new Date() } } as any); return { status: "updated", action: "caption", messageId: Number(mapping.album_message_ids[0]), plan }; }
          if (heal.deleteRequired) { await this.deleteMapping(mapping); mapping = null; }
        } else if (kbChanged && !capChanged && !mediaChanged && mapping.reply_message_id) {
          const heal = await this.resolveSelf(() => callTelegramApi("editMessageReplyMarkup", { message_id: Number(mapping.reply_message_id), reply_markup: replyMarkup ?? { inline_keyboard: [] } }, cc), "keyboard");
          if (heal.healed && !heal.deleteRequired) { await this.updateTelegramPostMaps({ selector: { id: mapping.id }, data: { keyboard_hash: keyboardHash, last_edited_at: new Date() } } as any); return { status: "updated", action: "keyboard", messageId: Number(mapping.reply_message_id), plan }; }
          if (heal.deleteRequired) { await this.deleteMapping(mapping); mapping = null; }
        } else if (mediaChanged && Array.isArray(mapping.album_message_ids) && mapping.album_message_ids.length === mediaCount) {
          const edited = await this.editAlbumMedia(query, productId, channelId, mapping, prepared, mediaCount, plan, tpl, cc);
          if (edited) return edited;
        } else if (mediaChanged) {
          await this.deleteMapping(mapping);
          mapping = null;
        }
      }
    }
  }

  if (built.images.length > 0 && mediaCount === 0) {
    await this.createTelegramPostLogs({ product_id: productId, chat_id: channelId, status: "failed", error_code: "NO_SENDABLE_MEDIA", error_message: "تصاویر قابل ارسال نبود", images_count: built.images.length } as any);
    throw new Error("تصاویر محصول قابل ارسال نبود");
  }

  let albumIds: number[] = [];
  let replyMessageId: number | null = null;
  let firstMediaId: number | null = null;
  let status = "sent";

  try {
    if (mediaCount >= 2) {
      plan = "album+reply";
      const mediaArr: any[] = prepared.map((b, i) => ({ type: "photo" as const, media: `attach://file${i}` }));
      mediaArr[0] = { ...mediaArr[0], caption: plainText.slice(0, TELEGRAM_CAPTION_MAX), parse_mode: tpl.parse_mode };
      const form = new FormData();
      form.append("chat_id", channelId);
      form.append("media", JSON.stringify(mediaArr));
      prepared.forEach((b, i) => form.append(`file${i}`, new Blob([new Uint8Array(b.data)]), b.filename));
      const album = await callTelegramApi<any>("sendMediaGroup", form, cc);
      albumIds = Array.isArray(album) ? album.map((m: any) => m.message_id) : [];
      firstMediaId = albumIds[0] || null;
    } else if (mediaCount === 1) {
      plan = "photo+reply";
      const form = new FormData();
      form.append("chat_id", channelId);
      form.append("photo", new Blob([new Uint8Array(prepared[0].data)]), prepared[0].filename);
      form.append("caption", plainText.slice(0, TELEGRAM_CAPTION_MAX));
      form.append("parse_mode", tpl.parse_mode);
      const m = await callTelegramApi<any>("sendPhoto", form, cc);
      firstMediaId = m?.message_id ?? null;
    } else {
      plan = "text-only";
    }

    if (mediaCount >= 1 && firstMediaId) {
      const m = await callTelegramApi<any>("sendMessage", { chat_id: channelId, text: ctaText, parse_mode: tpl.parse_mode, reply_to_message_id: firstMediaId, allow_sending_without_reply: true, link_preview_options: { is_disabled: true }, ...(replyMarkup ? { reply_markup: replyMarkup } : {}) }, cc);
      replyMessageId = m?.message_id ?? null;
    } else {
      const fullMsg = plainText + (ctaText ? `\n\n${ctaText}` : "");
      const m = await callTelegramApi<any>("sendMessage", { chat_id: channelId, text: fullMsg, parse_mode: tpl.parse_mode, link_preview_options: { is_disabled: true }, ...(replyMarkup ? { reply_markup: replyMarkup } : {}) }, cc);
      replyMessageId = m?.message_id ?? null;
      firstMediaId = m?.message_id ?? null;
    }

    const mapData: any = { bot_id: currentBotId, album_message_ids: albumIds as any, reply_message_id: replyMessageId, buttons_message_id: replyMessageId, message_id: replyMessageId ? String(replyMessageId) : String(firstMediaId || ""), caption_hash: captionHash, media_hash: mediaHash, keyboard_hash: keyboardHash, images_count: mediaCount, plan, last_status: status, last_published_at: new Date(), last_edited_at: new Date(), channel_state: "present", verified_at: new Date(), verify_error: null };
    if (mapping?.id) { await this.updateTelegramPostMaps({ selector: { id: mapping.id }, data: mapData } as any); }
    else { await this.createTelegramPostMaps({ product_id: productId, chat_id: channelId, previous_message_ids: null, ...mapData, revision: 1 } as any); }
    const reason = this.resentReason;
    this.resentReason = null;
    await this.createTelegramPostLogs({ product_id: productId, chat_id: channelId, message_id: replyMessageId ? String(replyMessageId) : String(firstMediaId || ""), album_message_ids: albumIds, reply_to_message_id: firstMediaId ? String(firstMediaId) : null, status, plan, caption_length: prev.captionLength, images_count: mediaCount, images_total: built.images.length, warnings: prev.warnings || [], detail: reason ? { reason } : null } as any);
    return { status, plan, albumMessageIds: albumIds, replyMessageId, messageId: replyMessageId || firstMediaId, ...(reason ? { reason } : {}) };
  } catch (err: any) {
    this.resentReason = null;
    await this.createTelegramPostLogs({ product_id: productId, chat_id: channelId, status: "failed", message_id: replyMessageId ? String(replyMessageId) : String(firstMediaId || ""), error_code: err?.code || "UNKNOWN", error_message: this.mapPostError(err, tpl), plan, caption_length: prev.captionLength, images_count: mediaCount } as any);
    throw err;
  }
}

/**
   * F13.5 P1.4/P1.6 — اجرای پروب کانال و ذخیرهٔ وضعیت روی نگاشت.
   * هرگز mapping را پاک نمی‌کند؛ فقط ستون‌های channel_state/verified_at را بنویس.
   */
  private async verifyChannelAndPersist(
    mapping: any,
    channelId: string,
    currentBotId: string,
    cc: any,
    probe: { keyboard?: any[]; caption?: string; parseMode: string }
  ): Promise<ChannelVerifyResult> {
    const v = await verifyChannelPost(mapping, {
      chatId: channelId,
      botId: currentBotId,
      cc,
      probe: { keyboard: probe.keyboard, caption: probe.caption, parseMode: probe.parseMode },
    });
    try {
      await this.updateTelegramPostMaps({
        selector: { id: mapping.id },
        data: { channel_state: v.state, verified_at: new Date(), verify_error: v.verifyError || null },
      } as any);
    } catch { /* غیرحیاتی */ }
    return v;
  }

  /**
   * F13.5 P2.3 — سقف کپشن تلگرام (1024). اگر متن نهایی از سقف گذشت، اول
   * short_description کوتاه شود (پله‌ای) سپس متن کلی به سقف (برش روی مرز کلمه).
   */
  private enforceCaptionLimit(prev: any, built: ProductPostContext, tpl: any, limit: number): any {
    if (!prev || prev.plainText.length <= limit) return prev;
    // کوتاه کردن کوتاه‌صفتا پله‌ای: ۷۰٪ ، ۴۵٪ ، 20٪
    let sd = String(built.context?.short_description || "");
    const steps = [0.7, 0.45, 0.2, 0];
    for (const frac of steps) {
      if (prev.plainText.length <= limit) break;
      const capped = sd.slice(0, Math.floor(sd.length * frac)).replace(/\s+$/, "") + (sd ? "…" : "");
      const ctxCopy = { ...built.context, short_description: capped };
      const rebuilt = this.renderPreviewTemplate(tpl, { ...built, context: ctxCopy } as ProductPostContext);
      prev = rebuilt;
      if (prev.plainText.length <= limit) break;
      sd = String(built.context?.short_description || "");
    }
    if (prev.plainText.length > limit) {
      // برش نهایی روی مرز کلمه (سقف caption) — خط ساده
      const pt = String(prev.plainText);
      let cut = limit;
      while (cut > Math.floor(limit * 0.8) && !/\s/.test(pt[cut])) cut--;
      if (cut <= Math.floor(limit * 0.8)) cut = limit;
      prev = { ...prev, plainText: pt.slice(0, cut).replace(/\s+$/, "") + "…" };
    }
    return prev;
  }

/** C.3 */
private async resolveSelf(run: () => Promise<unknown>, _kind: string): Promise<{ healed: boolean; deleteRequired: boolean }> {
  try { await run(); return { healed: true, deleteRequired: false }; }
  catch (err: any) {
    const msg = String((err && (err.description || err.rawDescription || err.message)) || "");
    if (/message is not modified/i.test(msg)) return { healed: true, deleteRequired: false };
    if (this.healable(msg)) return { healed: false, deleteRequired: true };
    throw err;
  }
}

private healable(msg: string): boolean {
  const low = String(msg || "").toLowerCase();
  return low.includes("message to edit not found") || low.includes("message_id_invalid") || low.includes("message can't be edited") || low.includes("chat not found");
}

private async deleteMapping(mapping: any): Promise<void> {
  try { await this.updateTelegramPostMaps({ selector: { id: mapping.id }, data: { deleted_at: new Date() } } as any); } catch { /* ignore */ }
}
  /** ویرایش رسانه هر آیتم آلبوم (تعداد یکسان) — P4.3 */
  private async editAlbumMedia(
    _query: any,
    productId: string,
    channelId: string,
    mapping: any,
    prepared: { data: Buffer; filename: string; url: string }[],
    mediaCount: number,
    plan: string,
    tpl: any,
    cc: any
  ): Promise<any | null> {
    const ids = mapping.album_message_ids;
    if (!Array.isArray(ids) || ids.length !== mediaCount) return null;
    try {
      for (let i = 0; i < mediaCount; i++) {
        const form = new FormData();
        form.append("chat_id", channelId);
        form.append("message_id", String(ids[i]));
        form.append("media", new Blob([new Uint8Array(prepared[i].data)]), prepared[i].filename);
        form.append("type", "photo");
        await callTelegramApi("editMessageMedia", form, cc);
      }
      await this.updateTelegramPostMaps({
        selector: { id: mapping.id },
        data: { media_hash: createHash("sha256").update(this.mockHashInput(prepared)).digest("hex"), last_edited_at: new Date() },
      } as any);
      await this.createTelegramPostLogs({
        product_id: productId, chat_id: channelId, status: "sent",
        message_id: String(ids[0]), plan, error_code: "EDITED_MEDIA",
        images_count: mediaCount,
      } as any);
      return { status: "edited", action: "media", messageId: ids[0], plan };
    } catch {
      return null; // به مسیر delete+repost میرود
    }
  }

  private mockHashInput(prepared: { data: Buffer; filename: string; url: string }[]): string {
    return prepared.map((p) => p.url).sort().join("|");
  }

  /** D.1 — لیست صف با وضعیت از mapping (pagination سمت سرور) */
  async listQueueV2(query: any, opts: {
    page: number; limit: number; status: string; search: string;
    category: string; sort: string; dir: "ASC" | "DESC";
  }) {
    const { page, limit, status, search, category } = opts;
    const skip = (page - 1) * limit;

    const maps = await this.listTelegramPostMaps({}, { take: 10000, select: ["product_id", "chat_id", "last_status", "images_count", "reply_message_id", "buttons_message_id", "album_message_ids", "channel_state", "verified_at", "verify_error", "revision", "previous_message_ids"] });
    const mapByProduct = new Map<string, any>();
    for (const m of maps) mapByProduct.set(m.product_id, m);

    const prodsAll = await query.graph({
      entity: "product",
      fields: ["id", "title", "handle", "thumbnail", "status", "categories.name", "variants.sku", "variants.prices.amount"],
      pagination: { take: 10000 },
    });
    let all = (prodsAll.data || []).slice();

    if (search) { const sl = search.toLowerCase(); all = all.filter((p: any) => (p.title || "").toLowerCase().includes(sl) || (p.handle || "").toLowerCase().includes(sl) || ((p.variants?.[0]?.sku) || "").toLowerCase().includes(sl)); }
    if (category) { const cl = category.toLowerCase(); all = all.filter((p: any) => (p.categories || []).some((c: any) => (c.name || "").toLowerCase().includes(cl))); }
    if (status !== "all" && (status === "posted" || status === "not_posted")) {
      all = all.filter((p: any) => (status === "posted") === mapByProduct.has(p.id));
    }

    all.sort((a: any, b: any) => String((mapByProduct.get(b.id)?.last_published_at || b.created_at || "")).localeCompare(String((mapByProduct.get(a.id)?.last_published_at || a.created_at || ""))));
    const total = all.length;
    const pageItems = all.slice(skip, skip + limit);

    const items = pageItems.map((p: any) => {
      const mp = mapByProduct.get(p.id);
      const price = p.variants?.[0]?.prices?.[0]?.amount;
      return {
        id: p.id,
        title: p.title,
        thumbnail: p.thumbnail || null,
        sku: p.variants?.[0]?.sku || p.handle || p.id,
        categoryName: (p.categories || []).map((c: any) => c.name).filter(Boolean).join("، ") || "",
        price: price != null ? Math.round(Number(price) / 10) : null,
        status: mp ? "posted" : "not_posted",
        channelState: mp?.channel_state || "unknown",
        verifiedAt: mp?.verified_at || null,
        revision: mp?.revision || 1,
        lastPostedAt: mp?.last_published_at || mp?.updated_at || null,
        messageLink: mp?.reply_message_id ? `https://t.me/c/2296920201/${mp.reply_message_id}` : null,
        errorText: null,
      };
    });

    return {
      items, total, page, limit,
      pageCount: Math.max(1, Math.ceil(total / limit)),
      counts: { posted: maps.length, notPosted: Math.max(0, total - maps.length), failed: 0 },
    };
  }
  /** F13.5 P1.6 — بازبینی وضعیت کانال برای ردیف‌های صفحهٔ جاری (rate-limited). */
  async verifyQueuePosts(query: any, productIds: string[]): Promise<{ results: { product_id: string; channel_state: string; verified_at: string | null; verify_error: string | null }[] }> {
    const config = await this.getTelegramConfig();
    const channelId = config.channel_id;
    if (!channelId) return { results: [] };
    const creds = await this.resolveTelegramCredentials();
    const cc = { botToken: creds.botToken!, relaySecret: creds.relaySecret!, apiBase: creds.apiBase! };
    const currentBotId = String((creds.botToken || process.env.TELEGRAM_BOT_TOKEN || "").split(":")[0] || "").trim();
    const ids = Array.isArray(productIds) ? productIds.map((x) => String(x).trim()).filter(Boolean).slice(0, 25) : [];
    const results: { product_id: string; channel_state: string; verified_at: string | null; verify_error: string | null }[] = [];
    const tpl = await this.getPostTemplate();
    for (const pid of ids) {
      const [m] = await this.listTelegramPostMaps({ product_id: pid, chat_id: channelId }, { take: 1 });
      if (!m) { results.push({ product_id: pid, channel_state: "not_posted", verified_at: null, verify_error: null }); continue; }
      // TTL=۵ دقیقه: اگر تازه‌تر است رد شود (rate-limit)
      const stale = !m.verified_at || new Date(m.verified_at).getTime() < Date.now() - 5 * 60 * 1000;
      if (!stale) { results.push({ product_id: pid, channel_state: m.channel_state || "unknown", verified_at: m.verified_at ? new Date(m.verified_at as any).toISOString() : null, verify_error: null }); continue; }
      // بازسازی همان کیبورد/کپشن از قالب (پروب باید «همان» بفرست، نه خالی)
      let probePayload = { keyboard: [] as any[], caption: "", parseMode: tpl.parse_mode || "HTML" };
      try {
        const built2 = await buildProductCtx(query, pid);
        const prevR = this.renderPreviewTemplate(tpl, built2);
        probePayload = {
          keyboard: prevR.inlineKeyboard || [],
          caption: prevR.plainText || "",
          parseMode: tpl.parse_mode || "HTML",
        };
      } catch { /* اگر رندر ناموفق بود، پروب با کیبورد/کش نقص همچنان سعی می‌کند */ }
      try {
        const v = await this.verifyChannelAndPersist(m, channelId, currentBotId, cc, probePayload);
        results.push({ product_id: pid, channel_state: v.state, verified_at: v.verifiedAt, verify_error: v.verifyError });
      } catch (err: any) {
        results.push({ product_id: pid, channel_state: "unknown", verified_at: new Date().toISOString(), verify_error: String(err?.message || "").slice(0, 120) });
      }
      // فاصلهٔ ≥۱۲۰ms بین پروب‌ها (sequential)
      if (ids.length > 1) await new Promise((r) => setTimeout(r, 120));
    }
    return { results };
  }

  private mapPostError(err: any, tpl: any): string {
    const raw = String(err?.rawDescription || err?.message || "");
    const low = raw.toLowerCase();
    if (low.includes("chat not found")) return "شناسه کانال نامعتبر است";
    if (low.includes("not enough rights") || low.includes("forbidden")) return "ربات ادمین کانال با دسترسی Post Messages نیست";
    if (low.includes("button url")) return `آدرس دکمهٔ «${tpl?.cta_text || ""}» نامعتبر است`;
    if (low.includes("caption")) return "کپشن بیش از حد مجاز است";
    if (low.includes("RELAY_UNAUTHORIZED") || err?.code === "TG_RELAY_AUTH") return "احراز هویت رله ناموفق";
    return raw || String(err?.message || "خطای ناشناخته");
  }

  /** تاریخچهٔ ارسال برای پنل (PHASE E) */
  async listPostLogs(opts: { limit?: number; offset?: number } = {}) {
    const limit = Math.min(Math.max(Number(opts.limit ?? 50), 1), 200);
    const offset = Math.max(Number(opts.offset ?? 0), 0);
    const [items, count] = await this.listAndCountTelegramPostLogs({}, {
      take: limit, skip: offset, order: { created_at: "DESC" },
    });
    return { items, count };
  }

}
export default ModulesService