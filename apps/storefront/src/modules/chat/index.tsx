/**
 * ATICO-CHAT-P1 — درب پیش‌نمایش ویجت چت (فقط محیط توسعه).
 *
 * این server component دکمه‌های ارتباطی واقعی را از همان site-settings
 * عمومی که فوتر فروشگاه استفاده می‌کند می‌خواند (بدون fetch/SDK جدید؛
 * از endpoint موجود /store/site-settings و sdk مشترک پروژه). مقادیر
 * خالی/نامعتبر به دکمه تبدیل نمی‌شوند (به buildChatContacts مراجعه کنید).
 *
 * بررسی NODE_ENV و فلگ localStorage در ChatPreviewGateClient (client)
 * انجام می‌شود — اینجا فقط دادهٔ ارتباطی به آن پاس داده می‌شود.
 */

import { getSiteSettings } from "@lib/data/site-settings"
import { buildChatContacts } from "./data/contact"
import ChatPreviewGateClient from "./components/chat-preview-gate"

export default async function ChatPreviewGate() {
  const settings = await getSiteSettings()
  const contacts = buildChatContacts(settings)

  return <ChatPreviewGateClient contacts={contacts} />
}
