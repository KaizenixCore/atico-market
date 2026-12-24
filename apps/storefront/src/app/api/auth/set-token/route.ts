import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { token } = body

    if (!token || typeof token !== "string") {
      return NextResponse.json(
        { success: false, message: "Token is required" },
        { status: 400 }
      )
    }

    const cookieStore = await cookies()
    // G53b — کوکی‌های احراز هویت/کش: Secure + HttpOnly + SameSite=Strict.
    cookieStore.set("_medusa_jwt", token, {
      maxAge: 60 * 60 * 24 * 7, // 7 days
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    })

    // Also set cache ID for cache invalidation
    cookieStore.set("_medusa_cache_id", token.slice(0, 16), {
      maxAge: 60 * 60 * 24 * 7,
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[SET-TOKEN] Error:", error)
    return NextResponse.json(
      { success: false, message: "Failed to set auth token" },
      { status: 500 }
    )
  }
}