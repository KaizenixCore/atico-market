import React from 'react';
import {
  Send,
  ShoppingBag,
  Boxes,
  Plug,
  Bot,
  Settings2,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ModuleItem } from '@/lib/modules-api';

/**
 * نگاشت نام آیکون ذخیره‌شده در دیتابیس به آیکون‌های lucide-react.
 * برای هر ماژول جدید فقط کافی است icon آن در دیتابیس با یکی از این
 * نام‌ها ثبت شود؛ در غیر این صورت آیکون پیش‌فرض (Boxes) نمایش داده می‌شود.
 */
const MODULE_ICONS: Record<string, LucideIcon> = {
  send: Send,
  telegram: Send,
  'shopping-bag': ShoppingBag,
  torob: ShoppingBag,
  bot: Bot,
  plug: Plug,
  boxes: Boxes,
};

interface ModuleCardProps {
  module: ModuleItem;
  pending: boolean;
  onToggle: (module: ModuleItem) => void;
  /** در صورت تعریف «مدیریت ماژول» فقط وقتی که فعال است نمایش داده می‌شود و این تابع را صدا می‌زند */
  onManage?: () => void;
}

/**
 * کارت ماژول — یک کامپوننت ایزوله و مستقل
 */
export const ModuleCard = React.memo(function ModuleCard({
  module,
  pending,
  onToggle,
  onManage,
}: ModuleCardProps) {
  const Icon = MODULE_ICONS[(module.icon || '').toLowerCase()] || Boxes;

  return (
    <div
      className={cn(
        'bg-white rounded-2xl card-shadow border border-slate-100 p-5 flex flex-col',
        pending && 'opacity-80'
      )}
    >
      {/* ردیف بالا: آیکون + سوییچ */}
      <div className="flex items-start justify-between gap-3">
        <div className="w-12 h-12 gradient-indigo rounded-xl flex items-center justify-center shadow-sm flex-shrink-0">
          <Icon className="w-6 h-6 text-white" />
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={module.is_active}
          aria-label={`${module.name} ${module.is_active ? 'فعال' : 'غیرفعال'}`}
          disabled={pending}
          onClick={() => onToggle(module)}
          className={cn(
            'relative w-11 h-6 flex-shrink-0 rounded-full transition-all duration-200 mt-0.5',
            module.is_active ? 'bg-emerald-500' : 'bg-slate-200',
            pending && 'cursor-wait'
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200',
              module.is_active && 'translate-x-5'
            )}
          />
        </button>
      </div>

      {/* نام ماژول */}
      <h3 className="mt-4 text-base font-bold text-slate-800">{module.name}</h3>

      {/* توضیح کوتاه */}
      <p className="mt-1.5 text-sm text-slate-500 leading-relaxed flex-1">
        {module.description || 'بدون توضیح'}
      </p>

      {/* فوتر: وضعیت */}
      <div className="mt-4 flex items-center justify-between pt-4 border-t border-slate-50">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'w-5 h-5 rounded-full flex items-center justify-center',
              module.is_active ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-400'
            )}
          >
            <span
              className={cn(
                'w-1.5 h-1.5 rounded-full',
                module.is_active ? 'bg-emerald-500' : 'bg-slate-300'
              )}
            />
          </span>
          <span
            className={cn(
              'text-xs font-medium',
              module.is_active ? 'text-emerald-700' : 'text-slate-500'
            )}
          >
            {module.is_active ? 'فعال' : 'غیرفعال'}
          </span>
        </div>

        <span
          className={cn(
            'text-[10px] font-bold px-2 py-0.5 rounded-full',
            module.is_active
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-slate-100 text-slate-500'
          )}
        >
          {module.is_active ? 'وضعیت: روشن' : 'وضعیت: خاموش'}
        </span>
      </div>

      {module.is_active && onManage && (
        <button
          type="button"
          onClick={onManage}
          className="mt-3 w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-sm font-medium hover:bg-indigo-100 transition-colors"
        >
          <Settings2 className="w-4 h-4" />
          مدیریت ماژول
        </button>
      )}
    </div>
  );
});