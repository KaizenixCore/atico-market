"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const parse_assistant_message_1 = require("../parse-assistant-message");
let passed = 0;
let failed = 0;
function test(name, fn) {
    try {
        fn();
        passed++;
        console.log(`  ✓ ${name}`);
    }
    catch (err) {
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
test("پیام ادمین (fence + __BTNS__) ⇒ text ۳ خط، products=۳، buttons=۳", () => {
    const { text, products, buttons } = (0, parse_assistant_message_1.parseAssistantMessage)(adminContent);
    node_assert_1.strict.strictEqual(text.split("\n").length, 3);
    node_assert_1.strict.strictEqual(products.length, 3);
    node_assert_1.strict.strictEqual(buttons.length, 3);
    node_assert_1.strict.ok(!text.includes("__BTNS__"), "خط دکمه باید حذف شود");
    node_assert_1.strict.ok(!text.includes("```atico-products"), "فنس محصول باید حذف شود");
    node_assert_1.strict.ok(!text.includes('"title"'), "JSON محصول نباید در متن بماند");
});
test("فنس نامعتبر ⇒ products=[] و متن هرگز خالی نمی‌شود", () => {
    const { text, products } = (0, parse_assistant_message_1.parseAssistantMessage)("سلام مشتری\n\`\`\`atico-products\n{not valid json}\n\`\`\`");
    node_assert_1.strict.strictEqual(products.length, 0);
    node_assert_1.strict.ok(text.includes("سلام مشتری"), "متن باید حفظ شود");
});
test("بدون فنس اما آرایه خام [{title...] ⇒ پارس از [ تا ]", () => {
    const { text, products } = (0, parse_assistant_message_1.parseAssistantMessage)("پیشگفتار [{\"title\":\"x\",\"price_toman\":1,\"image\":null,\"url\":null,\"reason\":\"ر\",\"badge\":null}] انتها");
    node_assert_1.strict.strictEqual(products.length, 1);
    node_assert_1.strict.ok(!text.includes('"title"'), "آرایه حاصل‌شده باید از متن حذف شود");
});
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
