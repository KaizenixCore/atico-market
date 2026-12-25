/**
 * ATICO-CHAT — درب ویجت چت فروشگاه (در همهٔ محیط‌ها فعال).
 *
 * این server component دکمه‌های ارتباطی واقعی را از همان site-settings
 * عمومی که فوتر فروشگاه استفاده می‌کند می‌خواند (از endpoint موجود
 * /store/site-settings و sdk مشترک پروژه). مقادیر خالی/نامعتبر به دکمه
 * تبدیل نمی‌شوند (به buildChatContacts مراجعه کنید).
 *
 * نمایش/عدم نمایش ویجت در ChatPreviewGateClient (client) و با تنظیم
 * is_enabled چت در پنل مدیریت کنترل می‌شود — اینجا فقط دادهٔ ارتباطی به
 * آن پاس داده می‌شود.
 */

import { getSiteSettings } from "@lib/data/site-settings"
import { buildChatContacts } from "./data/contact"
import ChatPreviewGateClient from "./components/chat-preview-gate"

export default async function ChatPreviewGate() {
  const settings = await getSiteSettings()
  const contacts = buildChatContacts(settings)

  return <ChatPreviewGateClient contacts={contacts} />
}
