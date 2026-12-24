import { useEffect, useMemo, useState } from "react"
import { listFaqs, createFaq, updateFaq, deleteFaq, bulkAction, type BulkAction, type KbFaq } from "../../lib/kb/kb-api"

const CATS: Record<string, { label: string; color: string }> = {
  skin: { label: "مشاوره پوست", color: "#ec4899" },
  hair: { label: "مشاوره مو", color: "#8b5cf6" },
  usage: { label: "نحوه مصرف", color: "#0ea5e9" },
  shipping: { label: "ارسال", color: "#f59e0b" },
  return: { label: "مرجوعی", color: "#ef4444" },
  payment: { label: "پرداخت", color: "#10b981" },
  general: { label: "عمومی", color: "#64748b" },
}
type Form = { id: string; question: string; answer: string; active: boolean; sort_order: number; category: string }
const EMPTY: Form = { id: "", question: "", answer: "", active: true, sort_order: 0, category: "general" }

const TEMPLATES: { category: string; question: string; answer: string }[] = [
  { category: "skin", question: "پوست من چرب است، چه شوینده‌ای مناسب است؟", answer: "برای پوست چرب، شوینده‌های ژلی و بدون روغن (Oil-free) حاوی سالیسیلیک اسید مناسب هستند. روزی دو بار استفاده کنید و بعد از آن یک آبرسان سبک بزنید. اگر جوش‌های التهابی زیادی دارید، حتماً با پزشک پوست مشورت کنید." },
  { category: "skin", question: "ضدآفتاب را هر چند ساعت باید تمدید کنم؟", answer: "ضدآفتاب را هر ۲ تا ۳ ساعت و همچنین بعد از تعریق زیاد یا شستشوی صورت تمدید کنید. حتی در روزهای ابری هم استفاده از ضدآفتاب لازم است." },
  { category: "hair", question: "برای موی خشک و آسیب‌دیده چه شامپویی پیشنهاد می‌کنید؟", answer: "شامپوهای بدون سولفات رطوبت طبیعی مو را حفظ می‌کنند و برای موی خشک و آسیب‌دیده مناسب‌اند. بعد از شامپو از نرم‌کننده استفاده کنید و حرارت سشوار را کم نگه دارید." },
  { category: "hair", question: "ریزش مو دارم، چه کار کنم؟", answer: "ریزش روزانه تا حدود ۱۰۰ تار طبیعی است. برای ریزش بیشتر، از شامپوهای ملایم و تقویت‌کننده استفاده کنید. اگر ریزش ناگهانی یا شدید است، حتماً به پزشک مراجعه کنید." },
  { category: "shipping", question: "سفارش من چه زمانی به دستم می‌رسد؟", answer: "سفارش‌ها در تهران ظرف [۱ تا ۲] روز کاری و در سایر شهرها ظرف [۲ تا ۵] روز کاری تحویل داده می‌شوند. کد رهگیری پس از ارسال برای شما پیامک می‌شود." },
  { category: "return", question: "شرایط مرجوعی کالا چیست؟", answer: "تا [۷] روز پس از تحویل، کالا در صورتی که پلمب آن باز نشده باشد قابل مرجوعی است. برای ثبت درخواست مرجوعی با پشتیبانی تماس بگیرید." },
  { category: "payment", question: "چه روش‌های پرداختی دارید؟", answer: "پرداخت آنلاین از طریق [نام درگاه‌ها] امکان‌پذیر است. [در صورت وجود: پرداخت در محل فقط برای تهران فعال است.]" },
  { category: "general", question: "آیا محصولات آتیکو مارکت اصل هستند؟", answer: "بله. تمام محصولات آتیکو مارکت اصل هستند و مستقیماً از نمایندگی‌های رسمی تأمین می‌شوند." },
]

const CSS = `
.kbf{padding:20px;max-width:1200px;font-family:inherit;color:#0f172a}
.kbf *{box-sizing:border-box}
.kbf-head{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:16px}
.kbf-title{font-size:20px;font-weight:700;margin:0}
.kbf-sub{color:#64748b;font-size:13px;margin-top:4px}
.kbf-btn{border:none;border-radius:10px;padding:9px 16px;font-size:14px;cursor:pointer;font-family:inherit;transition:.15s}
.kbf-primary{background:linear-gradient(135deg,#7c3aed,#6366f1);color:#fff;box-shadow:0 4px 14px rgba(99,102,241,.3)}
.kbf-primary:hover{transform:translateY(-1px)}
.kbf-primary:disabled{opacity:.6;cursor:wait}
.kbf-ghost{background:#f1f5f9;color:#334155}
.kbf-ghost:hover{background:#e2e8f0}
.kbf-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:16px}
.kbf-stat{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px}
.kbf-stat b{font-size:22px;display:block}
.kbf-stat span{color:#64748b;font-size:12px}
.kbf-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:12px}
.kbf-search{flex:1;min-width:220px;padding:10px 14px;border:1px solid #e2e8f0;border-radius:10px;font-size:14px;font-family:inherit;outline:none}
.kbf-search:focus,.kbf-in:focus{border-color:#7c3aed;box-shadow:0 0 0 3px rgba(124,58,237,.12)}
.kbf-pills{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px}
.kbf-pill{border:1px solid #e2e8f0;background:#fff;border-radius:999px;padding:5px 12px;font-size:12px;cursor:pointer;font-family:inherit;color:#475569}
.kbf-pill.on{background:#7c3aed;color:#fff;border-color:#7c3aed}
.kbf-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
.kbf-card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:10px;transition:.15s}
.kbf-card:hover{box-shadow:0 8px 24px rgba(15,23,42,.08);border-color:#c7d2fe}
.kbf-card.off{opacity:.6}
.kbf-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.kbf-badge{font-size:11px;padding:3px 9px;border-radius:999px;font-weight:600}
.kbf-q{font-weight:700;font-size:15px;line-height:1.6;margin:0}
.kbf-a{color:#475569;font-size:13px;line-height:1.8;margin:0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-wrap}
.kbf-foot{display:flex;align-items:center;justify-content:space-between;border-top:1px dashed #e2e8f0;padding-top:10px;margin-top:auto;font-size:12px;color:#94a3b8}
.kbf-sw{width:38px;height:22px;border-radius:999px;background:#cbd5e1;position:relative;cursor:pointer;border:none;transition:.2s;flex-shrink:0}
.kbf-sw::after{content:"";position:absolute;top:3px;right:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:.2s}
.kbf-sw.on{background:#10b981}
.kbf-sw.on::after{right:19px}
.kbf-link{background:none;border:none;color:#7c3aed;cursor:pointer;font-size:13px;font-family:inherit;padding:0}
.kbf-empty{text-align:center;padding:32px 16px;background:#fff;border:1px dashed #cbd5e1;border-radius:14px}
.kbf-tpls{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;margin-top:16px;text-align:right}
.kbf-tpl{background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px;cursor:pointer;font-size:13px;font-family:inherit;text-align:right}
.kbf-tpl:hover{border-color:#7c3aed;background:#faf5ff}
.kbf-alert{background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;border-radius:10px;padding:10px 14px;margin-bottom:12px;font-size:13px}
.kbf-skel{height:150px;border-radius:14px;background:linear-gradient(90deg,#f1f5f9,#e2e8f0,#f1f5f9);background-size:200% 100%;animation:kbfs 1.2s infinite}
@keyframes kbfs{to{background-position:-200% 0}}
.kbf-ov{position:fixed;inset:0;background:rgba(15,23,42,.4);z-index:1000;animation:kbff .2s}
.kbf-dr{position:fixed;top:0;bottom:0;left:0;width:min(520px,100vw);background:#fff;z-index:1001;display:flex;flex-direction:column;box-shadow:8px 0 30px rgba(0,0,0,.15);animation:kbfd .25s ease-out}
@keyframes kbff{from{opacity:0}}
@keyframes kbfd{from{transform:translateX(-100%)}}
.kbf-drh{padding:16px 20px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center}
.kbf-drb{padding:20px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:14px}
.kbf-drf{padding:14px 20px;border-top:1px solid #e2e8f0;display:flex;gap:8px;justify-content:flex-start}
.kbf-lbl{font-size:13px;font-weight:600;color:#334155;display:flex;flex-direction:column;gap:6px}
.kbf-in{width:100%;padding:10px 12px;border:1px solid #e2e8f0;border-radius:10px;font-size:14px;font-family:inherit;outline:none;background:#fff}
.kbf-hint{font-size:11px;color:#94a3b8;font-weight:400}
.kbf-prev{background:#f8fafc;border-radius:12px;padding:14px;border:1px solid #e2e8f0}
.kbf-bub{padding:10px 14px;border-radius:14px;font-size:13px;line-height:1.8;max-width:90%;white-space:pre-wrap;margin-bottom:8px}
.kbf-bub.u{background:#7c3aed;color:#fff;margin-right:auto;border-bottom-left-radius:4px}
.kbf-bub.b{background:#fff;border:1px solid #e2e8f0;border-bottom-right-radius:4px}
.kbf-toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#0f172a;color:#fff;padding:10px 20px;border-radius:10px;font-size:13px;z-index:1100;animation:kbff .2s}
@media(max-width:640px){.kbf{padding:12px}.kbf-stats{gap:8px}.kbf-stat{padding:10px}.kbf-stat b{font-size:18px}.kbf-grid{grid-template-columns:1fr}}
.kbf-cb{width:18px;height:18px;cursor:pointer}
.kbf-del{background:#fee2e2;color:#b91c1c;border:1px solid #fecaca;border-radius:8px;padding:6px 10px;font-size:13px;cursor:pointer}
.kbf-del:hover{background:#fecaca}
.kbf-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;border:1px solid #e2e8f0;background:#f8fafc;border-radius:12px;padding:10px 14px;margin:12px 0 8px 0}
.kbf-toolbar-top{display:flex}
.kbf-toolbar-bottom{display:none;flex-direction:column;align-items:stretch;width:100%}
.kbf-count{font-size:13px;color:#334155;font-weight:600}
.kbf-alert{background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;padding:10px 12px;border-radius:10px;margin:10px 0;font-size:13px}
.kbf-alert button{margin-left:8px;background:transparent;border:none;color:#b91c1c;cursor:pointer;font-weight:700}
@media(max-width:640px){.kbf-toolbar-top{display:none}.kbf-toolbar-bottom{display:flex}}

`

const norm = (s: string) => s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\u200c/g, " ").toLowerCase()

export default function KbFaqManager() {
  const [items, setItems] = useState<KbFaq[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [q, setQ] = useState("")
  const [status, setStatus] = useState<"all" | "on" | "off">("all")
  const [cat, setCat] = useState("all")
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<Form>({ ...EMPTY })

  const msg = (e: any) => e?.message || "خطا در ارتباط با سرور"
  const load = async () => {
    setLoading(true); setError(null)
    try { setItems(await listFaqs()) } catch (e) { setError(msg(e)) } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2500)
    return () => clearTimeout(t)
  }, [toast])
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false) }
    window.addEventListener("keydown", h)
    return () => window.removeEventListener("keydown", h)
  }, [])

  const shown = useMemo(() => {
    const nq = norm(q.trim())
    return items.filter(f =>
      (status === "all" || (status === "on") === f.active) &&
      (cat === "all" || (f.category || "general") === cat) &&
      (!nq || norm(f.question + " " + f.answer).includes(nq)))
  }, [items, q, status, cat])
  const activeCount = items.filter(f => f.active).length

  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [confirm, setConfirm] = useState<{ ids: string[] } | null>(null)
  const [bulkLoading, setBulkLoading] = useState(false)
  const [bulkError, setBulkError] = useState<string | null>(null)

  const toggleSelect = (id: string, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }
  const selectAll = () => {
    setSelected(new Set(shown.map((f) => f.id)))
    setBulkError(null)
  }
  const clearSelection = () => {
    setSelected(new Set())
    setBulkError(null)
  }
  const runBulk = async (action: BulkAction) => {
    const ids = Array.from(selected)
    if (!ids.length) return
    if (action === "delete") { setConfirm({ ids }); return }
    setBulkError(null)
    setBulkLoading(true)
    try {
      await bulkAction(action, ids)
      setToast(`${ids.length} مورد به‌روزرسانی شد ✓`)
      await load()
      clearSelection()
    } catch (e) { setBulkError(msg(e)) }
    finally { setBulkLoading(false) }
  }
  const runConfirmDelete = async () => {
    if (!confirm) return
    setBulkLoading(true)
    try {
      await bulkAction("delete", confirm.ids)
      setToast(`${confirm.ids.length} مورد حذف شد ✓`)
      await load()
      clearSelection()
      setConfirm(null)
    } catch (e) { setBulkError(msg(e)) }
    finally { setBulkLoading(false) }
  }

  const openForm = (t?: Partial<Form>) => { setForm({ ...EMPTY, ...t }); setError(null); setOpen(true) }
  const openEdit = (f: KbFaq) => openForm({ id: f.id, question: f.question, answer: f.answer, active: f.active, sort_order: f.sort_order, category: f.category || "general" })

  const save = async () => {
    if (!form.question.trim() || !form.answer.trim()) { setError("سؤال و پاسخ الزامی است"); return }
    setSaving(true); setError(null)
    const data = { question: form.question, answer: form.answer, active: form.active, sort_order: Number(form.sort_order) || 0, category: form.category }
    try {
      if (form.id) await updateFaq(form.id, data); else await createFaq(data)
      setOpen(false); setToast(form.id ? "تغییرات ذخیره شد ✓" : "FAQ جدید اضافه شد ✓"); await load()
    } catch (e) { setError(msg(e)) } finally { setSaving(false) }
  }
  const toggle = async (f: KbFaq) => {
    setItems(p => p.map(x => x.id === f.id ? { ...x, active: !x.active } : x))
    try { await updateFaq(f.id, { active: !f.active }); await load(); setToast(!f.active ? "فعال شد" : "غیرفعال شد") }
    catch (e) { setError(msg(e)); load() }
  }
  const badge = (c?: string) => { const m = CATS[c || "general"] || CATS.general; return <span className="kbf-badge" style={{ background: m.color + "1a", color: m.color }}>{m.label}</span> }

  return (
    <div dir="rtl" className="kbf">
      <style>{CSS}</style>
      <div className="kbf-head">
        <div>
          <h2 className="kbf-title">پایگاه دانش مشاور هوشمند</h2>
          <div className="kbf-sub">پرسش‌وپاسخ‌هایی که دستیار هوشمند آتیکو در گفتگو با مشتری استفاده می‌کند</div>
        </div>
        <button className="kbf-btn kbf-primary" onClick={() => openForm()}>+ پرسش جدید</button>
        {items.length > 0 && (
          <button className="kbf-btn kbf-ghost" onClick={selectAll} disabled={selected.size === items.length || !shown.length}>
            {selected.size === items.length ? "لغو انتخاب همه" : "انتخاب همه"}
          </button>
        )}
      </div>

      <div className="kbf-stats">
        <div className="kbf-stat"><b>{items.length}</b><span>کل پرسش‌ها</span></div>
        <div className="kbf-stat"><b style={{ color: "#10b981" }}>{activeCount}</b><span>فعال</span></div>
        <div className="kbf-stat"><b style={{ color: "#94a3b8" }}>{items.length - activeCount}</b><span>غیرفعال</span></div>
      </div>

      {error && !open && <div className="kbf-alert" role="alert">{error} <button className="kbf-link" onClick={load}>تلاش دوباره</button></div>}
      {bulkError && <div className="kbf-alert" role="alert">{bulkError} <button className="kbf-link" onClick={() => setBulkError(null)}>×</button></div>}

      <div className="kbf-bar">
        <input className="kbf-search" placeholder="🔍 جست‌وجو در سؤال و پاسخ..." value={q} onChange={e => setQ(e.target.value)} />
        {(["all", "on", "off"] as const).map(s => (
          <button key={s} className={"kbf-pill" + (status === s ? " on" : "")} onClick={() => setStatus(s)}>
            {s === "all" ? "همه" : s === "on" ? "فعال" : "غیرفعال"}
          </button>
        ))}
      </div>
      <div className="kbf-pills">
        <button className={"kbf-pill" + (cat === "all" ? " on" : "")} onClick={() => setCat("all")}>همه دسته‌ها</button>
        {Object.entries(CATS).map(([k, v]) => (
          <button key={k} className={"kbf-pill" + (cat === k ? " on" : "")} onClick={() => setCat(k)}>{v.label}</button>
        ))}
      </div>

      {selected.size > 0 && (
        <div className="kbf-toolbar kbf-toolbar-top">
          <span className="kbf-count">{selected.size} مورد انتخاب شده</span>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button className="kbf-btn kbf-ghost" onClick={() => runBulk("activate")} disabled={bulkLoading}>فعال‌سازی</button>
            <button className="kbf-btn kbf-ghost" onClick={() => runBulk("deactivate")} disabled={bulkLoading}>غیرفعال‌سازی</button>
            <button className="kbf-btn kbf-del" onClick={() => runBulk("delete")} disabled={bulkLoading}>حذف</button>
            <button className="kbf-btn kbf-ghost" onClick={clearSelection} disabled={bulkLoading}>لغو انتخاب</button>
          </div>
        </div>
      )}
      {loading ? (
        <div className="kbf-grid">{[1, 2, 3].map(i => <div key={i} className="kbf-skel" />)}</div>
      ) : shown.length === 0 ? (
        <div className="kbf-empty">
          <div style={{ fontSize: 36 }}>💡</div>
          <b>{items.length === 0 ? "هنوز پرسشی ثبت نشده" : "نتیجه‌ای پیدا نشد"}</b>
          <div className="kbf-sub">با یکی از نمونه‌های آماده شروع کنید و متن را مطابق قوانین آتیکو ویرایش کنید</div>
          <div className="kbf-tpls">
            {TEMPLATES.map((t, i) => (
              <button key={i} className="kbf-tpl" onClick={() => openForm({ ...t })}>{badge(t.category)}<div style={{ marginTop: 6 }}>{t.question}</div></button>
            ))}
          </div>
        </div>
      ) : (
        <div className="kbf-grid">
          {shown.map(f => (
            <div key={f.id} className={"kbf-card" + (f.active ? "" : " off")}>
              <div className="kbf-row"><input type="checkbox" className="kbf-cb" checked={selected.has(f.id)} onChange={(e) => toggleSelect(f.id, e.target.checked)} aria-label="انتخاب" />{badge(f.category)}<button className={"kbf-sw" + (f.active ? " on" : "")} onClick={() => toggle(f)} title={f.active ? "غیرفعال کن" : "فعال کن"} aria-label="toggle" /><button className="kbf-del" onClick={(e) => { e.stopPropagation(); setConfirm({ ids: [f.id] }) }} title="حذف">🗑️</button></div>
              <p className="kbf-q">{f.question}</p>
              <p className="kbf-a">{f.answer}</p>
              <div className="kbf-foot"><span>ترتیب: {f.sort_order}</span><button className="kbf-link" onClick={() => openEdit(f)}>✏️ ویرایش</button></div>
            </div>
          ))}
        </div>
      )}

      {selected.size > 0 && (
        <div className="kbf-toolbar kbf-toolbar-bottom">
          <span className="kbf-count">{selected.size} مورد انتخاب شده</span>
          <button className="kbf-btn kbf-ghost" onClick={() => runBulk("activate")} disabled={bulkLoading}>فعال‌سازی</button>
          <button className="kbf-btn kbf-ghost" onClick={() => runBulk("deactivate")} disabled={bulkLoading}>غیرفعال‌سازی</button>
          <button className="kbf-btn kbf-del" onClick={() => runBulk("delete")} disabled={bulkLoading}>حذف</button>
          <button className="kbf-btn kbf-ghost" onClick={clearSelection} disabled={bulkLoading}>لغو انتخاب</button>
        </div>
      )}

      {confirm && (
        <>
          <div className="kbf-ov" onClick={() => setConfirm(null)} />
          <div className="kbf-dr" style={{ width: "min(340px, 92vw)" }}>
            <div className="kbf-drh"><b>تأیید حذف</b><button className="kbf-btn kbf-ghost" onClick={() => setConfirm(null)}>✕</button></div>
            <div className="kbf-drb" style={{ padding: 24, textAlign: "center" }}>
              <p>آیا از حذف <b>{confirm.ids.length}</b> مورد انتخاب شده مطمئن هستید؟</p>
              <p style={{ color: "#94a3b8", fontSize: 12, marginTop: 6 }}>این عملیات قابل بازگشت نیست.</p>
            </div>
            <div className="kbf-drf">
              <button className="kbf-btn kbf-ghost" onClick={() => setConfirm(null)}>لغو</button>
              <button className="kbf-btn kbf-del" onClick={runConfirmDelete} disabled={bulkLoading}>بله، حذف شود</button>
            </div>
          </div>
        </>
      )}

      {items.length > 0 && !loading && (
        <details style={{ marginTop: 20 }}>
          <summary style={{ cursor: "pointer", color: "#7c3aed", fontSize: 13 }}>📋 نمونه‌های آماده برای افزودن سریع</summary>
          <div className="kbf-tpls">
            {TEMPLATES.map((t, i) => (
              <button key={i} className="kbf-tpl" onClick={() => openForm({ ...t })}>{badge(t.category)}<div style={{ marginTop: 6 }}>{t.question}</div></button>
            ))}
          </div>
        </details>
      )}

      {open && (
        <>
          <div className="kbf-ov" onClick={() => setOpen(false)} />
          <div className="kbf-dr" dir="rtl">
            <div className="kbf-drh">
              <b>{form.id ? "ویرایش پرسش" : "پرسش جدید"}</b>
              <button className="kbf-btn kbf-ghost" onClick={() => setOpen(false)}>✕</button>
            </div>
            <div className="kbf-drb">
              {error && <div className="kbf-alert">{error}</div>}
              <label className="kbf-lbl">دسته‌بندی
                <select className="kbf-in" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                  {Object.entries(CATS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </label>
              <label className="kbf-lbl">سؤال مشتری <span className="kbf-hint">همان‌طور که مشتری می‌پرسد بنویسید</span>
                <input className="kbf-in" value={form.question} placeholder="مثلاً: پوستم چرب است، چه شوینده‌ای مناسب است؟" onChange={e => setForm({ ...form, question: e.target.value })} />
              </label>
              <label className="kbf-lbl">پاسخ <span className="kbf-hint">{form.answer.length} / 5000 · متن داخل [ ] را با اطلاعات واقعی جایگزین کنید</span>
                <textarea className="kbf-in" style={{ minHeight: 150, resize: "vertical", lineHeight: 1.8 }} value={form.answer} placeholder="پاسخ دقیق و کاربردی..." onChange={e => setForm({ ...form, answer: e.target.value })} />
              </label>
              <div className="kbf-row">
                <label className="kbf-lbl" style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <button type="button" className={"kbf-sw" + (form.active ? " on" : "")} onClick={() => setForm({ ...form, active: !form.active })} aria-label="active" />
                  {form.active ? "فعال (مشاور از آن استفاده می‌کند)" : "پیش‌نویس"}
                </label>
                <label className="kbf-lbl" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>ترتیب
                  <input type="number" className="kbf-in" style={{ width: 80 }} value={form.sort_order} onChange={e => setForm({ ...form, sort_order: Number(e.target.value) })} />
                </label>
              </div>
              <div className="kbf-lbl">پیش‌نمایش در چت
                <div className="kbf-prev">
                  <div className="kbf-bub u">{form.question || "سؤال مشتری..."}</div>
                  <div className="kbf-bub b">{form.answer || "پاسخ مشاور..."}</div>
                </div>
              </div>
            </div>
            <div className="kbf-drf">
              <button className="kbf-btn kbf-primary" onClick={save} disabled={saving}>{saving ? "در حال ذخیره..." : "ذخیره"}</button>
              <button className="kbf-btn kbf-ghost" onClick={() => setOpen(false)}>انصراف</button>
            </div>
          </div>
        </>
      )}
      {toast && <div className="kbf-toast">{toast}</div>}
    </div>
  )
}
