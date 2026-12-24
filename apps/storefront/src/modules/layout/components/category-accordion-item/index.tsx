import * as AccordionPrimitive from "@radix-ui/react-accordion"
import { ChevronDown } from "lucide-react"
import { getCategoryIcon } from "@lib/constants/category-icon-keywords"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { getVisibleChildren, CategoryNode } from "@lib/util/categories"

type Props = {
  category: any
  depth?: number
  onNavigate?: () => void
}

const AccordionItem = AccordionPrimitive.Item
const AccordionTrigger = AccordionPrimitive.Trigger
const AccordionContent = AccordionPrimitive.Content

export default function CategoryAccordionItem({ category, depth = 0, onNavigate }: Props) {
  const { icon: Icon } = getCategoryIcon(category.handle, category.name)
  // G18 — children also go through the shared helper (filter + rank/fa-name/id sort).
  const children = getVisibleChildren(category as CategoryNode)
  const hasChildren = children.length > 0

  if (!hasChildren) {
    return (
      <LocalizedClientLink
        href={`/categories/${category.handle}`}
        onClick={onNavigate}
        dir="rtl"
        className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-100/50 hover:text-slate-700 transition-colors rounded-lg"
        style={{ paddingRight: `${12 + depth * 16}px` }}
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-100 text-orange-600 shrink-0">
          <Icon className="w-4 h-4" />
        </div>
        <span className="flex-1">{category.name}</span>
      </LocalizedClientLink>
    )
  }

  return (
    <AccordionItem value={category.id} className="border-b border-slate-100">
      <AccordionTrigger
        dir="rtl"
        className="flex items-center justify-between w-full px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100/50 transition-colors group"
      >
        <div className="flex items-center gap-3" style={{ paddingRight: `${depth * 16}px` }}>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-100 text-orange-600 shrink-0">
            <Icon className="w-4 h-4" />
          </div>
          <span>{category.name}</span>
        </div>
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-180" />
      </AccordionTrigger>
      <AccordionContent className="overflow-hidden">
        <div className="mr-4 border-r-2 border-orange-100">
          {children.map((child: any) => (
            <CategoryAccordionItem
              key={child.id}
              category={child}
              depth={depth + 1}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      </AccordionContent>
    </AccordionItem>
  )
}