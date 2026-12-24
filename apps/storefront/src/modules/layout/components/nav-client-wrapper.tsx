"use client"

import { useCallback } from "react"
import { useRouter } from "next/navigation"
import { useLoginModal } from "@lib/context/login-modal-context"
import { HttpTypes } from "@medusajs/types"

type NavClientWrapperProps = {
  customer: HttpTypes.StoreCustomer | null
  children?: React.ReactNode
}

const NavClientWrapper = ({ customer, children }: NavClientWrapperProps) => {
  const { openLoginModal } = useLoginModal()
  const router = useRouter()

  return (
    <>
      {children}
    </>
  )
}

export default NavClientWrapper