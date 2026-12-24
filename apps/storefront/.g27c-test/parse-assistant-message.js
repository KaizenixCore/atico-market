"use strict";
/**
 * ATICO-CHAT-P7 — پارس کردن محتوای پیام دستیار (چت‌ویجت + پنل ادمین).
 *
 * ورودی محتوای پیام assistant را به سه بخش جدا می‌کند:
 *  - text: متن قابل نمایش (حذف‌شدهٔ بلوک محصولات و خط دکمه‌ها)
 *  - products: لیست محصولات از کد فنسی atico-products یا آرایه خام
 *  - buttons: برچسب‌های دکمه Fast-Reply از خطی که با __BTNS__ شروع می‌شود
 *
 * قانون طلایی: هرگز حباب خالی برنگرداند. اگر پارس محصولات شکست خورد،
 * products=[] است ولی text هرگز Delete نمی‌شود و نمایش داده می‌شود.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseAssistantMessage = parseAssistantMessage;
const BTNS_MARKER = "__BTNS__";
const TITLE_ARRAY_MARKER = '[{"title"';
/** کد فنسی محصولات Atico: ```atico-products ... ``` */
const ATICO_PRODUCTS_FENCE = /```atico-products\s*([\s\S]*?)```/;
/**
 * استخراج محتوای پیام دستیار.
 * ترتیب مهم است: اول خط دکمه‌ها بریده می‌شود، سپس بلوک محصولات.
 */
function parseAssistantMessage(content) {
    let text = content;
    const products = [];
    const buttons = [];
    // ── ۱) دکمه‌ها: هر خطی که با __BTNS__ شروع می‌شود ──
    const lines = text.split("\n");
    const keptLines = [];
    for (const line of lines) {
        if (line.startsWith(BTNS_MARKER)) {
            line.slice(BTNS_MARKER.length).split("|").forEach((raw) => {
                const label = raw.trim();
                if (label)
                    buttons.push(label);
            });
        }
        else {
            keptLines.push(line);
        }
    }
    text = keptLines.join("\n");
    // ── ۲) محصولات: کد فنسی atico-products ──
    const fenceMatch = text.match(ATICO_PRODUCTS_FENCE);
    if (fenceMatch) {
        try {
            const parsed = JSON.parse(fenceMatch[1]);
            if (Array.isArray(parsed))
                products.push(...parsed);
        }
        catch {
            // فرمت نامعتبر → products خالی می‌ماند، فقط متن حفظ می‌شود
        }
        text = text.replace(fenceMatch[0], "");
    }
    else if (text.includes(TITLE_ARRAY_MARKER)) {
        // فنس نیست، اما آرایه خام [{ "title" ... ] وجود دارد
        const start = text.indexOf("[");
        const end = text.lastIndexOf("]");
        if (start !== -1 && end !== -1 && end > start) {
            try {
                const parsed = JSON.parse(text.slice(start, end + 1));
                if (Array.isArray(parsed)) {
                    products.push(...parsed);
                    text = text.slice(0, start) + text.slice(end + 1);
                }
            }
            catch {
                // پارس شکست خورد → products=[] و متن خام حفظ می‌شود
            }
        }
    }
    return { text: text.trim(), products, buttons };
}
