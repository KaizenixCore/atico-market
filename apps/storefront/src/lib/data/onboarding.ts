"use server"
import { cookies as nextCookies } from "next/headers"
import { redirect } from "next/navigation"

export async function resetOnboardingState(orderId: string) {
  const cookies = await nextCookies()
  cookies.set("_medusa_onboarding", "false", { maxAge: -1 })

  // PROD-HOTFIX-1/P2 — the Medusa onboarding admin runs on the dashboard host
  // (localhost:7001 in the Medusa starter). In a production build we must never
  // redirect a visitor to localhost — send them to the order history instead.
  if (process.env.NODE_ENV === "production") {
    redirect(`/account/orders`)
  }
  redirect(`http://localhost:7001/a/orders/${orderId}`)
}
