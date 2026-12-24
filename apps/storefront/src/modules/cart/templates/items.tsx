import repeat from "@lib/util/repeat"
import { HttpTypes } from "@medusajs/types"

import Item from "@modules/cart/components/item"
import SkeletonLineItem from "@modules/skeletons/components/skeleton-line-item"

type ItemsTemplateProps = {
  cart?: HttpTypes.StoreCart
}

const ItemsTemplate = ({ cart }: ItemsTemplateProps) => {
  const items = cart?.items

  if (!items) {
    return (
      <div className="space-y-4">
        {repeat(5).map((i) => (
          <SkeletonLineItem key={i} />
        ))}
      </div>
    )
  }

  const sortedItems = [...items].sort((a, b) => {
    return (a.created_at ?? "") > (b.created_at ?? "") ? -1 : 1
  })

  return (
    <div className="space-y-4" data-testid="cart-items">
      {sortedItems.length > 0 && (
        <div className="hidden sm:flex items-center justify-between px-1 mb-1">
          <span className="text-xs font-medium text-slate-400">
            {sortedItems.length} کالا
          </span>
        </div>
      )}
      {sortedItems.map((item) => (
        <Item
          key={item.id}
          item={item}
          currencyCode={cart?.currency_code}
        />
      ))}
    </div>
  )
}

export default ItemsTemplate