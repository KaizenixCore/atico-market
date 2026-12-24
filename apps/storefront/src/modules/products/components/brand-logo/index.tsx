'use client'

import { useState } from 'react'

type BrandLogoProps = {
  src: string
  alt: string
  className?: string
}

export const BrandLogo = ({ src, alt, className }: BrandLogoProps) => {
  const [isVisible, setIsVisible] = useState(true)

  if (!isVisible || !src) return null

  return (
    <img
      src={src}
      alt={alt}
      className={className ?? "h-9 w-auto max-w-[128px] object-contain"}
      onError={() => setIsVisible(false)}
    />
  )
}