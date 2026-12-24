import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules, MedusaError } from "@medusajs/framework/utils"

/**
 * POST /admin/custom/change-password
 *
 * Self-service change of the logged-in admin's email/password.
 * - Requires an authenticated admin JWT (automatic for /admin/*).
 * - Verifies the CURRENT password via the emailpass provider before allowing the change.
 * - Enforces a minimum new-password length here (server-side), not only in the UI.
 */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const body = (req.body || {}) as {
    currentPassword?: unknown
    newPassword?: unknown
    confirmPassword?: unknown
  }

  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : ""
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : ""
  const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : ""

  const MIN_LENGTH = 8

  if (!currentPassword) {
    return res.status(400).json({ message: "رمز فعلی الزامی است" })
  }
  if (newPassword.length < MIN_LENGTH) {
    return res.status(400).json({ message: `رمز جدید باید حداقل ${MIN_LENGTH} کاراکتر باشد` })
  }
  if (newPassword !== confirmPassword) {
    return res.status(400).json({ message: "تکرار رمز جدید مطابقت ندارد" })
  }

  // For the emailpass provider, actor_id is the user's email.
  const email = req.auth_context?.actor_id
  if (!email) {
    return res.status(401).json({ message: "کاربر احراز هویت‌شده یافت نشد" })
  }

  const authService = req.scope.resolve(Modules.AUTH) as any

  // 1) Verify the current password using the provider's authenticate.
  let verify
  try {
    verify = await authService.authenticate("emailpass", {
      body: { email, password: currentPassword },
    })
  } catch (err: any) {
    return res.status(401).json({ message: "رمز فعلی اشتباه است" })
  }

  if (!verify?.success) {
    return res.status(401).json({ message: "رمز فعلی اشتباه است" })
  }

  // 2) Set the new password via the provider.
  try {
    const result = await authService.updateProvider("emailpass", {
      password: newPassword,
      entity_id: email,
    })
    if (!result?.success) {
      throw new MedusaError(
        MedusaError.Types.UNAUTHORIZED,
        result?.error || "به‌روزرسانی رمز ناموفق بود"
      )
    }
  } catch (err: any) {
    return res.status(400).json({
      message: err instanceof MedusaError ? err.message : "به‌روزرسانی رمز ناموفق بود",
    })
  }

  return res.json({ success: true, message: "رمز عبور با موفقیت تغییر کرد" })
}
