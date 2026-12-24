"use client"

interface IsSameAddressProps {
  checked: boolean
  onChange: () => void
}

export default function IsSameAddress({ checked, onChange }: IsSameAddressProps) {
  return (
    <label className="flex items-center gap-2.5 cursor-pointer group py-1">
      <div className="relative flex items-center justify-center">
        <input
          type="checkbox"
          checked={checked}
          onChange={onChange}
          className="sr-only"
        />
        <div
          className={`
            w-5 h-5 rounded-md border-2 flex items-center justify-center
            transition-all duration-150
            ${checked
              ? "bg-amber-500 border-amber-500"
              : "bg-white border-gray-300 group-hover:border-gray-400"
            }
          `}
        >
          {checked && (
            <svg className="w-3 h-3 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          )}
        </div>
      </div>
      <span className="text-sm text-gray-700 select-none">
        آدرس صورتحساب با آدرس تحویل یکسان است
      </span>
    </label>
  )
}