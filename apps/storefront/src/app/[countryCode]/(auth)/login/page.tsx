import { Metadata } from "next"
import { redirect } from "next/navigation"

export const metadata: Metadata = {
  title: "ورود | ثبت‌نام",
  description: "ورود یا ثبت‌نام در آتیکو مارکت با شماره موبایل",
}

export default function LoginPage() {
  // Login is handled via modal from any page
  // Redirect to home - modal will open from context/header
  redirect("/")
}