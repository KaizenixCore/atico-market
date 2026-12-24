import { MedusaService } from "@medusajs/framework/utils"
import SmsLog from "./models/sms-log"

/**
 * G50 — سرویس ماژول پیامک.
 * متدهای CRUD پایه (createSmsLogs / listSmsLogs / ...) توسط MedusaService ساخته می‌شوند.
 */
class SmsModuleService extends MedusaService({
  SmsLog,
}) {
  /** آخرین لاگ‌ها برای تب «لاگ و تست» پنل ادمین */
  async listRecentLogs(filters: Record<string, any> = {}, take = 50) {
    return this.listSmsLogs(filters, {
      take,
      order: { created_at: "DESC" },
    })
  }
}

export default SmsModuleService
