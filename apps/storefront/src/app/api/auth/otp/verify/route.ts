import { NextRequest, NextResponse } from "next/server"
import { getServerBackendUrl } from "@lib/server-backend-url"

const BACKEND_URL = getServerBackendUrl()
const PUBLISHABLE_API_KEY = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || ""

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { phone, code } = body

    if (!phone || !code) {
      return NextResponse.json(
        { success: false, message: "شماره موبایل و کد تایید را وارد کنید." },
        { status: 400 }
      )
    }

    const response = await fetch(`${BACKEND_URL}/store/auth/otp/verify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-publishable-api-key": PUBLISHABLE_API_KEY,
      },
      body: JSON.stringify({ phone, code }),
    })

    const data = await response.json()

    return NextResponse.json(data, { status: response.status })
  } catch (error: any) {
    console.error("[OTP-VERIFY-PROXY] Error:", error?.message || error)
    return NextResponse.json(
      { success: false, message: "خطا در ارتباط با سرور. لطفاً دوباره تلاش کنید." },
      { status: 500 }
    )
  }
}