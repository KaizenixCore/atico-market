import React, { useState } from 'react';
import { AlertCircle, ImageOff } from 'lucide-react';

/**
 * گام 9-2 — نمایش thumbnail هوشمند با placeholder صریح (به‌جای کادر سفید خالی).
 * حالت‌ها:
 *  - url خالی            → «بدون تصویر»
 *  - localhost/127.0.0.1 → بج «آدرس محلی — در سایت نمایش داده نمی‌شود»
 *  - مسیر نسبی /images/… → بج «آدرس نسبی — روی سایت کار می‌کند ولی در پنل پیش‌نمایش نمی‌شود»
 *  - load خطا (۴۰۴/…)     → «تصویر بارگذاری نشد» + آیکون هشدار
 *  - معتبر                → همان <img>
 */
export function MediaThumb({ url, alt }: { url?: string; alt?: string }) {
  const [broken, setBroken] = useState(false);
  const addr = url || '';
  const isLocal = /localhost|127\.0\.0\.1/.test(addr);
  const isRelative = addr.startsWith('/');
  const showPlaceholder = !url || isLocal || isRelative || broken;

  const inner = () => {
    if (!url) return (<span className="text-[9px] text-slate-400">بدون تصویر</span>);
    if (isLocal) return (
      <span className="text-[9px] text-amber-700 bg-amber-50/80 px-1 py-0.5 rounded text-center leading-tight" title="آدرس محلی تخمینی — در سایت واقعی نمایش داده نمی‌شود">آدرس محلی</span>
    );
    if (isRelative) return (
      <span className="text-[9px] text-amber-700 bg-amber-50/80 px-1 py-0.5 rounded text-center leading-tight" title="این مسیر نسبی روی سایت کار می‌کند ولی در پنل پیش‌نمایش نمی‌شود">آدرس نسبی</span>
    );
    if (broken) return (
      <span className="text-[9px] text-rose-600 bg-rose-50/80 px-1 py-0.5 rounded text-center leading-tight inline-flex items-center gap-1"><ImageOff size={10} />بارگذاری نشد</span>
    );
    return null;
  };

  return (
    <div className="w-full h-full flex items-center justify-center bg-slate-100 overflow-hidden relative">
      {url && !isLocal && !isRelative && !broken ? (
        <img src={url} alt={alt || ''} loading="lazy" className="w-full h-full object-cover" onError={() => setBroken(true)} />
      ) : (
        <span className="flex items-center justify-center w-full h-full">{inner()}</span>
      )}
    </div>
  );
}
