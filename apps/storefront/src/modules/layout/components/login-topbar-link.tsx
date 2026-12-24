"use client"

import { useLoginModal } from "@lib/context/login-modal-context"

const LoginTopBarLink = () => {
  const { openLoginModal } = useLoginModal()

  return (
    <button
      onClick={openLoginModal}
      className="hover:text-orange-600 transition-colors cursor-pointer bg-transparent border-none text-xs text-slate-500"
    >
      ورود / ثبت‌نام
    </button>
  )
}

export default LoginTopBarLink