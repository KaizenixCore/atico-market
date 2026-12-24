import React from "react"
import { useFieldArray, Control } from "react-hook-form"
import { Plus, X, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"

const inp = (err: boolean) => cn(
  'w-full px-3.5 py-2.5 text-sm border rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all',
  err ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/20' : 'border-slate-200 focus:border-indigo-400 focus:ring-indigo-500/20'
);

type SpecGroupItemProps = {
  groupIndex: number
  control: Control<any>
  onRemoveGroup: () => void
}

export function SpecGroupItem({ groupIndex, control, onRemoveGroup }: SpecGroupItemProps) {
  const { fields, append, remove } = useFieldArray({
    control,
    name: `specifications.${groupIndex}.specs`,
  })

  return (
    <div className="p-3 rounded-xl border border-slate-200 space-y-3">
      <div className="flex items-center gap-2">
        <input
          {...control.register(`specifications.${groupIndex}.group`)}
          placeholder="نام گروه (مثال: مشخصات کلی)"
          className={cn(inp(false), 'flex-1 text-sm font-semibold')}
        />
        <button
          type="button"
          onClick={onRemoveGroup}
          className="p-1.5 rounded-lg text-rose-400 hover:text-rose-600 hover:bg-rose-50"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="space-y-2 pl-2">
        {fields.map((field, specIdx) => (
          <div key={field.id} className="flex gap-2 items-center">
            <input
              {...control.register(`specifications.${groupIndex}.specs.${specIdx}.label`)}
              placeholder="برچسب"
              className={cn(inp(false), 'flex-1 text-xs')}
            />
            <input
              {...control.register(`specifications.${groupIndex}.specs.${specIdx}.value`)}
              placeholder="مقدار"
              className={cn(inp(false), 'flex-1 text-xs')}
            />
            <button
              type="button"
              onClick={() => remove(specIdx)}
              className="p-1 rounded-lg text-rose-400 hover:text-rose-600"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => append({ label: '', value: '' })}
          className="inline-flex items-center gap-1 text-[10px] text-indigo-500 hover:text-indigo-600"
        >
          <Plus className="w-3 h-3" />افزودن مشخصه
        </button>
      </div>
    </div>
  )
}