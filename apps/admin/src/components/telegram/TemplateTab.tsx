import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Save, Eye, Send, RotateCcw, Plus, Trash2, ArrowUp, ArrowDown, MessagesSquare, Search,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { telegramApi } from '@/lib/telegram-api';
import { getProducts } from '@/lib/medusa-client';

interface ButtonDef {
  key: string;
  enabled: boolean;
  row: number;
  order: number;
  label: string;
  url: string;
  error?: string;
}

interface Props {
  notify: (message: string, type?: 'success' | 'error') => void;
}

const PLAN_LABEL: Record<string, string> = {
  'album+reply': 'آلبوم + پیام ریپلای',
  'photo+reply': 'عکس + پیام ریپلای',
  'text-only': 'فقط متن',
};

export function TemplateTab({ notify }: Props) {
  const [caption, setCaption] = useState('');
  const [cta, setCta] = useState('👇 برای خرید کلیک کنید');
  const [parseMode, setParseMode] = useState('HTML');
  const [sendMode, setSendMode] = useState('auto');
  const [maxImages, setMaxImages] = useState(5);
  const [truncateDesc, setTruncateDesc] = useState(300);
  const [hashtags, setHashtags] = useState(true);
  const [buttons, setButtons] = useState<ButtonDef[]>([]);
  const [variables, setVariables] = useState<any[]>([]);
  const [preview, setPreview] = useState<any>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [posts, setPosts] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<'edit' | 'buttons' | 'posts'>('edit');
  const [products, setProducts] = useState<{ id: string; title: string; thumbnail: string | null }[]>([]);
  const [productId, setProductId] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [productOpen, setProductOpen] = useState(false);
  const [testingSend, setTestingSend] = useState(false);
  const prodRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const data = await telegramApi.getTemplate();
      const t = data.template;
      setCaption(t.caption_template || '');
      setCta(t.cta_text || '');
      setParseMode(t.parse_mode || 'HTML');
      setSendMode(t.send_mode || 'auto');
      setMaxImages(t.max_images ?? 5);
      setTruncateDesc(t.truncate_desc_at ?? 300);
      setHashtags(t.hashtags_enabled ?? true);
      setButtons((t.buttons || []).map((b: any) => ({ ...b })));
      setVariables(data.variables || []);
    } catch (err: any) {
      notify(err?.message || 'خطا در دریافت قالب', 'error');
    }
  }, [notify]);

  useEffect(() => { load(); }, [load]);

  // ── انتخابگر محصول (B.3) ──
  const loadProducts = useCallback(async (q = '') => {
    try {
      const res = await getProducts({ limit: 50, offset: 0, q: q || undefined });
      const list = (res?.data || []).map((p: any) => ({ id: p.id, title: p.title, thumbnail: p.thumbnail }));
      setProducts(list);
    } catch { /* non-blocking */ }
  }, []);

  useEffect(() => { loadProducts(); }, [loadProducts]);

  useEffect(() => {
    if (!productId && products.length > 0) setProductId(products[0].id);
  }, [products, productId]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (prodRef.current && !prodRef.current.contains(e.target as Node)) setProductOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  useEffect(() => {
    if (tab === 'posts') {
      telegramApi.getPosts({ limit: 10 }).then((d) => setPosts(d.items || [])).catch(() => {});
    }
  }, [tab]);

  const doPreview = useCallback(async (debounced = false) => {
    if (!debounced) setPreviewLoading(true);
    try {
      const r = await telegramApi.previewTemplate(productId || '', {
        caption_template: caption,
        cta_text: cta,
        parse_mode: parseMode,
        send_mode: sendMode,
        max_images: maxImages,
        truncate_desc_at: truncateDesc,
        hashtags_enabled: hashtags,
        buttons: buttons.map(({ error, ...b }) => b),
      });
      setPreview(r);
    } catch { /* preview non-blocking */ } finally {
      if (!debounced) setPreviewLoading(false);
    }
  }, [caption, cta, parseMode, sendMode, maxImages, truncateDesc, hashtags, buttons, productId]);

  useEffect(() => {
    if (tab !== 'edit') return;
    doPreview(true);
  }, [productId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (tab !== 'edit') return;
    const id = setTimeout(() => doPreview(true), 400);
    return () => clearTimeout(id);
  }, [caption, cta, parseMode, sendMode, maxImages, truncateDesc, hashtags, tab, doPreview]);

  const insertVar = (key: string) => setCaption((c) => c + `{{${key}}}`);

  const updateButton = (i: number, patch: Partial<ButtonDef>) => {
    setButtons((arr) => arr.map((b, xi) => {
      if (xi !== i) return b;
      const nb = { ...b, ...patch };
      if (!nb.enabled) return { ...nb, error: undefined };
      if (!nb.label.trim()) return { ...nb, error: 'متن دکمه خالی است' };
      if (nb.label.length > 64) return { ...nb, error: `حداکثر ۶۴ کاراکتر (اکنون ${nb.label.length})` };
      return { ...nb, error: undefined };
    }));
  };

  const hasActiveButtonError = buttons.some((b) => b.enabled && !!b.error);

  const handleSave = async () => {
    if (hasActiveButtonError) { notify('ابتدا خطاهای دکمه‌ها را رفع کنید', 'error'); return; }
    setSaving(true);
    try {
      await telegramApi.saveTemplate({
        caption_template: caption, cta_text: cta, parse_mode: parseMode, send_mode: sendMode,
        max_images: maxImages, truncate_desc_at: truncateDesc, hashtags_enabled: hashtags,
        buttons: buttons.map(({ error, ...b }) => b),
      });
      notify('قالب ذخیره شد');
    } catch (err: any) {
      notify(err?.message || 'خطا در ذخیره', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTestSend = async () => {
    if (!productId) { notify('ابتدا یک محصول انتخاب کنید', 'error'); return; }
    setTestingSend(true);
    try {
      const r = await telegramApi.testSendTemplate(productId, true);
      const plan = PLAN_LABEL[r?.plan || 'text-only'] || r?.plan || '';
      const ids = [r?.messageId, ...((r?.albumMessageIds || []).filter(Boolean) || [])].filter(Boolean).join('، ');
      notify(r?.status === 'sent' ? `ارسال تست موفق شد (${plan}) — ${ids}` : `ارسال تست: ${r?.status || '?'}`, r?.status === 'sent' ? 'success' : 'error');
      doPreview(true);
    } catch (err: any) {
      notify(err?.message || 'خطا در ارسال تست', 'error');
    } finally {
      setTestingSend(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm('قالب و دکمه‌ها به پیش‌فرض برگردد؟')) return;
    try {
      await telegramApi.resetTemplate();
      notify('قالب به پیش‌فرض بازگشت');
      await load();
    } catch (err: any) {
      notify(err?.message || 'خطا در بازگردانی', 'error');
    }
  };

  const addButton = () =>
    setButtons((b) => [...b, { key: `custom_${Date.now()}`, enabled: true, row: 1, order: b.length + 1, label: '', url: '' }]);

  const moveButton = (idx: number, dir: -1 | 1) => {
    setButtons((arr) => {
      const nb = [...arr];
      const j = idx + dir;
      if (j < 0 || j >= nb.length) return nb;
      const tmp = nb[idx]; nb[idx] = nb[j]; nb[j] = tmp;
      return nb;
    });
  };

  // شمارندهٔ پویا (D.3)
  const captionLimit = preview?.captionLimit ?? 4096;
  const capLen = preview?.captionLength ?? 0;
  const capColor = capLen < captionLimit ? 'text-emerald-600' : 'text-rose-600';
  const capNote = preview?.captionLimit === 1024 ? '(سقف کپشن مدیا ۱۰۲۴)' : '(سقف پیام ۴۰۹۶)';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 bg-white rounded-2xl p-2 border border-slate-100">
        <TabBtn active={tab === 'edit'} onClick={() => setTab('edit')} label="قالب پیام" icon={<MessagesSquare className="w-4 h-4" />} />
        <TabBtn active={tab === 'buttons'} onClick={() => setTab('buttons')} label="دکمه‌ها" icon={<Send className="w-4 h-4" />} />
        <TabBtn active={tab === 'posts'} onClick={() => setTab('posts')} label="تاریخچه" icon={<MessagesSquare className="w-4 h-4" />} />
      </div>

      {/* انتخابگر محصول (B.3) */}
      <div ref={prodRef} className="relative z-20 bg-white rounded-2xl card-shadow border border-slate-100 p-3">
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500 shrink-0">محصول پیش‌نمایش:</label>
          <div className="relative flex-1">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              dir="rtl"
              value={productQuery}
              placeholder="جستجوی محصول…"
              onChange={(e) => { setProductQuery(e.target.value); loadProducts(e.target.value); setProductOpen(true); }}
              onFocus={() => setProductOpen(true)}
              className="w-full px-9 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>
        {productOpen && (
          <div className="absolute inset-x-3 top-full mt-1 z-30 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            {products.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => { setProductId(p.id); setProductQuery(''); setProductOpen(false); }}
                className={cn('w-full flex items-center gap-2 px-3 py-2 text-right text-sm hover:bg-indigo-50', p.id === productId && 'bg-indigo-50 text-indigo-700 font-medium')}
              >
                {p.thumbnail && <img src={p.thumbnail} alt="" className="w-7 h-7 rounded-md object-cover" />}
                <span className="truncate flex-1">{p.title}</span>
              </button>
            ))}
            {products.length === 0 && <p className="px-3 py-2 text-xs text-slate-400">محصولی یافت نشد</p>}
          </div>
        )}
      </div>

      {tab === 'edit' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-800">قالب کپشن</h3>
            <div className="flex flex-wrap gap-1.5">
              {variables.map((v) => (
                <button key={v.key} type="button" onClick={() => insertVar(v.key)} title={`${v.desc} — نمونه: ${v.sample}`} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-medium hover:bg-indigo-50 hover:text-indigo-700 transition-colors">
                  {`{{${v.key}}}`}
                </button>
              ))}
            </div>
            <textarea dir="rtl" rows={14} value={caption} onChange={(e) => setCaption(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:ring-2 focus:ring-indigo-200 leading-relaxed" />
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">طول: <b className={capColor}>{capLen}</b> / {captionLimit} {capNote}</span>
              {capLen > captionLimit && <span className="text-rose-600 font-bold">متن از حد مجاز تلگرام عبور کرده</span>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-slate-500">متن CTA</label>
                <input value={cta} onChange={(e) => setCta(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-500">parse_mode</label>
                <select value={parseMode} onChange={(e) => setParseMode(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
                  <option value="HTML">HTML</option>
                  <option value="MarkdownV2">MarkdownV2</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-500">send_mode</label>
                <select value={sendMode} onChange={(e) => setSendMode(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white">
                  <option value="auto">خودکار</option>
                  <option value="album">آلبوم</option>
                  <option value="single">تک‌عکس</option>
                  <option value="text">فقط متن</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-500">حداکثر تصاویر: {maxImages}</label>
                <input type="range" min={1} max={10} value={maxImages} onChange={(e) => setMaxImages(Number(e.target.value))} className="w-full" />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-slate-500">کوتاهی توضیح: {truncateDesc}</label>
                <input type="range" min={50} max={1000} step={50} value={truncateDesc} onChange={(e) => setTruncateDesc(Number(e.target.value))} className="w-full" />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" checked={hashtags} onChange={(e) => setHashtags(e.target.checked)} />
                هشتگ‌سازی
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleSave} disabled={saving} className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 disabled:opacity-60">
                <Save className="w-4 h-4" /> {saving ? 'در حال…' : 'ذخیره'}
              </button>
              <button type="button" onClick={() => doPreview()} className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 text-sm font-medium rounded-xl hover:bg-slate-50">
                <Eye className="w-4 h-4" /> پیش‌نمایش
              </button>
              <button type="button" onClick={handleTestSend} className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white text-sm font-medium rounded-xl hover:bg-emerald-700">
                <Send className="w-4 h-4" /> ارسال تست
              </button>
              <button type="button" onClick={handleReset} className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-rose-200 text-rose-600 text-sm font-medium rounded-xl hover:bg-rose-50">
                <RotateCcw className="w-4 h-4" /> بازگردانی
              </button>
            </div>
          </div>
          <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-5">
            <h3 className="text-sm font-bold text-slate-800 mb-3">
              پیش‌نمایش زنده {previewLoading && <span className="text-xs font-normal text-slate-400">…</span>}
            </h3>
            {preview ? (
              <div className="space-y-3">
                {/* برچسب plan */}
                <div className="flex items-center gap-2">
                  <span className="rounded-xl bg-indigo-50 px-3 py-2 text-xs text-indigo-700 font-medium">
                    {PLAN_LABEL[preview.sendPlan] || preview.sendPlan} | {preview.captionLength} کاراکتر
                  </span>
                  {preview.imageCount > 0 && (
                    <span className="rounded-xl bg-slate-100 px-2 py-1 text-[11px] text-slate-500">
                      {preview.imageCount} تصویر
                    </span>
                  )}
                </div>

                {/* ۱) عکس‌ها بالا */}
                {preview.images && preview.images.length > 0 && (
                  <div className="grid grid-cols-3 gap-1.5 rounded-2xl overflow-hidden bg-slate-100 p-1">
                    {preview.images.map((u: string, i: number) => (
                      <img key={i} src={u} alt="" className="w-full h-24 object-cover rounded-lg" />
                    ))}
                  </div>
                )}

                {/* F13.5 P2.5 — هشدار توضیحات کوتاه خالی */}
                {preview.shortDescription === undefined || preview.shortDescription === '' ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
                    ⚠️ توضیحات کوتاه این محصول خالی است
                  </div>
                ) : null}

                {/* ۲) متن + دکمه‌ها پایین، شبیه reply */}
                <div className="rounded-2xl bg-slate-100 p-4">
                  <div className="text-slate-600 text-sm whitespace-pre-wrap text-right leading-relaxed" dangerouslySetInnerHTML={{ __html: preview.renderedCaption }} />
                  {preview.inlineKeyboard && (
                    <div className="mt-3 space-y-1.5">
                      {preview.inlineKeyboard.map((row: any[], ri: number) => (
                        <div key={ri} className="flex gap-1.5 justify-end">
                          {row.map((b: any, bi: number) => (
                            <a key={bi} href={b.url} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs max-w-40 truncate">
                              {b.text}
                            </a>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {preview.warnings?.map((w: string, i: number) => (
                  <p key={i} className="text-xs text-amber-600">⚠ {w}</p>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-400">برای مشاهدهٔ پیش‌نمایش، قالب را تغییر دهید.</p>
            )}
          </div>
        </div>
      )}

      {tab === 'buttons' && (
        <div className="bg-white rounded-2xl card-shadow border border-slate-100 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800">دکمه‌ها</h3>
            <button type="button" onClick={addButton} className="inline-flex items-center gap-1 text-sm text-indigo-600 hover:text-indigo-700">
              <Plus className="w-4 h-4" /> افزودن دکمه
            </button>
          </div>
          {buttons.map((b, i) => (
            <div key={b.key} className="p-3 rounded-xl border border-slate-100 bg-slate-50 space-y-1.5">
              <div className="flex flex-wrap items-center gap-3">
                <input type="checkbox" checked={b.enabled} onChange={(e) => updateButton(i, { enabled: e.target.checked })} title="فعال/غیرفعال" />
                <input value={b.label} placeholder="متن دکمه" className={cn('px-3 py-1.5 rounded-lg border border-slate-200 text-sm w-40', !b.enabled && 'opacity-50')} onChange={(e) => updateButton(i, { label: e.target.value })} />
                <input value={b.url} placeholder="https://… یا tg://… یا {{product_url}}" dir="ltr" className={cn('px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono flex-1 min-w-40', !b.enabled && 'opacity-50')} onChange={(e) => updateButton(i, { url: e.target.value })} />
                <input type="number" min={1} value={b.row} className="w-14 px-2 py-1.5 rounded-lg border border-slate-200 text-sm" onChange={(e) => updateButton(i, { row: Number(e.target.value) })} />
                <div className="flex gap-1">
                  <button type="button" onClick={() => moveButton(i, -1)} className="p-1.5 rounded-lg hover:bg-slate-200"><ArrowUp className="w-4 h-4" /></button>
                  <button type="button" onClick={() => moveButton(i, 1)} className="p-1.5 rounded-lg hover:bg-slate-200"><ArrowDown className="w-4 h-4" /></button>
                  <button type="button" onClick={() => setButtons((arr) => arr.filter((_, xi) => xi !== i))} className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
              {b.enabled && b.error && (
                <p className="text-xs text-rose-600 pr-2">⚠ {b.error}</p>
              )}
            </div>
          ))}
          <button type="button" onClick={handleSave} disabled={saving || hasActiveButtonError} className="mt-2 inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed">
            <Save className="w-4 h-4" /> ذخیره دکمه‌ها
          </button>
        </div>
      )}

      {tab === 'posts' && (
        <div className="bg-white rounded-2xl card-shadow border border-slate-100 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs">
                <th className="px-4 py-3 text-right">محصول</th>
                <th className="px-4 py-3 text-right">وضعیت</th>
                <th className="px-4 py-3 text-right">message_id</th>
                <th className="px-4 py-3 text-right">زمان</th>
              </tr>
            </thead>
            <tbody>
              {posts.map((p, i) => (
                <tr key={i} className="border-t border-slate-50">
                  <td className="px-4 py-2.5">{p.product_id}</td>
                  <td className="px-4 py-2.5">
                    <span className={cn('px-2 py-0.5 rounded-full text-xs', p.status === 'sent' ? 'bg-emerald-50 text-emerald-700' : p.status === 'skipped' ? 'bg-slate-100 text-slate-600' : 'bg-rose-50 text-rose-600')}>
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-xs font-mono">{p.message_id || '—'}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-500">{p.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function TabBtn({ active, onClick, label, icon }: { active: boolean; onClick: () => void; label: string; icon: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cn('inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all', active ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50')}>
      {icon}{label}
    </button>
  );
}