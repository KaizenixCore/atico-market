"use client"

import { createContext, useContext, useState, useCallback, ReactNode } from "react"
import LoginModal from "@modules/account/components/login-modal"

type LoginModalContextType = {
  openLoginModal: () => void
  closeLoginModal: () => void
}

const LoginModalContext = createContext<LoginModalContextType>({
  openLoginModal: () => {},
  closeLoginModal: () => {},
})

export function LoginModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)

  const openLoginModal = useCallback(() => setIsOpen(true), [])
  const closeLoginModal = useCallback(() => setIsOpen(false), [])

  return (
    <LoginModalContext.Provider value={{ openLoginModal, closeLoginModal }}>
      {children}
      <LoginModal isOpen={isOpen} onClose={closeLoginModal} onSuccess={closeLoginModal} />
    </LoginModalContext.Provider>
  )
}

export function useLoginModal() {
  return useContext(LoginModalContext)
}