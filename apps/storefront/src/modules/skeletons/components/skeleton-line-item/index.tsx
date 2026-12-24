const SkeletonLineItem = () => {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-start">
      {/* Image skeleton */}
      <div className="shrink-0">
        <div className="h-[100px] w-[100px] animate-pulse rounded-xl bg-slate-200 sm:h-[120px] sm:w-[120px]" />
      </div>

      {/* Content skeleton */}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-5 w-3/4 animate-pulse rounded-md bg-slate-200" />
            <div className="h-4 w-1/2 animate-pulse rounded-md bg-slate-200" />
          </div>
          <div className="h-8 w-8 shrink-0 animate-pulse rounded-xl bg-slate-200" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="h-4 w-24 animate-pulse rounded-md bg-slate-200" />
          <div className="flex items-center gap-3">
            <div className="h-4 w-20 animate-pulse rounded-md bg-slate-200" />
            <div className="inline-flex items-center gap-2">
              <div className="h-9 w-9 animate-pulse rounded-xl bg-slate-200" />
              <div className="h-4 w-9 animate-pulse rounded-md bg-slate-200" />
              <div className="h-9 w-9 animate-pulse rounded-xl bg-slate-200" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SkeletonLineItem