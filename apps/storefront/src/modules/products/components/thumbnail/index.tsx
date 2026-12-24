import { Container, clx } from "@modules/common/components/ui"
import Image from "next/image"
import React from "react"

import PlaceholderImage from "@modules/common/icons/placeholder-image"
import { resolveMediaUrl } from "@lib/public-urls"

type ThumbnailProps = {
  thumbnail?: string | null
  images?: { url?: string }[] | null
  size?: "small" | "medium" | "large" | "full" | "square" | "card"
  isFeatured?: boolean
  className?: string
  alt?: string
  "data-testid"?: string
}

const Thumbnail: React.FC<ThumbnailProps> = ({
  thumbnail,
  images,
  size = "small",
  isFeatured,
  className,
  alt,
  "data-testid": dataTestid,
}) => {
  // G62-DEV-MEDIA — thumbnail/images از API نسبی (/static/...) هستند؛ بدون
  // اتصال به origin بک‌اند، next/image از storefront درخواست می‌کند → 404.
  const initialImage = resolveMediaUrl(thumbnail) || resolveMediaUrl(images?.[0]?.url)

  return (
    <Container
      className={clx(
        "relative w-full overflow-hidden p-4 bg-ui-bg-subtle shadow-elevation-card-rest rounded-large group-hover:shadow-elevation-card-hover transition-shadow ease-in-out duration-150",
        className,
        {
          "aspect-[11/14]": isFeatured && size !== "card",
          "aspect-[9/16]": !isFeatured && size !== "square" && size !== "card",
          "aspect-[1/1]": size === "square",
          "aspect-[4/5]": size === "card",
          "w-[180px]": size === "small",
          "w-[290px]": size === "medium",
          "w-[440px]": size === "large",
          "w-full": size === "full" || size === "card",
        }
      )}
      data-testid={dataTestid}
    >
      <ImageOrPlaceholder image={initialImage} size={size} alt={alt} />
    </Container>
  )
}

const ImageOrPlaceholder = ({
  image,
  size,
  alt,
}: Pick<ThumbnailProps, "size" | "alt"> & { image?: string }) => {
  // Card-size-aware `sizes`: the shared default ends at 800px which is far
  // larger than a 2–4 column product card. Only the new `card` variant uses a
  // measured, container-derived `sizes` (≈ 46vw mobile, ~1 card column tablet,
  // ~1 card column desktop) so next/image does not over-fetch.
  const sizes =
    size === "card"
      ? "(max-width: 480px) 46vw, (max-width: 768px) 300px, (max-width: 1024px) 340px, 300px"
      : "(max-width: 576px) 280px, (max-width: 768px) 360px, (max-width: 992px) 480px, 800px"
  return image ? (
    <Image
      src={image}
      alt={alt ?? "Thumbnail"}
      // Card variant: appliance photos are product-on-white with their own
      // framing — `object-contain` + internal padding shows the full silhouette
      // with breathing room and no clipped edges. Other consumers (PDP gallery,
      // cart, etc.) keep their existing `object-cover` behavior.
      className={
        size === "card"
          ? "absolute inset-0 h-full w-full object-contain p-2 xsmall:p-4"
          : "absolute inset-0 object-cover object-center"
      }
      draggable={false}
      quality={50}
      placeholder="blur"
      blurDataURL="data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgdmlld0JveD0iMCAwIDIwMCAyMDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHJlY3Qgd2lkdGg9IjEwMCUiIGhlaWdodD0iMTAwJSIgZmlsbD0iI2YxZjVmOSIvPjwvc3ZnPg=="
      loading={size === "small" || size === "card" ? "lazy" : "eager"}
      sizes={sizes}
      fill
    />
  ) : (
    <div className="w-full h-full absolute inset-0 flex items-center justify-center">
      <PlaceholderImage size={size === "small" ? 16 : 24} />
    </div>
  )
}

export default Thumbnail
