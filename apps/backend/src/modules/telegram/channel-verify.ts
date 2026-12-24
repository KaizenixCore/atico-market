/**
 * F13.5 PHASE 1 — CHANNEL TRUTH CHECK
 *
 * تلگرام متد getMessage ندارد؛ بنابراین برای دانستن اینکه پست در کانال واقعاً هست
 * (یا دستی حذف شده) یک probe بی‌ضرر صدا می‌زنیم:
 *   - اگر buttons_message_id هست → editMessageReplyMarkup روی آن (با همان کیبورد)
 *   - در غیر این صورت → editMessageCaption روی album_message_ids[0] (با همان کپشن)
 * تلگرام در صورت «هست و بدون تغییر» با "message is not modified" پاسخ می‌دهد که
 * بی‌خطر است. پاک کردن نگاشت فقط در حالت 'deleted' و به تصمیمِ caller (publish)
 * انجام می‌شود؛ 'unknown' و 'no_access' هرگز mapping را نابود نمی‌کنند.
 */
import { callTelegramApi } from "../../lib/telegram";

export type ChannelState = "present" | "deleted" | "foreign_bot" | "no_access" | "unknown";

export interface ChannelProbePayload {
  /** کیبورد فعلی (بازسازی از قالب) — همان برای پروب استفاده می‌شود */
  keyboard?: { text: string; url: string }[][];
  /** کپشن فعلی به صورت HTML */
  caption?: string;
  parseMode: string;
}

export interface ChannelVerifyOpts {
  chatId: string;
  /** botId فعلی (از توکن) — برای تشخیص foreign_bot */
  botId: string;
  cc: { botToken: string; relaySecret: string; apiBase: string };
  probe: ChannelProbePayload;
}

export interface ChannelVerifyResult {
  state: ChannelState;
  verifiedAt: string;
  verifyError: string | null;
  /** پیام‌های یتیم (دکمه) که پاک شد */
  orphanCleanup?: boolean;
}

const LOW = (v: unknown) => String(v === null || v === undefined ? "" : v).toLowerCase();

/** حدس وضعیت بر اساس description تلگرام (case-insensitive) — c */
function interpretReply(raw: string, status?: number): ChannelState {
  const m = LOW(raw);
  if (m.includes("message is not modified")) return "present";
  if (m.includes("message to edit not found") || m.includes("message_id_invalid") || m.includes("message can't be found")) return "deleted";
  if (m.includes("message can't be edited")) return "present"; // هست ولی ادیت‌ناپذیر
  if (m.includes("chat not found") || m.includes("bot was kicked") || m.includes("not enough rights") || status === 403) return "no_access";
  return "unknown";
}

/**
 * پروب edit — با تلاش ۴۲۹ (حداکثر ۲ بار). متد پروب (editMessageReplyMarkup یا
 * editMessageCaption) caller انتخاب می‌کند؛ این تابع فقط اجرا + تفسیر.
 */
async function probeEdit(
  chatId: string,
  cc: any,
  telegramMethod: string,
  payload: Record<string, unknown>
): Promise<{ state: ChannelState; raw: string; status?: number }> {
  let attempts = 0;
  while (attempts < 2) {
    try {
      await callTelegramApi(telegramMethod, { chat_id: chatId, ...payload }, cc);
      return { state: "present", raw: "" };
    } catch (err: any) {
      const raw = String(err?.rawDescription || err?.description || err?.message || "");
      const low = LOW(raw);
      attempts++;
      if (low.includes("retry after") || low.includes("too many requests") || String(err?.status) === "429") {
        const ms = Number(/(\d+)/.exec(raw)?.[1] || 1) * 1000 || 1000;
        await new Promise((r) => setTimeout(r, Math.min(ms, 3000)));
        continue;
      }
      return { state: interpretReply(raw, err?.status), raw, status: err?.status };
    }
  }
  return { state: "unknown", raw: "429 retries exhausted" };
}

/**
 * پروب اصلی — وضعیت واقعی پست در کانال را برمی‌گرداند.
 * این تابع هرگز mapping را پاک نمی‌کند؛ تصمیم در caller است.
 */
export async function verifyChannelPost(map: any, opts: ChannelVerifyOpts): Promise<ChannelVerifyResult> {
  const { chatId, botId, cc, probe } = opts;
  const verifiedAt = new Date().toISOString();
  const albumIds = Array.isArray(map.album_message_ids) ? map.album_message_ids.map((v: any) => Number(v)).filter(Boolean) : [];
  const buttonsId = map.buttons_message_id != null ? Number(map.buttons_message_id) : null;
  const replyId = map.reply_message_id != null ? Number(map.reply_message_id) : null;

  // (a) bot بیگانه — هرگز قابل ادیت نیست؛ سبب مشکل قدیمی 1982-1986
  if (map.bot_id && botId && LOW(map.bot_id) !== LOW(botId)) {
    return { state: "foreign_bot", verifiedAt, verifyError: "foreign bot" };
  }

  const markup = probe.keyboard && probe.keyboard.length > 0 ? { inline_keyboard: probe.keyboard } : undefined;
  const caption = probe.caption || "";
  const parseMode = probe.parseMode || "HTML";
  const targetId = buttonsId ?? replyId ?? albumIds[0] ?? null;
  if (!targetId) {
    return { state: "unknown", verifiedAt, verifyError: "no anchor message" };
  }

  let primary: ChannelState = "unknown";

  // (b) انتخاب پروب بر اساس buttons_message_id (primary). اگر حاضر بود و album هم
  // موجود بود، anchor آلبوم را هم به‌عنوان check ثانویه بزن تا حذف جزئی (P1.3)
  // تشخیص داده شود (حذف آلبوم در کانال + باقی‌ماندن پیام دکمه‌ها).
  let orphanCleanup = false;
  if (buttonsId) {
    const r = await probeEdit(chatId, cc, "editMessageReplyMarkup", {
      message_id: buttonsId,
      ...(markup ? { reply_markup: markup } : {}),
    });
    primary = r.state;

    // P1.3: اگر buttons هست ولی حذف شد → کل پست deleted
    if (primary === "deleted") {
      // کل پست رفته
    } else if (primary === "present" && albumIds[0]) {
      // بررسی ثانویه‌ٔ آلبوم برای حذف جزئی
      const r2 = await probeEdit(chatId, cc, "editMessageCaption", {
        message_id: albumIds[0],
        caption: caption.slice(0, 1024),
        parse_mode: parseMode,
      });
      if (r2.state === "deleted") {
        // آلبوم حذف شد ولی buttons هنوز هست → پاک best-effort دکمه‌ها، state=deleted
        await safeDeleteButtons(chatId, buttonsId, cc);
        orphanCleanup = true;
        primary = "deleted";
      } else if (r2.state === "present") {
        primary = "present";
      } else if (r2.state === "no_access") {
        primary = "no_access";
      } else if (r2.state === "foreign_bot") {
        primary = "foreign_bot";
      }
      // unknown وگرنه primary را preserve می‌کند
    }
  } else if (albumIds[0]) {
    const r = await probeEdit(chatId, cc, "editMessageCaption", {
      message_id: albumIds[0],
      caption: caption.slice(0, 1024),
      parse_mode: parseMode,
    });
    primary = r.state;
  }

  // (c) نهایی: حذف بستهٔ دکمهٔ یتیم هنگام حذف کامل (پیام حذف شد، buttons نبود)
  if (primary === "deleted" && !orphanCleanup && buttonsId) {
    const deleted = await safeDeleteButtons(chatId, buttonsId, cc);
    if (deleted) orphanCleanup = true;
  }

  return {
    state: primary,
    verifiedAt,
    verifyError: primary === "present" ? null : `probe:${primary}`,
    orphanCleanup: orphanCleanup || undefined,
  };
}

/** پاک best-effort پیام دکمهٔ یتیم (شکست → return false بدون throw) */
async function safeDeleteButtons(chatId: string, buttonsId: number, cc: any): Promise<boolean> {
  try {
    await callTelegramApi("deleteMessage", { chat_id: chatId, message_id: buttonsId }, cc);
    return true;
  } catch {
    return false;
  }
}