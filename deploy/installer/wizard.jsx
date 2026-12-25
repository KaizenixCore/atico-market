import React, { useEffect, useId, useRef, useState } from "react"
import { createRoot } from "react-dom/client"

const STEPS = [
  { key: "preflight", label: "بررسی سیستم", hint: "پیش‌نیازها و پورت‌ها" },
  { key: "copy-source", label: "آماده‌سازی فایل‌ها", hint: "کپی سورس" },
  { key: "npm-install", label: "نصب وابستگی‌ها", hint: "npm install" },
  { key: "database", label: "بازیابی کاتالوگ دمو", hint: "PostgreSQL" },
  { key: "env", label: "تنظیمات فروشگاه", hint: "فایل‌های محیط" },
  { key: "build-backend", label: "ساخت بک‌اند", hint: "Medusa build" },
  { key: "build-storefront", label: "ساخت فروشگاه", hint: "Next.js build" },
  { key: "build-admin", label: "ساخت پنل مدیریت", hint: "Vite build" },
  { key: "admin-user", label: "ساخت حساب مدیر", hint: "ورود به پنل" },
  { key: "start-services", label: "راه‌اندازی سرویس‌ها", hint: "127.0.0.1" },
  { key: "domain", label: "راه‌اندازی دامنه", hint: "وب‌سرور و HTTPS" },
  { key: "verify", label: "بررسی نهایی", hint: "سلامت سرویس‌ها" },
]
const STATUS_FA = { pending: "در انتظار", running: "در حال اجرا", done: "انجام شد", failed: "خطا" }

const Svg = ({ children, size = 18, className, strokeWidth = 1.8 }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
)
const IconBag = (p) => <Svg {...p}><path d="M6 8h12l1 12H5L6 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></Svg>
const IconLayout = (p) => <Svg {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M10 9v11" /></Svg>
const IconCard = (p) => <Svg {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></Svg>
const IconDb = (p) => <Svg {...p}><ellipse cx="12" cy="5" rx="7" ry="3" /><path d="M5 5v6c0 1.7 3.1 3 7 3s7-1.3 7-3V5" /><path d="M5 11v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" /></Svg>
const IconStore = (p) => <Svg {...p}><path d="M4 9 5.5 4h13L20 9" /><path d="M4 9a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0" /><path d="M5 11v9h14v-9" /><path d="M9 20v-5h6v5" /></Svg>
const IconGlobe = (p) => <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c2.8 2.5 4.2 5.5 4.2 9s-1.4 6.5-4.2 9c-2.8-2.5-4.2-5.5-4.2-9S9.2 5.5 12 3Z" /></Svg>
const IconServer = (p) => <Svg {...p}><rect x="4" y="4" width="16" height="7" rx="2" /><rect x="4" y="13" width="16" height="7" rx="2" /><path d="M8 7.5h.01M8 16.5h.01" /></Svg>
const IconCheck = (p) => <Svg {...p} strokeWidth={2.4}><path d="m5 12.5 4.5 4.5L19 7.5" /></Svg>
const IconX = (p) => <Svg {...p} strokeWidth={2.4}><path d="M6 6l12 12M18 6 6 18" /></Svg>
const IconArrowLeft = (p) => <Svg {...p}><path d="M19 12H5" /><path d="m11 6-6 6 6 6" /></Svg>
const IconChevron = (p) => <Svg {...p}><path d="m6 9 6 6 6-6" /></Svg>
const IconMail = (p) => <Svg {...p}><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></Svg>
const IconLock = (p) => <Svg {...p}><rect x="5" y="10" width="14" height="10" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></Svg>
const IconEye = (p) => <Svg {...p}><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.5" /></Svg>
const IconEyeOff = (p) => <Svg {...p}><path d="M4 4l16 16" /><path d="M9.9 5.2A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4" /><path d="M6.5 6.8C3.6 8.7 2 12 2 12s3.5 7 10 7c1.4 0 2.7-.3 3.9-.8" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></Svg>
const IconSettings = (p) => <Svg {...p}><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.5-2.4 1a7 7 0 0 0-1.7-1L14.5 3h-4l-.4 2.5a7 7 0 0 0-1.7 1l-2.4-1-2 3.5 2 1.5a7 7 0 0 0 0 2l-2 1.5 2 3.5 2.4-1a7 7 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7 7 0 0 0 1.7-1l2.4 1 2-3.5-2-1.5c.1-.3.1-.7.1-1Z" /></Svg>
const IconLink = (p) => <Svg {...p}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></Svg>
const IconExternal = (p) => <Svg {...p}><path d="M14 4h6v6" /><path d="M20 4 10 14" /><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" /></Svg>
const IconRefresh = (p) => <Svg {...p}><path d="M20 11a8 8 0 0 0-14.7-4L4 9" /><path d="M4 4v5h5" /><path d="M4 13a8 8 0 0 0 14.7 4L20 15" /><path d="M20 20v-5h-5" /></Svg>
const IconTerminal = (p) => <Svg {...p}><path d="m5 7 5 5-5 5" /><path d="M12 17h7" /></Svg>

function sessionToken() {
  if (location.hash.length > 1) return location.hash.slice(1)
  try { return sessionStorage.getItem("atico-installer") || "" } catch { return "" }
}

const ERR_FA = [
  [/Node\.js >=20\.9 required.*/i, "نسخهٔ Node.js باید ۲۰٫۹ یا جدیدتر باشد"],
  [/npm not found/i, "npm روی سیستم نصب نیست"],
  [/psql not found/i, "PostgreSQL (psql) روی سیستم نصب نیست"],
  [/pg_dump not found/i, "ابزار pg_dump روی سیستم نصب نیست"],
  [/Not enough free disk space.*/i, "فضای خالی دیسک کافی نیست (حداقل ۲ گیگابایت لازم است)"],
  [/Source root missing.*/i, "پوشهٔ سورس پروژه پیدا نشد"],
  [/Seed DB dump missing.*/i, "فایل دمو (demo.sql.gz) پیدا نشد"],
  [/nginx not found/i, "وب‌سرور nginx نصب نیست"],
  [/certbot not found/i, "ابزار certbot برای HTTPS نصب نیست"],
]
function translateError(text) {
  const s = String(text || "")
  for (const [re, fa] of ERR_FA) if (re.test(s)) return fa
  return s
}

async function apiRaw(endpoint, body) {
  let response
  try {
    response = await fetch("/api/" + endpoint, {
      method: body !== undefined ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "X-Atico-Session": sessionToken() },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new Error("ارتباط با نصاب برقرار نشد. صفحه را دوباره باز کن.")
  }
  let data = {}
  try { data = await response.json() } catch {}
  if (!response.ok) {
    if (response.status === 403) throw new Error("نشست نصاب معتبر نیست. لینک کامل را از ترمینال باز کن.")
    return { ok: false, data }
  }
  return { ok: data.ok !== false, data }
}
async function api(endpoint, body) {
  const r = await apiRaw(endpoint, body)
  if (!r.ok) {
    const list = Array.isArray(r.data?.errors) ? r.data.errors.map(translateError).join(" • ") : ""
    throw new Error(r.data?.error ? translateError(r.data.error) : list || "درخواست انجام نشد")
  }
  return r.data
}

function passwordScore(p = "") {
  if (!p) return 0
  let s = 0
  if (p.length >= 14) s += 1; else if (p.length >= 10) s += 0.5
  if (p.length >= 18) s += 1
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s += 1
  if (/\d/.test(p)) s += 1
  if (/[^A-Za-z0-9]/.test(p)) s += 1
  return Math.max(0, Math.min(4, Math.round(s)))
}
const SCORE_META = [
  { label: "خیلی ضعیف", color: "#f87171", w: "10%" },
  { label: "ضعیف", color: "#fb923c", w: "32%" },
  { label: "متوسط", color: "#fbbf24", w: "56%" },
  { label: "خوب", color: "#4ade80", w: "80%" },
  { label: "قوی", color: "#34d399", w: "100%" },
]

const fa = (n) => Number(n).toLocaleString("fa-IR")
const cleanDomain = (v) => String(v || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "")
const isValidHost = (h) => /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(h) || /^(\d{1,3}\.){3}\d{1,3}$/.test(h)
const siteUrlOf = (c) => {
  const d = cleanDomain(c.domain)
  if (d) return `${c.https ? "https" : "http"}://${d}`
  return String(c.siteUrl || "").replace(/\/+$/, "")
}
const adminUrlOf = (c) => {
  const d = cleanDomain(c.adminDomain || c.domain)
  if (d) return `${c.https ? "https" : "http"}://${d}/atico-secure-2026`
  return String(c.adminUrl || "").replace(/\/+$/, "")
}

function validateCfg(c) {
  const e = {}
  const name = String(c.storeName || "").trim()
  if (name.length < 2 || name.length > 80) e.storeName = "نام فروشگاه را بین ۲ تا ۸۰ نویسه وارد کن"
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(String(c.adminEmail || ""))) e.adminEmail = "یک ایمیل معتبر وارد کن"
  const pw = String(c.adminPass || "")
  if (pw.length < 14) e.adminPass = "رمز باید حداقل ۱۴ نویسه باشد"
  else if (pw.length > 128) e.adminPass = "رمز نباید بیشتر از ۱۲۸ نویسه باشد"
  const d = cleanDomain(c.domain)
  if (c.domain && c.domain.length > 0 && !isValidHost(d)) e.domain = "دامنه معتبر وارد کن؛ مثلاً arman.atico.com"
  const adminDomain = cleanDomain(c.adminDomain)
  if (adminDomain && (!d || !isValidHost(adminDomain) || /^(\d{1,3}\.){3}\d{1,3}$/.test(adminDomain))) {
    e.adminDomain = "دامنهٔ پنل مدیریت را به شکل panel.example.com وارد کن"
  }
  if (!d) {
    for (const [k, label] of [["siteUrl", "آدرس فروشگاه"], ["backendUrl", "آدرس API"], ["adminUrl", "آدرس پنل"]]) {
      if (!/^https?:\/\/[^\s\\$#]+$/i.test(String(c[k] || ""))) e[k] = `${label} باید با http:// یا https:// شروع شود`
    }
  }
  return e
}

function Field({ label, icon, error, eye, full, children }) {
  const id = useId()
  return (
    <div className={"field" + (full ? " full" : "")}>
      <label htmlFor={id}>{label}</label>
      <div className={"input-wrap" + (icon ? " has-icon" : "") + (eye ? " has-eye" : "")}>
        {icon}
        {React.Children.map(children, child => child.type === "input"
          ? React.cloneElement(child, { id, "aria-invalid": !!error, "aria-describedby": error ? id + "-error" : undefined })
          : child)}
      </div>
      {error ? <span className="err" id={id + "-error"}>{error}</span> : null}
    </div>
  )
}

function Stepper({ index }) {
  const items = ["آماده‌سازی", "مشخصات", "بررسی", "نصب"]
  return (
    <nav className="glass stepper" aria-label="مراحل نصب">
      {items.map((label, i) => (
        <div key={label} aria-current={i === index ? "step" : undefined} className={"stp" + (i === index ? " active" : "") + (i < index ? " done" : "")}>
          <span className="num">{i < index ? <IconCheck size={13} /> : fa(i + 1)}</span>
          <span className="stp-label">{label}</span>
        </div>
      ))}
    </nav>
  )
}

const FEATURES = [
  { icon: IconLayout, title: "صفحه‌ساز بلوکی", description: "چیدمان ویترین، بنرها و صفحات را از پنل ویرایش و منتشر کن." },
  { icon: IconStore, title: "مدیریت فروش", description: "محصولات، موجودی، سفارش‌ها و روش‌های ارسال را یک‌جا مدیریت کن." },
  { icon: IconCard, title: "اتصال به سرویس‌ها", description: "زرین‌پال، پیامک، تلگرام و فید قیمت ترب را به فروشگاه وصل کن." },
]

function Welcome({ info, error, onStart, withDomain, setWithDomain }) {
  return (
    <>
      <section className="hero" aria-labelledby="welcome-title">
        <div className="hero-copy">
          <div className="eyebrow"><IconBag size={18} /> راه‌اندازی فروشگاه</div>
          <h1 className="title" id="welcome-title">فروشگاه خودت،<br />روی <em>سرور خودت.</em></h1>
          <p className="lead">از همین صفحه، وابستگی‌های سیستم را آماده کن و ویترین و پنل مدیریت فارسی فروشگاه را راه بینداز.</p>
          {info?.allowDomainSetup && !info.publicDocker && info.preparation.state !== "ready" ? (
            <label className="check-line prepare-option">
              <input type="checkbox" checked={withDomain} onChange={event => setWithDomain(event.target.checked)} />
              آماده‌سازی دامنه و HTTPS
            </label>
          ) : null}
          <button type="button" className="btn btn-primary btn-lg" onClick={onStart} disabled={!info}>
            {!info ? "در حال اتصال به نصاب…" : info.preparation.state === "ready" ? "تنظیم مشخصات فروشگاه" : "بررسی و آماده‌سازی سیستم"} <IconArrowLeft size={18} />
          </button>
          {error ? <p className="welcome-status err" role="alert">{error}</p> : info ? (
            <p className="welcome-status"><IconCheck size={16} />{info.seedAvailable ? "کاتالوگ نمونه، همراه با عکس محصولات" : "راه‌اندازی با کاتالوگ خالی"}</p>
          ) : null}
        </div>
        <figure className="hero-photo">
          <div className="hero-frame">
            <img src="/assets/installer-storefront.webp" alt="نمای واقعی ویترین نمونهٔ آتیکو مارکت با جست‌وجو، دسته‌بندی و محصولات" fetchPriority="high" />
          </div>
          <figcaption><IconStore size={17} /> نمای ویترین نمونهٔ آتیکو مارکت</figcaption>
        </figure>
      </section>
      <section className="features" aria-label="قابلیت‌های فروشگاه">
        {FEATURES.map(({ icon: Icon, title, description }) => (
          <div className="feat" key={title}>
            <div className="feat-ic"><Icon size={23} /></div>
            <div><h2>{title}</h2><p>{description}</p></div>
          </div>
        ))}
      </section>
    </>
  )
}

function Wizard() {
  const [info, setInfo] = useState(null)
  const [config, setConfig] = useState(null)
  const [screen, setScreen] = useState("welcome")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [dnsKey, setDnsKey] = useState("")
  const [originIp, setOriginIp] = useState("")
  const [domainNote, setDomainNote] = useState(null)
  const [preflight, setPreflight] = useState(null)
  const [job, setJob] = useState({ steps: [], running: false, result: null, log: [] })
  const [touched, setTouched] = useState({})
  const [attempted, setAttempted] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [useDomain, setUseDomain] = useState(false)
  const [withDomain, setWithDomain] = useState(false)
  const [closed, setClosed] = useState(false)
  const [preparation, setPreparation] = useState({ state: "idle", log: [] })
  const logRef = useRef(null)
  const prepareLogRef = useRef(null)

  useEffect(() => {
    if (location.hash.length > 1) {
      try {
        sessionStorage.setItem("atico-installer", location.hash.slice(1))
        history.replaceState(null, "", location.pathname)
      } catch {
        // Keep the fragment available when storage is disabled.
      }
    }
    let alive = true
    Promise.all([api("info"), api("progress")])
      .then(([inf, cur]) => {
        if (!alive) return
        setInfo(inf)
        setOriginIp(inf.originIp || "")
        setPreparation(inf.preparation)
        setConfig({ domain: "", https: false, storeName: "آتیکو مارکت", ...(inf.defaults || {}) })
        const j = cur || { steps: [], running: false, result: null, log: [] }
        setJob(j)
        if (j.result?.ok) setScreen("done")
        else if (j.running || (j.steps && j.steps.length)) setScreen("progress")
        else if (["running", "failed"].includes(inf.preparation.state)) setScreen("prepare")
      })
      .catch((e) => setMsg({ type: "err", text: e.message }))
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!info?.publicDocker || !info.domain?.available) return
    setUseDomain(true)
    setConfig(current => current && ({ ...current, https: info.domain.https }))
  }, [info?.publicDocker, info?.domain?.available, info?.domain?.https])

  useEffect(() => {
    if (screen !== "prepare" || preparation.state !== "running") return
    let alive = true, timer
    async function poll() {
      try {
        const next = await api("prepare")
        if (!alive) return
        if (next.state === "ready") {
          const inf = await api("info")
          if (!alive) return
          setInfo(inf)
          setConfig(inf.defaults)
          setPreparation(next)
          setMsg(null)
          setScreen("config")
          return
        }
        setPreparation(next)
        setMsg(null)
        if (next.state === "failed") return
      } catch (e) {
        if (!alive) return
        setMsg({ type: "err", text: e.message })
      }
      if (alive) timer = setTimeout(poll, 800)
    }
    timer = setTimeout(poll, 400)
    return () => { alive = false; clearTimeout(timer) }
  }, [screen, preparation.state])

  async function beginSetup() {
    window.scrollTo({ top: 0 })
    setMsg(null)
    if (info.preparation.state === "ready") {
      setScreen("config")
      return
    }
    setScreen("prepare")
    setBusy(true)
    try {
      const next = await api("prepare", { domain: withDomain })
      if (next.state === "ready") {
        const inf = await api("info")
        setInfo(inf)
        setConfig(inf.defaults)
        setScreen("config")
      }
      setPreparation(next)
    } catch (e) {
      setPreparation(current => ({ ...current, state: "failed" }))
      setMsg({ type: "err", text: e.message })
    } finally {
      setBusy(false)
    }
  }

  async function finishSetup() {
    try {
      await api("finish", {})
      setClosed(true)
      setMsg(null)
      // Close the wizard tab when the browser allows it; otherwise show the closed notice.
      window.setTimeout(() => { try { window.close() } catch {} }, 200)
    } catch (e) {
      setMsg({ type: "err", text: e.message })
    }
  }

  useEffect(() => {
    if (!job.running) return
    let alive = true, timer
    const poll = async () => {
      try {
        const next = await api("progress")
        if (!alive) return
        setJob(next)
        if (next.result?.ok) setScreen("done")
      } catch (e) {
        if (alive) setMsg({ type: "err", text: e.message })
      } finally {
        if (alive) timer = setTimeout(poll, 1200)
      }
    }
    poll()
    return () => { alive = false; clearTimeout(timer) }
  }, [job.running])

  useEffect(() => {
    if (screen === "review" && config) runPreflight(config)
  }, [screen])

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [job.log])

  useEffect(() => {
    if (prepareLogRef.current) prepareLogRef.current.scrollTop = prepareLogRef.current.scrollHeight
  }, [preparation.log])

  async function runPreflight(cfg) {
    setPreflight({ state: "loading", errors: [] })
    try {
      const r = await apiRaw("check", cfg)
      if (r.ok && info?.publicDocker && cfg.domain) {
        const names = [cfg.domain, cfg.adminDomain].filter(Boolean)
        const dns = await api("domain-dns", {names})
        if (dns.submitted) {
          setPreflight({state: "waiting", pendingNames: dns.submitted})
          return {ok: false}
        }
        if (dns.fallback) {
          const next = {...cfg, domain: dns.fallback, adminDomain: ""}
          setDomainNote({names, fallback: dns.fallback})
          setConfig(next)
          return runPreflight(next)
        }
        if (dns.name) {
          setDnsKey("")
          setPreflight({state: "dns", dns})
          return {ok: false}
        }
      }
      setPreflight({ state: r.ok ? "ok" : "err", errors: r.data?.errors || [r.data?.error || "بررسی ناموفق بود"] })
      return r
    } catch (e) {
      setPreflight({ state: "err", errors: [e.message] })
      return { ok: false }
    }
  }

  async function provisionDns() {
    setBusy(true)
    setMsg(null)
    try {
      const dns = await api("domain-dns", {...preflight.dns, ...(dnsKey ? {key: dnsKey} : {}), ip: originIp.trim()})
      if (!dns.submitted) { await runPreflight(config); return }
      setDnsKey("")
      setPreflight({state: "waiting", pendingNames: dns.submitted})
    } catch (e) { setMsg({type: "err", text: e.message}) }
    finally { setBusy(false) }
  }

  useEffect(() => {
    if (screen !== "review" || preflight?.state !== "waiting") return
    let cancelled = false
    const names = preflight.pendingNames
    const timer = setInterval(async () => {
      try {
        const dns = await api("domain-dns", {names, mode: "status"})
        if (!cancelled && !dns.pending) await runPreflight(config)
      } catch (e) { if (!cancelled) setMsg({type: "err", text: e.message}) }
    }, 10000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [screen, preflight])

  function setField(key, value) {
    setConfig((c) => ({ ...c, [key]: value }))
  }

  function goReview(event) {
    event.preventDefault()
    const errs = validateCfg(config)
    if (useDomain && !config.domain) errs.domain = "دامنهٔ فروشگاه را وارد کن"
    setAttempted(true)
    if (Object.keys(errs).length) {
      setMsg({ type: "err", text: "لطفاً خطاهای فرم را برطرف کن." })
      return
    }
    setMsg(null)
    setDomainNote(null)
    setPreflight(null)
    setScreen("review")
  }

  async function startInstall() {
    setBusy(true)
    setMsg(null)
    try {
      const chk = await apiRaw("check", config)
      if (!chk.ok) {
        setPreflight({ state: "err", errors: chk.data?.errors || [chk.data?.error || "بررسی سیستم ناموفق بود"] })
        return
      }
      const td = await apiRaw("test-db", config)
      if (!td.ok) {
        setMsg({ type: "err", text: translateError(td.data?.error || "اتصال به دیتابیس برقرار نشد") })
        return
      }
      const start = await apiRaw("install", config)
      if (!start.ok) {
        setMsg({ type: "err", text: translateError(start.data?.error || "شروع نصب ناموفق بود") })
        return
      }
      setJob({ running: true, steps: [], result: null, log: [] })
      setScreen("progress")
    } catch (e) {
      setMsg({ type: "err", text: e.message })
    } finally {
      setBusy(false)
    }
  }

  const errs = config ? validateCfg(config) : {}
  if (useDomain && !config?.domain) errs.domain = "دامنهٔ فروشگاه را وارد کن"
  const shownErr = (key) => (attempted || touched[key] ? errs[key] : undefined)
  const touch = (key) => setTouched((t) => ({ ...t, [key]: true }))

  const stepMap = Object.fromEntries((job.steps || []).map((s) => [s.name, s]))
  const doneCount = (job.steps || []).filter((s) => s.status === "done").length
  const pct = job.result?.ok ? 100 : Math.min(99, Math.round((doneCount * 100) / STEPS.length))
  const runningStep = (job.steps || []).find((s) => s.status === "running")
  const failed = job.result && !job.result.ok
  const C = 2 * Math.PI * 64
  const downloading = preparation.state === "running" && preparation.phase === "download"
  const setupSeconds = preparation.startedAt ? Math.max(0, Math.round((Date.now() - preparation.startedAt) / 1000)) : 0
  const installSeconds = job.startedAt ? Math.max(0, Math.round((Date.now() - job.startedAt) / 1000)) : 0
  const downloadedMB = (Number(preparation.downloadedBytes || 0) / (1024 * 1024)).toLocaleString("fa-IR", { maximumFractionDigits: 1 })

  let stepperIndex = screen === "prepare" ? 0 : 1
  if (screen === "review") stepperIndex = 2
  if (screen === "progress" || screen === "done") stepperIndex = 3

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-logo"><img src="/assets/logo.webp" alt="آتیکو مارکت" /></div>
          <div>
            <div className="brand-name">فروشگاه‌ساز آتیکو مارکت</div>
            <div className="brand-sub">نصب‌کنندهٔ فروشگاه</div>
          </div>
        </div>
        <a className="docs-link" href="https://github.com/KaizenixCore/atico-market/blob/main/INSTALL.fa.md" target="_blank" rel="noreferrer">راهنمای نصب <IconExternal size={15} /></a>
      </header>

      {screen !== "welcome" ? <Stepper index={stepperIndex} /> : null}

      {screen === "welcome" ? <Welcome info={info} error={msg?.text} onStart={beginSetup} withDomain={withDomain} setWithDomain={setWithDomain} /> : null}

      {screen === "prepare" ? (
        <section className="glass card" aria-labelledby="prepare-title">
          <div className="step-head">
            <h2 id="prepare-title">آماده‌سازی سیستم</h2>
            <p>فایل‌های فروشگاه دریافت می‌شوند، بسته‌های لازم بررسی می‌شوند و PostgreSQL آماده می‌شود.</p>
          </div>
          <div className={"check-panel " + (preparation.state === "failed" ? "err" : "loading")} role="status">
            <span className="ic-wrap">{preparation.state === "failed" ? <IconX /> : <span className="spinner" />}</span>
            <div>
              <b>{preparation.state === "failed" ? "آماده‌سازی کامل نشد" : downloading ? "در حال دریافت فایل‌های فروشگاه از GitHub" : "در حال آماده‌سازی وابستگی‌ها"}</b>
              {preparation.state === "failed" ? msg?.text || preparation.log.at(-1) || "گزارش آماده‌سازی را بررسی کن."
                : downloading ? `${downloadedMB} مگابایت دریافت شده • ${fa(setupSeconds)} ثانیه گذشته`
                : preparation.log.at(-1)?.replace(/^\[atico\] /, "") || "در حال شروع کار…"}
              {msg && preparation.state !== "failed" ? <div>{msg.text}</div> : null}
            </div>
          </div>
          {preparation.log.length ? (
            <details className="toggle-log" open={preparation.state === "failed"}>
              <summary><IconTerminal size={17} /> گزارش آماده‌سازی <IconChevron className="chev" size={16} /></summary>
              <pre className="log" ref={prepareLogRef}>{preparation.log.join("\n")}</pre>
            </details>
          ) : null}
          {preparation.state === "failed" ? (
            <div className="row">
              <button type="button" className="btn btn-ghost" onClick={() => { setMsg(null); setScreen("welcome") }}>بازگشت</button>
              <button type="button" className="btn btn-primary" onClick={beginSetup} disabled={busy}>تلاش دوباره</button>
            </div>
          ) : null}
        </section>
      ) : null}

      {screen === "config" && config ? (
        <form className="glass card" key="config" onSubmit={goReview} noValidate>
          <div className="step-head">
            <h2>مشخصات فروشگاه و حساب مدیر</h2>
            <p>مشخصات ویترین و اطلاعات ورود به پنل مدیریت را وارد کن.</p>
          </div>

          <div className="form-grid">
            <Field label="نام فروشگاه" icon={<IconStore className="ic" />} error={shownErr("storeName")} full>
              <input type="text" placeholder="مثلاً آتیکو مارکت" value={config.storeName || ""}
                onChange={(e) => setField("storeName", e.target.value)} onBlur={() => touch("storeName")} />
            </Field>
          </div>

          <div className="section-title" style={{ marginTop: 22 }}><IconLock size={17} /> حساب مدیر فروشگاه</div>
          <div className="form-grid">
            <Field label="ایمیل مدیر (نام کاربری ورود به پنل)" icon={<IconMail className="ic" />} error={shownErr("adminEmail")}>
              <input type="email" dir="ltr" placeholder="admin@example.com" value={config.adminEmail || ""}
                onChange={(e) => setField("adminEmail", e.target.value)} onBlur={() => touch("adminEmail")} />
            </Field>
            <Field label="رمز مدیر (حداقل ۱۴ نویسه)" icon={<IconLock className="ic" />} eye error={shownErr("adminPass")}>
              <input type={showPass ? "text" : "password"} dir="ltr" autoComplete="new-password" placeholder="یک رمز قوی انتخاب کن"
                value={config.adminPass || ""} onChange={(e) => setField("adminPass", e.target.value)} onBlur={() => touch("adminPass")} />
              <button type="button" className="eye-btn" aria-label={showPass ? "پنهان کردن رمز" : "نمایش رمز"} onClick={() => setShowPass((v) => !v)}>
                {showPass ? <IconEyeOff size={17} /> : <IconEye size={17} />}
              </button>
            </Field>
            <div className="field full">
              {(() => {
                const pw = config.adminPass || ""
                const sc = SCORE_META[passwordScore(pw)]
                return (
                  <div className="strength">
                    <div className="bar"><i style={{ width: pw ? sc.w : "0%", background: sc.color }} /></div>
                    <span className="lbl" style={{ color: pw ? sc.color : "var(--muted)" }}>{pw ? sc.label : "حداقل ۱۴ نویسه"}</span>
                  </div>
                )
              })()}
            </div>
          </div>

          <div className="section-title" style={{ marginTop: 22 }}><IconGlobe size={17} /> آدرس فروشگاه</div>
          <div className="seg" role="group" aria-label="آدرس فروشگاه">
            <button type="button" aria-pressed={!useDomain} className={!useDomain ? "on" : ""} onClick={() => { setUseDomain(false); setConfig(c => ({ ...c, domain: "", adminDomain: "", https: false })) }}>نصب محلی</button>
            {info?.domain?.available ? <button type="button" aria-pressed={useDomain} className={useDomain ? "on" : ""} onClick={() => { setUseDomain(true); setField("https", !!info.domain.https) }}>دامنهٔ اختصاصی</button> : null}
          </div>
          {useDomain ? (
            <div className="form-grid" style={{ marginTop: 14 }}>
              <Field label="دامنه یا زیردامنه (مثلاً arman.atico.com)" icon={<IconGlobe className="ic" />} error={shownErr("domain")} full>
                <input type="text" dir="ltr" placeholder="arman.atico.com" value={config.domain || ""}
                  onChange={(e) => setField("domain", cleanDomain(e.target.value))} onBlur={() => touch("domain")} />
              </Field>
              <Field label="زیردامنهٔ پنل مدیریت (اختیاری)" icon={<IconGlobe className="ic" />} error={shownErr("adminDomain")} full>
                <input type="text" dir="ltr" placeholder="panel.example.com" value={config.adminDomain || ""}
                  onChange={(e) => setField("adminDomain", cleanDomain(e.target.value))} onBlur={() => touch("adminDomain")} />
              </Field>
              {config.domain ? <div className="seg-sub full">
                ویترین <span className="ltr" dir="ltr">{siteUrlOf(config)}</span>
                <br />پنل مدیریت <span className="ltr" dir="ltr">{adminUrlOf(config)}</span>
              </div> : null}
              {info?.domain?.https ? (
                <label className="check-line">
                  <input type="checkbox" checked={!!config.https} onChange={(e) => setField("https", e.target.checked)} />
                  <span>گواهی HTTPS با Let's Encrypt</span>
                </label>
              ) : <p className="seg-sub">برای فعال‌کردن HTTPS، Certbot و افزونهٔ nginx باید نصب باشند.</p>}
              <div className="seg-sub">
                اگر دامنه از CDN استفاده می‌کند، مبدا آن باید همین سرور باشد. نصاب سرویس DNS را از رکوردهای NS تشخیص می‌دهد. اگر کلید ویرایش DNS روی سرور تنظیم باشد، رکوردهای مفقود آروان یا Cloudflare را خودکار می‌سازد. اگر کلید نباشد و دامنهٔ بالادستی به همین سرور وصل باشد، فروشگاه خودکار روی همان دامنه بالا می‌آید و پنل در مسیر <span dir="ltr">/atico-secure-2026/</span> باز می‌شود.
              </div>
            </div>
          ) : (
            <div className="seg-sub">
              {info?.container && !info.publicDocker
                ? <>برای فعال شدن فرم دامنه، فرمان نصب Docker را با <code>--public</code> اجرا کن.</>
                : !info?.domain?.available && info?.domain?.reason
                  ? info.domain.reason
                  : "فروشگاه از همین دستگاه یا از طریق تونل SSH در دسترس خواهد بود."}
            </div>
          )}

          {!info?.container ? <>
            <div className="section-title" style={{ marginTop: 22 }}><IconServer size={17} /> حالت اجرا</div>
            <div className="seg">
              <button type="button" className={config.mode !== "dev" ? "on" : ""} onClick={() => setField("mode", "production")}>پروداکشن (پیشنهادی)</button>
              <button type="button" className={config.mode === "dev" ? "on" : ""} onClick={() => setField("mode", "dev")}>توسعه (dev)</button>
            </div>
            <div className="seg-sub">{config.mode === "dev" ? "برای تست سریع‌تر و بدون ساخت کامل نسخهٔ نهایی." : "نسخهٔ نهایی و بهینه؛ فروشگاه و پنل ساخته و آمادهٔ اجرا می‌شوند."}</div>
          </> : null}

          <details className="adv">
            <summary><IconSettings size={16} /> {info?.container ? "تنظیمات پیشرفتهٔ دیتابیس" : "تنظیمات پیشرفتهٔ دیتابیس و آدرس‌ها"} <IconChevron className="chev" size={16} /></summary>
            <div className="adv-body">
              <div className="seg-sub">معمولاً نیازی به تغییر این بخش نیست. اگر رمز کاربر دیتابیس خالی باشد، نصاب خودش یک رمز تصادفی امن می‌سازد.</div>
              <div className="form-grid">
                {!info?.container ? <>
                  <div className="seg-sub full">{useDomain ? "آدرس‌های زیر فقط برای تعیین پورت سرویس‌های داخلی‌اند." : "آدرس‌های سرویس‌ها و پورت‌ها"}</div>
                  <Field label="آدرس فروشگاه (siteUrl)" error={shownErr("siteUrl")}>
                    <input type="url" dir="ltr" value={config.siteUrl || ""} onChange={(e) => setField("siteUrl", e.target.value)} onBlur={() => touch("siteUrl")} />
                  </Field>
                  <Field label="آدرس API (backendUrl)" error={shownErr("backendUrl")}>
                    <input type="url" dir="ltr" value={config.backendUrl || ""} onChange={(e) => setField("backendUrl", e.target.value)} onBlur={() => touch("backendUrl")} />
                  </Field>
                  <Field label="آدرس پنل مدیریت (adminUrl)" error={shownErr("adminUrl")} full>
                    <input type="url" dir="ltr" value={config.adminUrl || ""} onChange={(e) => setField("adminUrl", e.target.value)} onBlur={() => touch("adminUrl")} />
                  </Field>
                </> : <p className="seg-sub full">آدرس‌ها و پورت‌های سرویس در Docker Compose تنظیم شده‌اند.</p>}
                <Field label="نام دیتابیس">
                  <input type="text" dir="ltr" value={config.dbName || ""} onChange={(e) => setField("dbName", e.target.value)} />
                </Field>
                <Field label="کاربر دیتابیس">
                  <input type="text" dir="ltr" value={config.dbUser || ""} onChange={(e) => setField("dbUser", e.target.value)} />
                </Field>
                {info?.managedDatabase ? <p className="seg-sub full">اتصال PostgreSQL اختصاصی توسط نصاب تنظیم شده است.</p> : <>
                <Field label="میزبان PostgreSQL">
                  <input type="text" dir="ltr" value={config.dbHost || ""} onChange={(e) => setField("dbHost", e.target.value)} />
                </Field>
                <Field label="پورت PostgreSQL">
                  <input type="number" dir="ltr" value={config.dbPort ?? ""} onChange={(e) => setField("dbPort", e.target.value)} />
                </Field>
                <Field label="کاربر مدیریت PostgreSQL">
                  <input type="text" dir="ltr" value={config.dbSuperUser || ""} onChange={(e) => setField("dbSuperUser", e.target.value)} />
                </Field>
                <Field label="رمز PostgreSQL (در نصب دستی)">
                  <input type="password" dir="ltr" value={config.dbSuperPass || ""} onChange={(e) => setField("dbSuperPass", e.target.value)} />
                </Field>
                </>}
              </div>
            </div>
          </details>

          {msg ? <div className={"alert " + msg.type} role="status">{msg.text}</div> : null}

          <div className="row">
            <button type="button" className="btn btn-ghost" onClick={() => { setMsg(null); setScreen("welcome") }}>بازگشت</button>
            <div className="spacer" />
            <button type="submit" className="btn btn-primary">ادامه: بررسی و نصب <IconArrowLeft size={18} /></button>
          </div>
        </form>
      ) : null}

      {screen === "review" && config ? (
        <section className="glass card" key="review">
          <div className="step-head">
            <h2>بررسی نهایی و شروع نصب</h2>
            <p>یک بار دیگر تنظیمات را ببین. سیستم را بررسی می‌کنیم و بعد نصب کامل شروع می‌شود.</p>
          </div>

          <div className="summary">
            <div className="sum-item"><small>نام فروشگاه</small><b>{config.storeName}</b></div>
            <div className="sum-item"><small>ایمیل مدیر (ورود به پنل)</small><b className="ltr">{config.adminEmail}</b></div>
            <div className="sum-item"><small>آدرس فروشگاه</small><b className="ltr">{siteUrlOf(config)}</b></div>
            <div className="sum-item"><small>آدرس پنل مدیریت</small><b className="ltr">{adminUrlOf(config)}</b></div>
            <div className="sum-item"><small>حالت اجرا</small><b>{config.mode === "dev" ? "توسعه (dev)" : "پروداکشن (پیشنهادی)"}</b></div>
            <div className="sum-item"><small>کاتالوگ دمو</small><b>{config.seed !== false ? "فعال — محصولات و تصاویر بازیابی می‌شوند" : "غیرفعال"}</b></div>
          </div>

          {domainNote ? (
            <div className="alert ok" role="status">
              رکورد DNS برای <b dir="ltr">{domainNote.names.join("، ")}</b> وجود نداشت و کلید ویرایش DNS روی سرور تنظیم نشده است. فروشگاه به‌صورت خودکار روی <b dir="ltr">{domainNote.fallback}</b> راه‌اندازی می‌شود و پنل روی <b dir="ltr">{domainNote.fallback}/atico-secure-2026/</b> باز می‌شود.
            </div>
          ) : null}

          {!preflight || preflight.state === "loading" ? (
            <div className="check-panel loading"><span className="ic-wrap"><span className="spinner" /></span><div><b>در حال بررسی سیستم…</b>پیش‌نیازها، پورت‌ها و امکان تنظیم دامنه بررسی می‌شوند.</div></div>
          ) : null}
          {preflight?.state === "dns" ? (
            <div className="form-grid">
              <p className="full">سرویس DNS دامنهٔ <b dir="ltr">{preflight.dns.zone}</b>، {preflight.dns.provider} است. نصاب رکوردهای <b dir="ltr">{preflight.dns.names.join("، ")}</b> را با دسترسی ویرایش همین دامنه می‌سازد.</p>
              <Field label="IP عمومی مبدا"><input dir="ltr" value={originIp} onChange={e => setOriginIp(e.target.value)} /></Field>
              {!preflight.dns.hasKey && <Field label="کلید API سرویس DNS"><input type="password" dir="ltr" autoComplete="off" value={dnsKey} onChange={e => setDnsKey(e.target.value)} /></Field>}
              <button type="button" className="btn btn-primary" onClick={provisionDns} disabled={busy || !originIp || (!dnsKey && !preflight.dns.hasKey)}>ثبت رکورد DNS</button>
            </div>
          ) : null}
          {preflight?.state === "waiting" ? <div className="check-panel loading" role="status">در انتظار انتشار رکورد DNS؛ نتیجه خودکار بررسی می‌شود.</div> : null}
          {preflight?.state === "ok" ? (
            <div className="check-panel ok"><span className="ic-wrap"><IconCheck size={20} /></span><div><b>سیستم آماده است</b>همهٔ پیش‌نیازها و پورت‌ها درست هستند. می‌توانی نصب را شروع کنی.</div></div>
          ) : null}
          {preflight?.state === "err" ? (
            <div className="check-panel err"><span className="ic-wrap"><IconX size={20} /></span><div><b>این سرور برای نصب آماده نیست</b><ul>{preflight.errors.map((x, i) => <li key={i}>{translateError(x)}</li>)}</ul><span style={{ display: "block", marginTop: 6 }}>موارد بالا را برطرف کن یا از «تغییر تنظیمات» پورت‌ها و گزینه‌ها را عوض کن، بعد دوباره بررسی کن.</span></div></div>
          ) : null}

          {msg ? <div className={"alert " + msg.type} role="status">{msg.text}</div> : null}

          <div className="row">
            <button type="button" className="btn btn-ghost" onClick={() => { setMsg(null); setScreen("config") }}>تغییر تنظیمات</button>
            <button type="button" className="btn btn-ghost" onClick={() => runPreflight(config)} disabled={preflight?.state === "loading" || busy}>
              <IconRefresh size={16} /> بررسی دوباره
            </button>
            <div className="spacer" />
            <button type="button" className="btn btn-primary" onClick={startInstall} disabled={busy || preflight?.state !== "ok"}>
              {busy ? <><span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> در حال آماده‌سازی…</> : <>شروع نصب <IconArrowLeft size={18} /></>}
            </button>
          </div>
        </section>
      ) : null}

      {screen === "progress" ? (
        <section className="glass card" key="progress">
          <div className="progress-top">
            <div className="ring-wrap">
              <svg viewBox="0 0 152 152">
                <circle className="ring-bg" cx="76" cy="76" r="64" fill="none" strokeWidth="10" />
                <circle className="ring-fg" cx="76" cy="76" r="64" fill="none" strokeWidth="10" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} />
              </svg>
              <div className="ring-center">
                <span className="ring-num">{fa(pct)}٪</span>
                <span className="ring-lbl">پیشرفت نصب</span>
              </div>
            </div>
            <div className="progress-info">
              <h2>{failed ? "نصب متوقف شد" : "در حال نصب فروشگاه…"}</h2>
              <p>
                {failed
                  ? translateError(job.result.error || "یکی از مراحل با خطا متوقف شد.")
                  : `مرحلهٔ ${fa(Math.min(STEPS.length, doneCount + 1))} از ${fa(STEPS.length)} • ${runningStep ? (STEPS.find((s) => s.key === runningStep.name)?.label || runningStep.name) : "در حال آماده‌سازی"} • ${fa(installSeconds)} ثانیه گذشته`}
              </p>
              <div className="bar"><i style={{ width: pct + "%" }} /></div>
            </div>
          </div>

          <ul className="step-list">
            {STEPS.map((s, i) => {
              const st = stepMap[s.key]?.status || "pending"
              return (
                <li key={s.key} className={st} style={{ animationDelay: (i * 25) + "ms" }}>
                  <span className="st-ic">
                    {st === "done" ? <IconCheck size={13} /> : st === "failed" ? <IconX size={13} /> : st === "running" ? <span className="spinner" style={{ width: 13, height: 13, borderWidth: 2 }} /> : <span style={{ width: 6, height: 6, borderRadius: "50%", background: "currentColor", display: "block" }} />}
                  </span>
                  <span className="nm">{s.label}<span className="st-txt" style={{ display: "block" }}>{s.hint}</span></span>
                  <span className="st-txt">{STATUS_FA[st]}</span>
                </li>
              )
            })}
          </ul>

          {(job.log?.length > 0 || job.running) ? (
            <details className="toggle-log" open={failed || undefined}>
              <summary><IconTerminal size={15} /> گزارش فنی نصب <IconChevron className="chev" size={16} /></summary>
              <pre className="log" ref={logRef}>{(job.log || []).slice(-200).map(translateError).join("\n")}</pre>
            </details>
          ) : null}

          {failed ? (
            <div className="row">
              <div className="spacer" />
              <button type="button" className="btn btn-primary" onClick={() => { setJob({ running: false, steps: [], result: null, log: [] }); setMsg(null); setPreflight(null); setScreen("review") }}>
                بازگشت و تلاش دوباره
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {screen === "done" && job.result?.ok ? (
        <section className="glass card" key="done">
          <div className="success-anim">
            <svg viewBox="0 0 24 24" width="42" height="42" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </div>
          <h2 className="done-title">نصب با موفقیت کامل شد</h2>
          <p className="done-sub">فروشگاه <b>{config?.storeName || "آتیکو مارکت"}</b> با محصولات، تصاویر و صفحات دمو آماده است. حالا می‌توانی فروشگاه و پنل مدیریت را باز کنی.</p>
          {(() => {
            const urls = job.result.urls || {}
            const site = String(urls.site || siteUrlOf(config || {})).replace(/\/+$/, "")
            const admin = String(urls.admin || adminUrlOf(config || {})).replace(/\/+$/, "")
            const api = String(urls.backend || site).replace(/\/+$/, "")
            return (
              <>
                <div className="links-row">
                  <a className="link-card" href={site + "/ir"} target="_blank" rel="noreferrer">
                    <small>فروشگاه آنلاین</small><b>باز کردن فروشگاه <IconExternal size={14} /></b><span className="u">{site}/ir</span>
                  </a>
                  <a className="link-card" href={admin} target="_blank" rel="noreferrer">
                    <small>پنل مدیریت</small><b>ورود به پنل مدیریت <IconExternal size={14} /></b><span className="u">{admin}</span>
                  </a>
                  <a className="link-card" href={api + "/health"} target="_blank" rel="noreferrer">
                    <small>سلامت API</small><b>بررسی سرویس API <IconExternal size={14} /></b><span className="u">{api}/health</span>
                  </a>
                </div>
                <div className="alert ok">
                  ورود به پنل با ایمیل <b dir="ltr" style={{ fontFamily: "ui-monospace, monospace" }}>{config?.adminEmail || job.result.cfg?.adminEmail || ""}</b> و رمزی که انتخاب کردی انجام می‌شود.
                  رمز مدیر را در جای امن نگه دار.
                </div>
                <div className="row">
                  {closed ? <span role="status">نصاب بسته شد. فروشگاه و پنل در دسترس‌اند.</span> : (
                    <button className="btn btn-ghost" type="button" onClick={finishSetup}>پایان و بستن نصاب</button>
                  )}
                </div>
              </>
            )
          })()}
        </section>
      ) : null}

      {msg && screen !== "welcome" && screen !== "prepare" && screen !== "config" && screen !== "review" ? <div className={"alert " + msg.type} role="status" style={{ marginTop: 14 }}>{msg.text}</div> : null}

      <footer className="footer">نصاب روی این دستگاه اجرا می‌شود. در سرور راه دور از تونل SSH استفاده کن.</footer>
    </div>
  )
}

createRoot(document.getElementById("root")).render(<Wizard />)
