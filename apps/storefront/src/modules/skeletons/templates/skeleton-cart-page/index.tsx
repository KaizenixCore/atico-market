import repeat from "@lib/util/repeat"
import SkeletonLineItem from "@modules/skeletons/components/skeleton-line-item"
import SkeletonCodeForm from "@modules/skeletons/components/skeleton-code-form"
import SkeletonOrderSummary from "@modules/skeletons/components/skeleton-order-summary"

const SkeletonCartPage = () => {
  return (
    <div className="py-8" dir="rtl">
      <div className="content-container">
        <div className="mb-6">
          <div className="h-9 w-40 animate-pulse rounded-lg bg-slate-200" />
          <div className="mt-2 h-5 w-64 animate-pulse rounded-md bg-slate-200" />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            {repeat(4).map((index) => (
              <SkeletonLineItem key={index} />
            ))}
          </div>

          <div className="lg:col-span-1">
            <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <SkeletonOrderSummary />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SkeletonCartPage