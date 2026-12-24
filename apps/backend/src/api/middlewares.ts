import { defineMiddlewares } from "@medusajs/framework/http";
import type {
  MedusaRequest,
  MedusaResponse,
  MedusaNextFunction,
} from "@medusajs/framework/http";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { isShippingOptionEligible } from "../lib/shipping-eligibility";
import { normalizeOnWrite } from "../modules/modules/media-utils";
import {
  assertReactBlockCompilerReady,
  compileReactComponentBlocks,
  ReactBlockCompileError,
} from "../modules/content/react-block-compiler";
import {
  sanitizeProductBlocks,
  sanitizeProductReactField,
  productReactCaps,
  PRODUCT_DESCRIPTION_ALLOWLIST,
  PRODUCT_WARRANTY_ALLOWLIST,
  PRODUCT_DESCRIPTION_MAX_BLOCKS,
  PRODUCT_WARRANTY_MAX_BLOCKS,
  PRODUCT_REACT_METADATA_KEYS,
  PRODUCT_REACT_BLOCKS_KEYS,
  PRODUCT_REACT_MODE_CONFLICT_MESSAGE,
  type ProductReactFieldVariant,
  type ProductReactFieldValue,
  type ProductReactScope,
} from "@atico/content-core";

// Gate 3A / G2 — boot-time readiness check for the react_component block
// compiler (fail-fast, loud Persian log — see react-block-compiler.ts for the
// rationale for being non-throwing: this process also serves /store and the
// rest of the admin, so a config problem must not take it down entirely).
assertReactBlockCompilerReady();

/**
 * F13 — رسیدگی reply پیش‌فرند (preflight) برای مسیرهای admin.
 *
 * درخواست‌های مرورگر که دارای Content-Type: application/json + Authorization
 * هستند، اول یک preflight OPTIONS می‌فرستند. در Medusa مسیرهای /admin/*
 * زیر middleware احراز هویت پیش‌فرند اجرا می‌شوند و چون OPTIONS توکن ندارد،
 * 401 برمی‌گرداند → مرورگر اکشن را بلاک و NetworkError می‌دهد.
 *
 * راه‌حل: برای matcherهای admin یک هندلر OPTIONS اضافه می‌کنیم که اگر Origin مجاز
 * بود، با 204 + هدرهای CORS برگردد (قبل از رسیدن به auth). این هیچ‌وقت
 * به دادهٔ محرمانه دسترسی ندارد و فقط به preflight پاسخ می‌دهد. متدهای واقعی
 * (GET/POST/PUT/DELETE) همچنان مثل قبل از auth عبور می‌کنند.
 *
 * نکته: در این پروژه فایل middlewares.ts وجود نداشت و از auth پیش‌فرند
 * مدوسا استفاده می‌شد. defineMiddlewares قبل از routeها اجرا می‌شود، بنابراین
 * این هندلر قبل از auth پیش‌فرند، OPTIONS را هندل می‌کند.
 */

type Middleware = (
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction
) => unknown;

/**
 * F11.D — گارد اعتبارسنجی سرورِ آپلود (POST /admin/uploads).
 *
 * ترتیب middleware ثابت شد: این middleware پروژه در همان bucket «static» با
 * matcher یکسانِ core (multer) ثبت می‌شود ولی چون پروژه پس از core scan
 * می‌شود، بعد از `upload.array("files")` اجرا می‌شود → `req.files` موجود است.
 * کاملاً غیرمخرب: اگر req.files نبود، next() می‌دهد تا خودِ core «No files»
 * را مدیریت کند؛ parser/multer پیش‌فرض را جایگزین نمی‌کند.
 *
 * - SVG → 400 (ریسک XSS)
 * - MIME خارج از allowlist → 400
 * - تصویر > 5MB → 400 · ویدیو > 100MB → 400 (سقف پیشین ImageUploader)
 * - بدون توکن معتبر همچنان توسط auth انجام می‌شود (401 قبل از اینجا)
 */
const UPLOAD_IMG_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];
const UPLOAD_VIDEO_MIMES = ['video/mp4', 'video/webm'];
const UPLOAD_IMG_MAX = 5 * 1024 * 1024;
const UPLOAD_VIDEO_MAX = 100 * 1024 * 1024;

interface UploadedFile {
  mimetype?: string;
  size?: number;
}

const uploadGuard: Middleware = (req, res, next) => {
  const files = (req as MedusaRequest & { files?: UploadedFile[] }).files;
  // گام 7.1 — fail-closed: درخواستِ معتبرِ بدون فایل، خطای کنترل‌شده می‌گیرد.
  // (ترتیب ثابت‌شده است؛ آپلودِ معتبر همیشه فایل دارد، پس رسیدن به اینجا
  //  با files خالی یعنی query نامعتبر/parser غیرعادی → اجازهٔ عبور نمی‌دهیم.)
  if (!files || files.length === 0) {
    return res.status(400).json({ message: 'فایلی برای آپلود ارسال نشده است' });
  }

  for (const f of files) {
    const mime = (f.mimetype || '').toLowerCase();

    if (mime === 'image/svg+xml' || mime === 'image/svg') {
      return res.status(400).json({ message: 'فرمت SVG پشتیبانی نمی‌شود' });
    }

    const isImage = UPLOAD_IMG_MIMES.includes(mime);
    const isVideo = UPLOAD_VIDEO_MIMES.includes(mime);

    if (isImage && (f.size || 0) > UPLOAD_IMG_MAX) {
      return res.status(400).json({ message: 'حجم تصویر بیش از ۵ مگابایت است' });
    }
    if (isVideo && (f.size || 0) > UPLOAD_VIDEO_MAX) {
      return res.status(400).json({ message: 'حجم ویدیو بیش از حد مجاز است' });
    }
    if (!isImage && !isVideo) {
      return res.status(400).json({ message: 'فرمت فایل پشتیبانی نمی‌شود' });
    }
  }

  return next();
};

function getAllowedOrigins(): string[] {
  return (process.env.ADMIN_CORS || process.env.AUTH_CORS || "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

/**
 * ز — normalize-on-write برای هستهٔ Medusa (POST /admin/products و
 * POST /admin/products/:id). چون routeهای محصول متعلق به core است (نه
 * route پروژه)، این middleware در مرز admin قرار می‌گیرد تا پیش از رسیدن به
 * core، `thumbnail` و `images[]` از حالت localhost/نسبی به URL عمومی تبدیل
 * شوند. idempotent و غیرمخرب؛ فقط فیلدهای رسانه‌ای را لمس می‌کند.
 *
 * TODO(tech-debt): این middleware فقط req.body را mutate می‌کند؛ هندلرهای core
 * ممکن است req.validatedBody را بخوانند. نیاز به verification زندهٔ DB دارد که
 * مقدار real-time ذخیره‌شده indeed نرمال شده باشد (فعلاً با typecheck قابل
 * اثبات نیست). وقتی هر دو body و validatedBody در scope موجود بودند باید هر دو
 * normalize شوند.
 */
const productMediaNormalize: Middleware = (req, res, next) => {
  const body = (req as MedusaRequest & { body?: Record<string, any> }).body;
  if (body && typeof body === "object") {
    normalizeOnWrite(body, {
      mediaKeys: ["thumbnail"],
      arrayMediaKeys: ["images"],
    });
  }
  return next();
};

/**
 * G36 (A3) — server-side ALLOWLIST gate for the product content fields.
 *
 * Enforces the SAME whitelist the admin UI shows, at the write boundary of the
 * core `/admin/products*` routes (defence in depth — never trust the client):
 *   - `metadata.description_blocks` must be a valid product-description block
 *     array (G36-B allowlist + caps);
 *   - `metadata.warranty_blocks`   must be a valid product-warranty block array
 *     (G36-C allowlist + caps);
 *   - `custom_html` / `react_component` and any unknown block type REJECT the
 *     whole payload with a 400 Persian message — never a silent partial save,
 *     never a block that merely hides in the UI.
 * Payloads without these metadata keys pass through untouched, so every other
 * product write path keeps its exact current behaviour.
 */
const productBlocksSanitize: Middleware = (req, res, next) => {
  const body = (req as MedusaRequest & { body?: Record<string, any> }).body;
  if (!body || typeof body !== "object") return next();
  const metadata = body.metadata;
  if (!metadata || typeof metadata !== "object") return next();

  const gates: Array<[string, readonly string[], number]> = [
    ["description_blocks", PRODUCT_DESCRIPTION_ALLOWLIST, PRODUCT_DESCRIPTION_MAX_BLOCKS],
    ["warranty_blocks", PRODUCT_WARRANTY_ALLOWLIST, PRODUCT_WARRANTY_MAX_BLOCKS],
  ];
  for (const [key, allowlist, maxBlocks] of gates) {
    const raw = (metadata as Record<string, unknown>)[key];
    if (raw === undefined || raw === null) continue;
    try {
      (metadata as Record<string, unknown>)[key] = sanitizeProductBlocks(raw, allowlist, { maxBlocks });
    } catch (err) {
      return res.status(400).json({
        message: err instanceof Error ? err.message : "محتوای بلوکی محصول نامعتبر است.",
      });
    }
  }
  return next();
};

/**
 * G36-D (D1/D2) — server-side COMPILE gate for the product «کد (React TSX)»
 * fields (`metadata.description_react` / `metadata.warranty_react`).
 *
 * Reuses the CMS page pipeline end-to-end, with ZERO changes to the compiler:
 *   - `compileReactComponentBlocks` compiles the authored TSX with esbuild +
 *     tailwind exactly like a `react_component` page block;
 *   - `compiled_js` / `compiled_css` / `compiled_at` / `compiler_version` are
 *     ALWAYS rewritten here, so whatever a client sends in them is discarded;
 *   - a compile error becomes the SAME 400 shape the page routes return
 *     (`{ message, compileError: { line, column } }`) → broken code can never
 *     reach the DB.
 *
 * Mode exclusivity: «ساده / بلوکی / کد» is one mode at a time, so a field whose
 * code AND structured blocks are both non-empty is rejected with a Persian 400
 * (the renderer then never has to guess which body wins).
 *
 * An empty `source` is legal and stored as an inert, code-free value (nothing to
 * compile, no error) — exactly like an empty page block.
 *
 * Payloads without these metadata keys pass through untouched, so every other
 * product write path keeps its exact current behaviour.
 */
const productReactCompile: Middleware = async (req, res, next) => {
  const body = (req as MedusaRequest & { body?: Record<string, any> }).body;
  if (!body || typeof body !== "object") return next();
  const metadata = body.metadata;
  if (!metadata || typeof metadata !== "object") return next();

  const variants: ProductReactFieldVariant[] = ["description", "warranty"];
  for (const variant of variants) {
    const key = PRODUCT_REACT_METADATA_KEYS[variant];
    const blocksKey = PRODUCT_REACT_BLOCKS_KEYS[variant];
    const store = metadata as Record<string, unknown>;
    const raw = store[key];
    if (raw === undefined || raw === null) continue;

    // 1) shape / cap gate + client-sent compile fields dropped. G36-F: the
    // shared reader coerces the shapes older clients send (a raw source string,
    // the editor's synthetic block array) into `{ source, scope }`; genuinely
    // malformed payloads still get the same Persian 400 as before.
    let clean: ProductReactFieldValue | null;
    try {
      clean = sanitizeProductReactField(raw, variant);
    } catch (err) {
      return res.status(400).json({
        message: err instanceof Error ? err.message : "محتوای «کد» این بخش نامعتبر است.",
      });
    }
    if (!clean) continue;

    // G36-E — scope is validated by the shared reader (anything but "section"
    // falls back to the DEFAULT "slot"), so a product saved before G36-E renders
    // byte-identically to today.
    const scope: ProductReactScope = clean.scope;

    // 2) one mode at a time (ساده / بلوکی / کد).
    const blocksRaw = store[blocksKey];
    const hasBlocks = Array.isArray(blocksRaw)
      ? blocksRaw.length > 0
      : typeof blocksRaw === "string"
        ? blocksRaw.trim() !== "" && blocksRaw.trim() !== "[]"
        : false;
    if (hasBlocks && clean.source.trim() !== "") {
      return res.status(400).json({ message: PRODUCT_REACT_MODE_CONFLICT_MESSAGE });
    }

    // 3) empty source → inert value, no compile, no error.
    if (clean.source.trim() === "") {
      store[key] = { source: "", scope };
      continue;
    }

    // 4) compile ONCE, with the very same compiler the CMS pages use.
    try {
      const caps = productReactCaps(variant);
      const [compiled] = await compileReactComponentBlocks([
        { id: `product-${variant}-react`, type: "react_component", data: { source: clean.source } },
      ]);
      const data = ((compiled?.data || {}) as Record<string, unknown>) || {};
      const js = typeof data.compiled_js === "string" ? data.compiled_js : "";
      const css = typeof data.compiled_css === "string" ? data.compiled_css : "";
      if (js.length > caps.maxJs) {
        return res.status(400).json({
          message: `حجم JS کامپایل‌شدهٔ این بخش بیشتر از سقف مجاز است (${caps.maxJs} کاراکتر)؛ کد را کوتاه‌تر کنید.`,
        });
      }
      if (css.length > caps.maxCss) {
        return res.status(400).json({
          message: `حجم CSS تولیدشدهٔ این بخش بیشتر از سقف مجاز است (${caps.maxCss} کاراکتر)؛ تعداد کلاس‌های یکتا را کم کنید.`,
        });
      }
      store[key] = {
        source: clean.source,
        scope,
        compiled_js: js,
        compiled_css: css,
        compiled_at: data.compiled_at ?? new Date().toISOString(),
        compiler_version: data.compiler_version ?? null,
      };
    } catch (err) {
      if (err instanceof ReactBlockCompileError) {
        return res.status(400).json({
          message: err.message,
          compileError: { line: err.line, column: err.column },
        });
      }
      return res.status(400).json({
        message: err instanceof Error ? err.message : "کامپایل «کد» این بخش ناموفق بود.",
      });
    }
  }
  return next();
};

/** اگر OPTIONS باشد و Origin مجاز، با 204 + هدرهای CORS پاس می‌دهد؛
 *  اگر Origin غیرمجاز بود 403 (بدون هدر Allow-Origin)؛ وگرنه next() */
const corsPreflight: Middleware = (req, res, next) => {
  if (req.method !== "OPTIONS") return next();

  const originHeader =
    (req.headers && (req.headers as Record<string, any>)["origin"]) || "";
  const origin = String(originHeader).trim();

  const allowed = getAllowedOrigins();
  if (origin && allowed.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS"
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, x-publishable-api-key"
    );
    res.setHeader("Access-Control-Max-Age", "600");
    res.status(204).send();
    return undefined;
  }

  // Origin غیرمجاز → 403 (برای preflight از سایر مبدأها)
  if (origin) {
    res.status(403).send();
    return undefined;
  }

  // بدون Origin (مثلاً curl) → 204 خالی (تکرار رفتار قبلی)
  res.status(204).send();
  return undefined;
};

/**
 * G62-SHIP-1 — گارد فیلتر قطعی روش‌های ارسال (metadata) روی مسیرهای استوک.
 *
 * ریشهٔ باگ G62-SHIP-0: وضعیت/استان/حداقل مبلغ فقط در metadata ذخیره می‌شد ولی
 * هیچ‌جا سمت سرور اجرا نمی‌شد؛ استوک فقط rules (enabled_in_store) را می‌دید.
 * این دو middleware بدون patch هسته، سه نقطه را پوشش می‌کنند:
 *
 *  (الف) GET /store/shipping-options → پاسخ core (بعد از اجرای workflow لیست)
 *        فیلتر می‌شود و فقط گزینه‌های واجد شرایط می‌مانند.
 *  (ب) POST /store/carts/:id/shipping-methods → اگر گزینه‌ای از metadata رد شد
 *        (غیرفعال/استان غیرمجاز/زیر حداقل مبلغ) 400 با پیام فارسی برمی‌گردد.
 *  (ج) POST /store/carts/:id/complete → اگر روشِ انتخاب‌شدهٔ سبد تا لحظهٔ ثبت
 *        نامعتبر شد، 400 و سفارش ثبت نمی‌شود.
 *
 * همهٔ مسیرها fail-open هستند: هر خطای داخلی فقط next() می‌کند تا هرگز فروشگاه
 * (یا سفارش) را به خاطر گارد نشکن؛ اگر context/داده ناقص بود همان core تصمیم
 * می‌گیرد. ruleهای خودِ option (enabled_in_store) جدا توسط هسته پوشش می‌شود.
 */

/** بارگذاری context سبد موردنیاز برای eligibility (جمع به ریال + استان). */
const loadShippingCartContext = async (
  query: any,
  cartId: string
): Promise<{ total: number | null; province: string | null } | null> => {
  try {
    const { data } = await query.graph({
      entity: "cart",
      fields: [
        "id",
        "total",
        "shipping_address.province",
        "shipping_address.country_code",
      ],
      filters: { id: cartId },
    });
    const cart = data?.[0];
    if (!cart) return null;
    return {
      total: typeof cart.total === "number" ? cart.total : null,
      province:
        typeof cart.shipping_address?.province === "string"
          ? cart.shipping_address.province
          : null,
    };
  } catch (err) {
    console.error("[G62-SHIP-1] loadShippingCartContext failed:", err instanceof Error ? err.message : String(err));
    return null;
  }
};

/** نگاشت id گزینهٔ ارسال → metadata آن (منبع معتبر داده؛ پاسخ استوک metadata ندارد). */
const loadShippingOptionsMetadata = async (
  query: any,
  ids?: string[]
): Promise<Map<string, Record<string, unknown>>> => {
  try {
    const filters: { id?: string[] } = {};
    if (ids && ids.length) filters.id = ids;
    const { data } = await query.graph({
      entity: "shipping_option",
      fields: ["id", "metadata"],
      filters,
    });
    const map = new Map<string, Record<string, unknown>>();
    for (const o of data ?? []) {
      const m = o.metadata;
      map.set(o.id, m && typeof m === "object" ? m : {});
    }
    return map;
  } catch (err) {
    console.error("[G62-SHIP-1] loadShippingOptionsMetadata failed:", err instanceof Error ? err.message : String(err));
    return new Map();
  }
};

/**
 * G62-SHIP-1 — (الف) فیلتر پاسخ GET /store/shipping-options:
 * پاسخ core بعد از اجرای workflow لیست می‌رسد؛ اینجا (همان درخواست) فقط
 * گزینه‌های واجد شرایط می‌مانند. fail-open و غیرمخرب.
 */
const filterShippingOptionsResponse: Middleware = async (req, res, next) => {
  try {
    // nginx api_cache نباید لیست روش‌های ارسال را کش کند (تغییر وضعیت پنل باید
    // فوراً در استوک دیده شود) — مثل مسیرهای /store/products.
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");

    const rawCartId = req.query && (req.query as any).cart_id;
    if (!rawCartId || typeof rawCartId !== "string") {
      return next();
    }

    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
    const cart = await loadShippingCartContext(query, rawCartId);
    if (!cart) {
      return next();
    }

    const metadataById = await loadShippingOptionsMetadata(query);
    const originalJson = (res as any).json.bind(res);
    (res as any).json = (payload: any) => {
      try {
        if (payload && Array.isArray(payload.shipping_options)) {
          const kept = payload.shipping_options.filter((opt: any) =>
            isShippingOptionEligible(
              { metadata: metadataById.get(opt.id) },
              { province: cart.province, cartTotal: cart.total }
            ).ok
          );
          if (kept.length !== payload.shipping_options.length) {
            payload = { ...payload, shipping_options: kept };
          }
        }
      } catch {
        // پاسخ را دست‌نخور — فیلتر فقط بهترین‌تلاش است.
      }
      return originalJson(payload);
    };
  } catch {
    // fail-open: خطا در گارد هرگز لیست استوک را نمی‌شکند.
  }
  return next();
};

/**
 * G62-SHIP-1 — (ب)+(ج) گارد افزودن روش/ثبت سفارش:
 * فقط روی POST های سبد که path آنان /shipping-methods یا /complete است؛
 * بقیهٔ مسیرهای سبد بدون touch عبور می‌کنند.
 */
const guardCartShippingWrites: Middleware = async (req, res, next) => {
  try {
    // این middleware به‌صورت عمومی (app.use) ثبت می‌شود تا قبل از routeهای هسته
    // اجرا شود؛ چون رoute پارامتری ندارد، req.params خالی است → شناسهٔ سبد را
    // از مسیر URL استخراج می‌کنیم و فقط روی زیرمسیرهای هدف اثر می‌گذاریم.
    if (req.method !== "POST") {
      return next();
    }
    // app.use به‌صورت عمومی mount می‌شود − Express مسیر mount را از req.path
    // استخراج/استریپ می‌کند؛ پس برای گرفتن مسیر کامل، originalUrl را ترجیح می‌دهیم.
    const rawPath = (req as any).originalUrl || (req as any).baseUrl || req.path || "";
    const path = String(rawPath).split("?")[0];
    const match = path.match(/^\/store\/carts\/([^/]+)\/(shipping-methods|complete)$/);
    if (!match) {
      return next();
    }
    const cartId = match[1];
    const isAddShipping = match[2] === "shipping-methods";

    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);

    // (ب) افزودن روش ارسال به سبد — گزینهٔ ردشده 400 با پیام فارسی می‌گیرد.
    if (isAddShipping) {
      const optionId = (req.body && (req.body as any).option_id) as unknown;
      if (typeof optionId !== "string" || optionId === "") {
        // body هنوز parse نشده/نامعتبر → بگذار core هندل کند.
        return next();
      }
      const cart = await loadShippingCartContext(query, cartId);
      if (!cart) return next();
      const metadataById = await loadShippingOptionsMetadata(query, [optionId]);
      if (!metadataById.has(optionId)) {
        // گزینه ناشناس → core خود 400 مناسب می‌دهد.
        return next();
      }
      const verdict = isShippingOptionEligible(
        { metadata: metadataById.get(optionId) },
        { province: cart.province, cartTotal: cart.total }
      );
      if (!verdict.ok) {
        return res.status(400).json({ message: verdict.reason });
      }
      return next();
    }

    // (ج) ثبت نهایی — روش‌های انتخابیِ سبد تا لحظهٔ complete معتبر چک می‌شوند.
    const { data } = await query.graph({
      entity: "cart",
      fields: [
        "id",
        "total",
        "shipping_address.province",
        "shipping_methods.shipping_option_id",
      ],
      filters: { id: cartId },
    });
    const cart = data?.[0];
    if (!cart) return next();
    const methodOptionIds: string[] = (cart.shipping_methods || [])
      .map((m: any) => m.shipping_option_id)
      .filter((x: unknown) => typeof x === "string" && x !== "");
    if (!methodOptionIds.length) return next();
    const metadataById = await loadShippingOptionsMetadata(query, methodOptionIds);
    const province =
      typeof cart.shipping_address?.province === "string"
        ? cart.shipping_address.province
        : null;
    for (const optId of methodOptionIds) {
      // گزینه‌ای که دیگر در دیتابیس نیست → core هنگام complete خطای خودش را می‌دهد.
      if (!metadataById.has(optId)) continue;
      const verdict = isShippingOptionEligible(
        { metadata: metadataById.get(optId) },
        { province, cartTotal: cart.total }
      );
      if (!verdict.ok) {
        return res.status(400).json({ message: verdict.reason });
      }
    }
  } catch (err) {
    console.error("[G62-SHIP-1] guard error (fail-open):", err instanceof Error ? err.message : String(err));
    // fail-open: هیچ‌وقت سفارش را به خاطر خطای داخلی گارد بلاک نمی‌کنیم.
  }
  return next();
};

/**
 * G60-A — lightweight, in-memory rate limit for supplier WRITE methods.
 * No new dependency: a per-IP sliding window, mirroring the OTP route's local
 * limiter (api/store/auth/otp/request/route.ts:120-137). Reads and CORS
 * preflight pass straight through.
 */
const supplierWriteHits: Map<string, number[]> = new Map()
function supplierWriteRateLimit(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction
) {
  if (req.method === "GET" || req.method === "OPTIONS" || req.method === "HEAD") {
    return next()
  }
  const key = String(
    (req as any).ip || (req.headers?.["x-forwarded-for"] as string) || "unknown"
  )
  const now = Date.now()
  const windowMs = 60_000
  const maxWrites = 30
  const hits = (supplierWriteHits.get(key) || []).filter((t) => now - t < windowMs)
  if (hits.length >= maxWrites) {
    res.setHeader("Retry-After", String(Math.ceil(windowMs / 1000)))
    return res.status(429).json({ message: "تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید." })
  }
  hits.push(now)
  supplierWriteHits.set(key, hits)
  return next()
}

/**
 * ATICO-CHAT-P1 — rate limit در-حافظه‌ای برای مسیرهای چت سمت مشتری.
 *
 * الگوی supplierWriteRateLimit: پنجرهٔ کشسان به ازای هر IP، بدون dependency
 * جدید. دو سقف جداگانه در دو bucket مستقل (به ازای هر IP، در ۶۰ ثانیه):
 *  - bucket «token»: صدور توکن (POST /store/chat/guest-token) که دقیقاً یک
 *    گفتگو می‌سازد و پرهزینه‌ترین مسیر است → سقف سخت‌گیرانه‌تر.
 *  - bucket «general»: سایر مسیرهای چت (ارسال/دریافت پیام در مراحل بعد،
 *    شامل polling) → سقف کلی. GETها هم شمارش می‌شوند چون polling در
 *    مرحلهٔ ۶ همین مسیرها را استفاده می‌کند؛ OPTIONS/HEAD عبور آزادند.
 *
 * نکتهٔ مهم: فقط یک matcher تکی (/store/chat*) ثبت شده است. matcherهای
 * `/store/chat*` و `/store/chat/*` با هم هم‌پوشانی دارند و limiter را دو
 * بار روی یک درخواست اعمال می‌کردند (یعنی دو شمارش برای یک درخواست و
 * نصف‌شدن سقف واقعی). چون `*` در Express شامل slash هم می‌شود، همین یک
 * الگو همهٔ زیرمسیرهای چت را بدون اعمال مضاعف پوشش می‌دهد. مسیرهای غیرچت
 * به‌طور کامل دست‌نخورده باقی می‌مانند.
 */
const CHAT_TOKEN_ISSUANCE_MAX = 10
const CHAT_STORE_GENERAL_MAX = 60

const chatStoreHits: Map<string, number[]> = new Map()
function chatStoreRateLimit(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction
) {
  if (req.method === "OPTIONS" || req.method === "HEAD") {
    return next()
  }
  const ip = String(
    (req as any).ip || (req.headers?.["x-forwarded-for"] as string) || "unknown"
  )
  const rawPath = String(
    (req as any).originalUrl || (req as any).baseUrl || req.path || ""
  ).split("?")[0]
  const isTokenIssuance =
    req.method === "POST" && rawPath === "/store/chat/guest-token"

  const now = Date.now()
  const windowMs = 60_000
  const maxHits = isTokenIssuance ? CHAT_TOKEN_ISSUANCE_MAX : CHAT_STORE_GENERAL_MAX
  const bucketKey = `${ip}|${isTokenIssuance ? "token" : "general"}`
  const hits = (chatStoreHits.get(bucketKey) || []).filter((t) => now - t < windowMs)
  if (hits.length >= maxHits) {
    res.setHeader("Retry-After", String(Math.ceil(windowMs / 1000)))
    return res
      .status(429)
      .json({ message: "تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید." })
  }
  hits.push(now)
  chatStoreHits.set(bucketKey, hits)
  return next()
}

export default defineMiddlewares({
  routes: [
    // PROD-HOTFIX-1/P3 — the store product-categories route is fronted by the
    // nginx api_cache (60s TTL). Because deactivating/deleting a category must
    // propagate IMMEDIATELY, that cache layer can serve a stale (or stale-empty)
    // tree for up to 60s. Force no-store on this route so nginx never caches it:
    // the only category cache becomes the storefront's next fetch-cache, which
    // IS invalidated by revalidateTag/revalidatePath on category events.
    {
      matcher: "/store/product-categories*",
      method: ["GET"],
      middlewares: [
        (req, res, next) => {
          res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
          return next();
        },
      ],
    },
    // G36-E (section 0) — the nginx api_cache ALSO fronts /store/products with
    // a 60s TTL. The storefront's own product fetches are already `no-store`,
    // so this nginx layer was the ONLY source of the D2 staleness: after an
    // admin metadata save the PDP kept serving the previous body for up to
    // ~60s (measured 61.8s) — the .d2-measure.mjs H2 timeout. Same fix as the
    // product-categories route above: declare products non-cacheable so the
    // backend is always the source of truth (the subscriber in
    // subscribers/product-updated.ts then notifies the storefront for its own
    // route-level caches). No nginx config edit needed — nginx respects an
    // upstream Cache-Control: no-store over proxy_cache_valid.
    {
      matcher: "/store/products*",
      method: ["GET"],
      middlewares: [
        (req, res, next) => {
          res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
          return next();
        },
      ],
    },
// G62-SHIP-1 (الف) — فیلتر قطعی لیست روش‌های ارسال: بعد از اجرای workflow
    // core، پاسخ GET /store/shipping-options بر اساس metadata هر گزینه
    // (is_active / applicable_provinces / min_cart_amount) پالایش می‌شود و
    // Cache-Control: no-store می‌گیرد تا تغییر وضعیت پنل فوراً در استوک دیده شود.
    {
      matcher: "/store/shipping-options*",
      method: ["GET"],
      middlewares: [filterShippingOptionsResponse],
    },
    // G62-SHIP-1 (ب)+(ج) — افزودن روش ارسال / ثبت سفارش: گارد خودِ سبدهای
    // استوک را می‌گیرد و فقط روی زیرمسیرهای /shipping-methods و /complete اثر
    // دارد (بقیه بدون touch عبور می‌کنند). عمداً بدون method ثبت می‌شود تا
    // مثل corsPreflight در bucket عمومی (app.use) و قبل از routeهای هسته اجرا شود؛
    // با method محدود، Express ابتدا route پارامتری هسته را بدهد و گارد اجرا نمی‌شد.
    {
      matcher: "/store/carts/*",
      middlewares: [guardCartShippingWrites],
    },
    // F11.D — گارد آپلود: بعد از multer (core) اجرا می‌شود، req.files موجود است.
    {
      matcher: "/admin/uploads",
      method: ["POST"],
      middlewares: [uploadGuard],
    },
    // ز — normalize-on-write تصاویر محصول + گیت allowlist بلوکهای محصول (G36)
    //    در مرز core (create + update هر دو POST هستند).
    {
      matcher: "/admin/products*",
      method: ["POST"],
      middlewares: [productMediaNormalize, productBlocksSanitize, productReactCompile],
      // G36-D — یک فیلد «کد» هم سورس TSX و هم خروجی کامپایل را حمل می‌کند؛
      // سقف پیش‌فرض ۱۰۰KB اکسپرس ذخیرهٔ مشروع را با 413 رد می‌کند. همان سقف
      // ۱ مگابایتی که مسیرهای صفحات CMS استفاده می‌کنند.
      bodyParser: { sizeLimit: "1mb" },
    },
    // Gate 3A / G2 — admin pages write blocks whose react_component entries
    // carry source + compiled outputs; the express default JSON limit (100kb)
    // would reject a legit save with a 413. 1mb keeps the 200k-char source
    // ceiling usable (source ≈200k + compiled_js ≈300–400k + compiled_css).
    { matcher: "/admin/content/pages*", bodyParser: { sizeLimit: "1mb" } },
    { matcher: "/admin/content/pages/*", bodyParser: { sizeLimit: "1mb" } },
    // G48 — the blog post editor is the SAME block editor as Pages (a post body
    // may carry react_component source + compiled outputs), so the same 1mb
    // ceiling applies. Additive matchers only — no existing route is touched.
    { matcher: "/admin/content/blog*", bodyParser: { sizeLimit: "1mb" } },
    { matcher: "/admin/content/blog/*", bodyParser: { sizeLimit: "1mb" } },
    // G60-A — supplier write endpoints: size-limit the JSON body and apply a
    // local rate limit (create/update/archive/hard-delete). Explicit matchers
    // (base + nested) so /admin/suppliers and /admin/suppliers/:id/… are both
    // covered. GET/OPTIONS are unaffected.
    {
      matcher: "/admin/suppliers*",
      bodyParser: { sizeLimit: "256kb" },
      middlewares: [supplierWriteRateLimit],
    },
    {
      matcher: "/admin/suppliers/*",
      bodyParser: { sizeLimit: "256kb" },
      middlewares: [supplierWriteRateLimit],
    },
    // G61-S3 — bulk-products rows carry a full product/variant/cost table per
    // request (up to 500 rows on the plain path, 50 with apply=1), so the JSON
    // body limit is raised to 5mb for /admin/bulk-products/* ONLY. Additive
    // matchers — every other route keeps its current limit.
    { matcher: "/admin/bulk-products*", bodyParser: { sizeLimit: "5mb" } },
    { matcher: "/admin/bulk-products/*", bodyParser: { sizeLimit: "5mb" } },
    // ATICO-CHAT-P1 — rate limit مسیرهای چت سمت مشتری. یک matcher تکی
    // عمداً: `/store/chat*` و `/store/chat/*` هم‌پوشانی دارند و limiter را
    // دو بار روی یک درخواست اعمال می‌کردند. مسیرهای غیرچت لمس نمی‌شوند.
    {
      matcher: "/store/chat*",
      middlewares: [chatStoreRateLimit],
    },
    // همهٔ مسیرهای admin — preflight قبل از auth پیش‌فرند هندل می‌شود.
    // OPTIONS از زنجیرهٔ auth خارج است؛ سایر متدها همچنان به auth می‌روند.
    {
      matcher: "/admin/*",
      middlewares: [corsPreflight],
    },
    // routeهای ماژول سفارشی modules — در برخی نسخه‌ها glob کافی نیست؛
    // صریحاً برای اطمینان از پوشش preflight.
    {
      matcher: "/admin/modules*",
      middlewares: [corsPreflight],
    },
    {
      matcher: "/admin/telegram*",
      middlewares: [corsPreflight],
    },
  ],
});