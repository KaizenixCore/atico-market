import { strict as assert } from "node:assert";
import { parseAssistantMessage } from "../parse-assistant-message";

let passed = 0;
let failed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ✕ ${name}`);
    console.error(err);
  }
}

/** Content واقعی پیام ادمین: کد فنسی محصولات + خط دکمه‌های Fast-Reply. */
const adminContent = `خط اول
خط دوم
خط سوم
\`\`\`atico-products
[{"title":"سرم actico","price_toman":320000,"image":null,"url":"/p/1","reason":"برای پوست خشک","badge":"پیشنهادی"},{"title":"کرم شب","price_toman":450000,"image":null,"url":"/p/2","reason":"تجدد چähne","badge":null},{"title":"تونر","price_toman":180000,"image":null,"url":null,"reason":"تنظیم pH","badge":"نوین"}]
\`\`\`
__BTNS__بازدید از محصولات|ثبت سفارش|گفتگو با ما`;

test(
  "پیام ادمین (fence + __BTNS__) ⇒ text ۳ خط، products=۳، buttons=۳",
  () => {
    const { text, products, buttons } = parseAssistantMessage(adminContent)
    assert.strictEqual(text.split("\n").length, 3)
    assert.strictEqual(products.length, 3)
    assert.strictEqual(buttons.length, 3)
    assert.ok(!text.includes("__BTNS__"), "خط دکمه باید حذف شود")
    assert.ok(!text.includes("```atico-products"), "فنس محصول باید حذف شود")
    assert.ok(!text.includes('"title"'), "JSON محصول نباید در متن بماند")
  }
)

test("فنس نامعتبر ⇒ products=[] و متن هرگز خالی نمی‌شود", () => {
  const { text, products } = parseAssistantMessage(
    "سلام مشتری\n\`\`\`atico-products\n{not valid json}\n\`\`\`"
  )
  assert.strictEqual(products.length, 0)
  assert.ok(text.includes("سلام مشتری"), "متن باید حفظ شود")
})

test("بدون فنس اما آرایه خام [{title...] ⇒ پارس از [ تا ]", () => {
  const { text, products } = parseAssistantMessage(
    "پیشگفتار [{\"title\":\"x\",\"price_toman\":1,\"image\":null,\"url\":null,\"reason\":\"ر\",\"badge\":null}] انتها"
  )
  assert.strictEqual(products.length, 1)
  assert.ok(!text.includes('"title"'), "آرایه حاصل‌شده باید از متن حذف شود")
})

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
