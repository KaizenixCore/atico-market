"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useLoginModal } from "@lib/context/login-modal-context"

export enum LOGIN_VIEW {
  SIGN_IN = "sign-in",
  REGISTER = "register",
}

const LoginTemplate = () => {
  const { openLoginModal } = useLoginModal()
  const router = useRouter()

  useEffect(() => {
    // Open the login modal and redirect back to home
    openLoginModal()
    router.push("/")
  }, [openLoginModal, router])

  return null
}

export default LoginTemplate
