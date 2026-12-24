"use client"

import LocalizedClientLink from "@modules/common/components/localized-client-link"

interface ProductLinkProps {
  product: {
    id: string
    title?: string
    thumbnail?: string | null
    handle?: string
    product_handle?: string
    variant?: {
      product?: {
        handle?: string
      }
    }
  }
  children: React.ReactNode
}

export function ProductLink({ product, children }: ProductLinkProps) {
  const handle =
    product.handle ||
    product.product_handle ||
    product.variant?.product?.handle ||
    product.title?.toLowerCase().replace(/\s+/g, "-").replace(/[^\w\-]/g, "") ||
    product.id

  return (
    <LocalizedClientLink
      href={`/products/${handle}`}
      className="group block transition-all duration-200 hover:opacity-90 cursor-pointer"
      target="_blank"
      rel="noopener noreferrer"
    >
      <div className="transition-transform duration-200 group-hover:scale-[1.02]">
        {children}
      </div>
    </LocalizedClientLink>
  )
}