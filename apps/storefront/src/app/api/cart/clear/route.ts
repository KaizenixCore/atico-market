import { NextResponse } from "next/server"

/**
 * POST /api/cart/clear
 * 
 * Server-side clear of cart cookie.
 * This ensures the cookie is deleted with the correct path / SameSite settings.
 */
export async function POST() {
  const response = NextResponse.json({ success: true })

  // Delete cart cookie with exact same settings it was created with
  response.cookies.set("_medusa_cart_id", "", {
    maxAge: 0,
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  })

  // Force no cache so Layout/Header re-fetches cart data
  response.headers.set("Cache-Control", "no-store, must-revalidate")

  return response
}
