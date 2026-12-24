import React from 'react';
import { getProductUrl } from '@/lib/storefront';

interface ProductLinkProps {
  product: {
    id: string;
    title?: string;
    thumbnail?: string | null;
    handle?: string;
    product_handle?: string;
    variant?: {
      product?: {
        handle?: string;
      };
    };
  };
  children: React.ReactNode;
}

export function ProductLink({ product, children }: ProductLinkProps) {
  // استخراج handle — اولویت با handle واقعی محصول
  const productSlug =
    product.handle ||
    (product as any).product_handle ||
    product.variant?.product?.handle ||
    product.id;

  // Validation: اگر slug معتبر نیست، لینک نده
  const isValidSlug =
    typeof productSlug === 'string' &&
    productSlug.trim().length > 0 &&
    productSlug !== '--' &&
    productSlug !== 'undefined' &&
    productSlug !== 'null';

  if (!isValidSlug) {
    return <div className="cursor-default opacity-70 text-xs text-slate-400">لینک محصول موجود نیست</div>;
  }

  // لینک به استورفرانت با countryCode:ir
  const storefrontUrl = getProductUrl(productSlug);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.open(storefrontUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      onClick={handleClick}
      className="group block transition-all duration-200 hover:opacity-90 cursor-pointer"
    >
      <div className="transition-transform duration-200 group-hover:scale-[1.02]">
        {children}
      </div>
    </div>
  );
}