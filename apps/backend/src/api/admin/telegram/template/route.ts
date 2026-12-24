import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { Modules, ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { MODULES_MODULE } from "../../../../modules/modules";
import { TEMPLATE_VARS } from "../../../../modules/modules/telegram-constants";
import {
  validateButtonUrl,
  validateButtonLabel,
  renderTemplate,
} from "../../../../modules/modules/template-engine";

const TEMPLATE_VAR_LIST = TEMPLATE_VARS.map((v) => ({
  key: v.key,
  desc: v.desc,
  sample: v.sample,
}));

/**
 * GET  /admin/telegram/template — قالب پست + دکمه‌ها + لیست متغیرها
 * PUT  /admin/telegram/template — ذخیره/به‌روزرسانی قالب (undefined = بدون تغییر)
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const tpl = await service.getPostTemplate(false);
  res.json({ template: tpl, variables: TEMPLATE_VAR_LIST });
}

export async function PUT(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const body = (req.body || {}) as Record<string, any>;

  // ── اعتبارسنجی ──
  if (body.parse_mode !== undefined && !["HTML", "MarkdownV2"].includes(body.parse_mode)) {
    return res.status(400).json({ message: "parse_mode فقط HTML یا MarkdownV2 مجاز است" });
  }
  if (body.max_images !== undefined) {
    const m = Number(body.max_images);
    if (!Number.isFinite(m) || m < 1 || m > 10) {
      return res.status(400).json({ message: "max_images باید بین ۱ تا ۱۰ باشد" });
    }
  }
  if (body.truncate_desc_at !== undefined) {
    const t = Number(body.truncate_desc_at);
    if (!Number.isFinite(t) || t < 50 || t > 1000) {
      return res.status(400).json({ message: "truncate_desc_at باید بین ۵۰ تا ۱۰۰۰ باشد" });
    }
  }
  if (body.buttons !== undefined) {
    const err = validateButtons(body.buttons);
    if (err) return res.status(400).json({ message: err });
  }
  // قالب باید با یک محصول نمونه معتبر رندر شود
  if (body.caption_template !== undefined || body.buttons !== undefined) {
    try {
      const productModule = req.scope.resolve(Modules.PRODUCT);
      const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
      const sample = await productModule.listProducts({}, { take: 1, select: ["id"] });
      const pid = sample?.[0]?.id;
      if (!pid) throw new Error("محصولی برای اعتبارسنجی قالب نیست");
      await service.previewProductPost(query, pid, {
        caption_template: body.caption_template,
        buttons: body.buttons ?? [],
        parse_mode: body.parse_mode ?? "HTML",
        cta_text: body.cta_text ?? "",
        send_mode: body.send_mode ?? "auto",
        max_images: Number(body.max_images ?? 5),
        truncate_desc_at: Number(body.truncate_desc_at ?? 300),
        hashtags_enabled: body.hashtags_enabled ?? true,
      });
    } catch (err: any) {
      return res.status(422).json({ message: `رندر قالب ناموفق: ${err?.message || "خطا"}` });
    }
  }

  try {
    const tpl = await service.savePostTemplate(body);
    res.json({ template: tpl, ok: true });
  } catch (err: any) {
    res.status(500).json({ message: String(err?.message || "خطا در ذخیره قالب") });
  }
}

function validateButtons(buttons: any[]): string | null {
  if (!Array.isArray(buttons)) return "buttons باید آرایه باشد";
  if (buttons.length > 24) return "حداکثر ۲۴ دکمه مجاز است";
  const rows = new Map<number, number>();
  for (const b of buttons) {
    if (!b || typeof b !== "object") return "هر دکمه باید آبجکت باشد";
    // دکمه‌های غیرفعال validate نمی‌شوند (A.2.4)
    if (b.enabled === false) continue;
    const lbl = validateButtonLabel(b.label);
    if (!lbl.ok) return lbl.error || "متن دکمه نامعتبر است";
    const vu = validateButtonUrl(b.url);
    if (!vu.ok) return vu.error || "آدرس دکمه نامعتبر است";
    const row = Number(b.row || 1);
    rows.set(row, (rows.get(row) || 0) + 1);
  }
  if (rows.size > 8) return "حداکثر ۸ ردیف دکمه مجاز است";
  for (const [_, count] of rows) if (count > 3) return "هر ردیف حداکثر ۳ دکمه دارد";
  return null;
}

