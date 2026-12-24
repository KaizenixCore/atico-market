
"use client"

import {
  updateCart,
  setShippingMethod,
  initiatePaymentSession,
  createPaymentCollection,
  createPaymentSession,
  createZarinpalPaymentSession,
  placeOrder,
  retrieveCart,
} from "@lib/data/cart"
import { updateCustomer, addAddressToCustomerBook } from "@lib/data/customer"
import { calculatePriceForShippingOption } from "@lib/data/fulfillment"
import { listCartPaymentMethods } from "@lib/data/payment"
import { convertToLocale } from "@lib/util/money"
import { Loader } from "@medusajs/icons"
import { HttpTypes } from "@medusajs/types"
import IsSameAddress from "@modules/checkout/components/is-same-address"
import IranCombobox from "@modules/common/components/iran-combobox"
import { iranProvinces, getCitiesByProvince } from "@lib/data/iran-cities"
import { clx, Heading, Text } from "@modules/common/components/ui"
import { paymentInfoMap, isStripeLike, isManual, isZarinpal } from "@lib/constants"
import ErrorMessage from "@modules/checkout/components/error-message"
import CartTotals from "@modules/common/components/cart-totals"
import DiscountCode from "@modules/checkout/components/discount-code"
import ItemsPreviewTemplate from "@modules/cart/templates/preview"
import {
  ShoppingCart, Truck, CreditCard, MapPin, Phone, User, Hash,
  Check, ShoppingBag, X, Banknote, Sparkles, FileText, Package, Loader2,
  AlertCircle,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useState, useTransition, useRef, useCallback } from "react"
import StripeContainer from "../stripe-container"
import { getPublicBackendUrl } from "@lib/public-urls"

const MEDUSA_BACKEND_URL = getPublicBackendUrl()
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || ""

function TermsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (open) document.body.style.overflow = "hidden"
    else document.body.style.overflow = ""
    return () => { document.body.style.overflow = "" }
  }, [open])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm" onClick={onClose} dir="rtl">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[80vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-amber-600" />
            <Heading level="h3" className="text-base font-bold text-gray-900">شرایط و قوانین فروشگاه</Heading>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-gray-100 text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-6 py-4 overflow-y-auto text-sm text-gray-600 leading-7 space-y-4">
          <p>خریدار با ثبت سفارش، شرایط فروش فروشگاه آتیکو مارکت را می‌پذیرد.</p>
          <p><strong>۱. شرایط ثبت سفارش:</strong> تمامی سفارشات پس از ثبت و تأیید نهایی، توسط تیم پشتیبانی بررسی شده و در اسرع وقت پردازش می‌شوند.</p>
          <p><strong>۲. روش‌های ارسال:</strong> سفارشات از طریق پست پیشتاز، پیک موتوری و سایر روش‌های حمل و نقل مطابق با انتخاب مشتری ارسال می‌شوند.</p>
          <p><strong>۳. شرایط بازگشت کالا:</strong> در صورت وجود هرگونه مشکل در کالای دریافت شده، مشتری می‌تواند تا ۷ روز پس از دریافت، نسبت به بازگشت کالا اقدام نماید.</p>
          <p><strong>۴. حریم خصوصی:</strong> اطلاعات شخصی مشتریان نزد فروشگاه محفوظ بوده و بدون رضایت ایشان در اختیار شخص ثالث قرار نخواهد گرفت.</p>
          <p><strong>۵. قوانین پرداخت:</strong> پرداخت‌های آنلاین از طریق درگاه‌های امن بانکی انجام می‌شود و فروشگاه هیچ‌گونه مسئولیتی در قبال اطلاعات بانکی مشتریان ندارد.</p>
          <p className="text-gray-500 text-xs pt-2 border-t border-gray-100">آخرین بروزرسانی: فروردین ۱۴۰۵</p>
        </div>
        <div className="px-6 py-4 border-t border-gray-100 flex justify-center">
          <button type="button" onClick={onClose} className="px-8 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-medium transition-colors">متوجه شدم</button>
        </div>
      </div>
    </div>
  )
}

const shippingIcons: Record<string, React.ReactNode> = {
  standard: <Truck className="w-5 h-5" />,
  express: <Truck className="w-5 h-5" />,
  free: <Package className="w-5 h-5" />,
}
const defaultShippingIcon = <Truck className="w-5 h-5" />

function getPaymentIcon(providerId: string) {
  if (isManual(providerId)) return <Banknote className="w-5 h-5" />
  if (isStripeLike(providerId))
    return (<div className="relative"><CreditCard className="w-5 h-5" /><Sparkles className="w-3 h-3 text-amber-400 absolute -top-1 -right-1" /></div>)
  return <CreditCard className="w-5 h-5" />
}

interface FormFieldProps {
  label: string; name: string; value: string
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void
  error?: string; required?: boolean; placeholder?: string; icon?: React.ReactNode
  type?: string; dir?: string; className?: string; readOnly?: boolean; multiline?: boolean
  submitted?: boolean
}

function FormField({ label, name, value, onChange, error, required, placeholder, icon, type = "text", dir, className = "", readOnly, multiline, submitted }: FormFieldProps) {
  const hasError = error || (submitted && !value?.trim() && required)
  const cls = [
    "w-full px-4 text-sm bg-white border rounded-xl transition-all duration-150 outline-none placeholder:text-gray-400",
    multiline ? "h-24 py-3 resize-none" : "h-11",
    readOnly ? "bg-gray-50 text-gray-500 border-gray-200 cursor-default" : "",
    hasError ? "border-red-400 bg-red-50 focus:ring-red-200 focus:border-red-400" : "border-gray-200 focus:ring-amber-200/60 focus:border-amber-400",
    "focus:ring-2",
  ].join(" ")
  return (
    <div className={`flex flex-col ${className}`}>
      <label htmlFor={name} className="text-xs font-medium text-gray-700 mb-0.5 flex items-center gap-1">
        {icon && <span className="text-gray-400 shrink-0">{icon}</span>}
        <span>{label}</span>
        {required && <span className="text-rose-500">*</span>}
      </label>
      {multiline ? (
        <textarea id={name} name={name} value={value} onChange={onChange} placeholder={placeholder} required={required} readOnly={readOnly} dir={dir || "rtl"} className={cls} />
      ) : (
        <input id={name} name={name} type={type} value={value} onChange={onChange} placeholder={placeholder} required={required} readOnly={readOnly} dir={dir || "rtl"} className={cls}
          autoComplete={name.includes("postal") ? "postal-code" : name.includes("phone") ? "tel" : name.includes("first_name") ? "given-name" : name.includes("last_name") ? "family-name" : "off"} />
      )}
      {(error || hasError) && <p className="text-xs text-red-500 mt-0.5">{error || `وارد کردن ${label} الزامی است`}</p>}
    </div>
  )
}

function SectionCard({ icon, iconBg, iconColor, title, children }: { icon: React.ReactNode; iconBg: string; iconColor: string; title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-50">
        <div className="flex items-center gap-2">
          <div className={`w-8 h-8 rounded-xl ${iconBg} flex items-center justify-center shrink-0`}><span className={iconColor}>{icon}</span></div>
          <Heading level="h2" className="text-sm font-bold text-gray-900">{title}</Heading>
        </div>
      </div>
      <div className="px-5 py-4">{children}</div>
    </div>
  )
}

export default function OnePageCheckout({ cart, customer }: { cart: HttpTypes.StoreCart; customer: HttpTypes.StoreCustomer | null }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [termsOpen, setTermsOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)

  const [formData, setFormData] = useState({
    first_name: cart?.shipping_address?.first_name || customer?.first_name || "",
    last_name: cart?.shipping_address?.last_name || customer?.last_name || "",
    phone: cart?.shipping_address?.phone || customer?.phone || "",
    province: cart?.shipping_address?.province || "",
    city: cart?.shipping_address?.city || "",
    address_1: cart?.shipping_address?.address_1 || "",
    postal_code: cart?.shipping_address?.postal_code || "",
  })
  const [provinceError, setProvinceError] = useState("")
  const [cityError, setCityError] = useState("")
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [showNewForm, setShowNewForm] = useState(false)
  const addressReady = !!(formData.province && formData.city)

  const [shippingOptions, setShippingOptions] = useState<HttpTypes.StoreCartShippingOption[]>([])
  const [selectedShipping, setSelectedShipping] = useState<string | null>(cart.shipping_methods?.at(-1)?.shipping_option_id || null)
  const [calculatedPrices, setCalculatedPrices] = useState<Record<string, number>>({})
  const [loadingShipping, setLoadingShipping] = useState(false)
  const [shippingError, setShippingError] = useState<string | null>(null)
  const [settingShipping, setSettingShipping] = useState(false)
  const [shippingFetched, setShippingFetched] = useState(false)
  const prevAddress = useRef(false)

  const [paymentProviders, setPaymentProviders] = useState<{ id: string }[]>([])
  const [customPaymentMethods, setCustomPaymentMethods] = useState<
    { id: string; provider_id?: string; title: string; description: string; enabled: boolean; type: string; mode?: string }[]
  >([])
  const [selectedPayment, setSelectedPayment] = useState("")
  const [paymentError, setPaymentError] = useState<string | null>(null)
  const [settingPayment, setSettingPayment] = useState(false)
  const [paymentFetched, setPaymentFetched] = useState(false)

  const provinceOptions = iranProvinces.map((p) => ({ value: p.name, label: p.name }))
  const cityOptions = formData.province ? getCitiesByProvince(formData.province).map((c) => ({ value: c.name, label: c.name })) : []
  const [pendingAutoFillCity, setPendingAutoFillCity] = useState<string | null>(null)

  // Improvement 3: Auto-fill province, city, postal code from last order
  // customer is already fetched with fields: "*orders" (see customer.ts)
  // so customer.orders is available directly — no need for client-side fetch
  const savedAddress = (() => {
    if (!customer?.id) return null
    const cartAddress = cart?.shipping_address
    const customerWithOrders = customer as any
    const lastOrderAddress = customerWithOrders?.orders?.[0]?.shipping_address
    return cartAddress || lastOrderAddress || null
  })()

  useEffect(() => {
    console.log("[DEBUG] savedAddress:", JSON.stringify(savedAddress))
    console.log("[DEBUG] customer.addresses:", JSON.stringify(customer?.addresses?.map(a => ({ id: a.id, city: a.city, province: a.province }))))
    // Try to auto-fill from saved address (last order or cart)
    if (savedAddress && (savedAddress as any).province) {
      setFormData(prev => ({
        ...prev,
        first_name: savedAddress.first_name || customer?.first_name || prev.first_name,
        last_name: savedAddress.last_name || customer?.last_name || prev.last_name,
        phone: savedAddress.phone || customer?.phone || prev.phone,
        province: (savedAddress as any).province || prev.province,
        city: "",
        postal_code: (savedAddress as any).postal_code || prev.postal_code,
        address_1: (savedAddress as any).address_1 || (savedAddress as any).address || prev.address_1,
      }))
      if ((savedAddress as any).city) {
        setPendingAutoFillCity((savedAddress as any).city)
      }
      return
    }

    // Fallback: if customer has saved addresses but no previous order, auto-select the first one
    if (customer?.addresses && customer.addresses.length > 0) {
      const first = customer.addresses[0]
      setFormData(prev => ({
        ...prev,
        first_name: customer?.first_name || prev.first_name,
        last_name: customer?.last_name || prev.last_name,
        phone: customer?.phone || prev.phone,
        province: first.province || "",
        city: "",
        postal_code: first.postal_code || "",
        address_1: first.address_1 || "",
      }))
      if (first.city) {
        setPendingAutoFillCity(first.city)
      }
      return
    }

    // No saved addresses at all: just fill name and phone from profile
    if (customer?.id) {
      setFormData(prev => ({
        ...prev,
        first_name: customer?.first_name || '',
        last_name: customer?.last_name || '',
        phone: customer?.phone || '',
      }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Apply pending auto-fill city once cityOptions are available
  useEffect(() => {
    if (pendingAutoFillCity && cityOptions.length > 0) {
      const cityMatch = cityOptions.find(c => c.value === pendingAutoFillCity)
      if (cityMatch) {
        setFormData(prev => ({ ...prev, city: cityMatch.value }))
      }
      setPendingAutoFillCity(null)
    }
  }, [pendingAutoFillCity, cityOptions])

  // Lazy load shipping — only after province+city filled
  useEffect(() => {
    if (!addressReady || shippingFetched) return
    if (prevAddress.current === addressReady) return
    prevAddress.current = addressReady
    async function load() {
      setLoadingShipping(true); setShippingError(null)
      try {
        const res = await fetch(`${MEDUSA_BACKEND_URL}/store/shipping-options?cart_id=${cart.id}`,
          { headers: { "x-publishable-api-key": PUBLISHABLE_KEY }, credentials: "include" })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json(); const opts = data.shipping_options || []
        setShippingOptions(opts)
        const calcPromises = opts.filter((o: any) => o.price_type === "calculated").map(async (o: any) => {
          try { const p = await calculatePriceForShippingOption(o.id, cart.id); return { id: o.id, amount: p?.amount ?? 0 } }
          catch { return { id: o.id, amount: null } }
        })
        if (calcPromises.length) {
          const results = await Promise.allSettled(calcPromises); const m: Record<string, number> = {}
          results.filter((r) => r.status === "fulfilled").forEach((r: any) => { if (r.value.amount !== null) m[r.value.id] = r.value.amount })
          setCalculatedPrices(m)
        }
        setShippingFetched(true)
      } catch (e) { console.error(e); setShippingError("خطا در دریافت روش‌های ارسال") }
      finally { setLoadingShipping(false) }
    }
    load()
  }, [addressReady, cart.id, shippingFetched])

  // G62-SHIP-1: اگر روش انتخاب‌شده دیگر در لیست واجد شرایط نباشد (مثلاً پنل آن را
  // غیرفعال کرد یا استان/مبلغ دیگر مجاز نیست)، انتخاب پاک و پیام هشدار نمایش
  // داده می‌شود تا کاربر با روش نامعتبر به مرحلهٔ پرداخت نرود.
  useEffect(() => {
    if (!shippingFetched || selectedShipping == null) return
    if (!shippingOptions.some((o) => o.id === selectedShipping)) {
      setSelectedShipping(null)
      setShippingError("روش ارسال انتخاب‌شده دیگر در دسترس نیست")
    }
  }, [shippingFetched, shippingOptions, selectedShipping])

  // Load custom payment methods (zarinpal, cod) immediately when cart loads
  // ⚠️ This is separate from shipping — loads instantly on page mount
  useEffect(() => {
    if (!cart?.id) return

    const controller = new AbortController()

    fetch(`${MEDUSA_BACKEND_URL}/store/payment/methods`, {
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-publishable-api-key": PUBLISHABLE_KEY,
      },
      credentials: "include",
    })
      .then((r) => r.json())
      .then((data) => {
        setCustomPaymentMethods(data.payment_methods || [])
      })
      .catch(() => {})

    return () => controller.abort()
  }, [cart?.id])

  // Setup payment providers in parallel with shipping (no need to wait for shipping selection)
  useEffect(() => {
    if (!cart?.id || paymentFetched) return
    async function setup() {
      setSettingPayment(true); setPaymentError(null)
      try {
        let pc = cart.payment_collection; if (!pc) pc = await createPaymentCollection(cart.id)
        if (!pc) throw new Error("خطا در ایجاد مجموعه پرداخت")
        const regionId = cart.region?.id || (cart as any).region_id
        if (!regionId) throw new Error("منطقه مشخص نشده")
        const providers = await listCartPaymentMethods(regionId)
        if (providers?.length) {
          for (const p of providers) {
            // Skip Zarinpal here — it will be created later via the custom
            // /store/zarinpal/payment-session endpoint which has cart.total fallback.
            // The default Medusa endpoint creates amount=0 sessions for Zarinpal.
            if (p.id === "pp_zarinpal_zarinpal") continue
            // Check if a session for this provider already exists to prevent duplicates
            const existingSession = pc?.payment_sessions?.find(
              (s: any) => s.provider_id === p.id
            )
            if (!existingSession) {
              try { await createPaymentSession(pc.id, p.id) } catch { /* silent */ }
            }
          }
          setPaymentProviders(providers)
        }
        setPaymentFetched(true)
        router.refresh()
      } catch (err: any) { setPaymentError(err.message || "خطا در راه‌اندازی پرداخت") }
      finally { setSettingPayment(false) }
    }
    setup()
  }, [selectedShipping, cart.id, cart.region?.id, paymentFetched, router])

  useEffect(() => {
    const existing = cart.payment_collection?.payment_sessions?.find((s: any) => s.status === "pending")
    if (existing && !selectedPayment) { setSelectedPayment(existing.provider_id); setPaymentFetched(true) }
  }, [cart.payment_collection?.payment_sessions, selectedPayment])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData((p) => ({ ...p, [e.target.name]: e.target.value }))
    if (formErrors[e.target.name]) setFormErrors((p) => { const n = { ...p }; delete n[e.target.name]; return n })
  }

  const handleProvinceChange = (province: string) => {
    setProvinceError(""); setShippingFetched(false); setShippingOptions([]); setSelectedShipping(null)
    setPaymentFetched(false); setPaymentProviders([]); setSelectedPayment("")
    setFormData((p) => ({ ...p, province, city: "" }))
  }
  const handleCityChange = (city: string) => {
    setCityError(""); setShippingFetched(false); setShippingOptions([]); setSelectedShipping(null)
    setPaymentFetched(false); setPaymentProviders([]); setSelectedPayment("")
    setFormData((p) => ({ ...p, city }))
  }

  const handleShippingSelect = async (id: string) => {
    setShippingError(null); setSelectedShipping(id); setSettingShipping(true); setPaymentFetched(false)
    try { await setShippingMethod({ cartId: cart.id, shippingMethodId: id }); router.refresh() }
    catch (err: any) { setShippingError(err.message || "خطا در انتخاب روش ارسال") }
    finally { setSettingShipping(false) }
  }

  const handlePaymentSelect = async (id: string) => {
    setPaymentError(null); setSelectedPayment(id)
    if (isStripeLike(id)) {
      setSettingPayment(true)
      try { await initiatePaymentSession(cart, { provider_id: id }) }
      catch (err: any) { setPaymentError(err.message || "خطا در راه‌اندازی درگاه پرداخت") }
      finally { setSettingPayment(false) }
    }
  }

  // Improvement 2: Persian validation
  const validateForm = (): string | null => {
    if (!formData.first_name?.trim()) return 'لطفاً نام خود را وارد کنید'
    if (!formData.last_name?.trim()) return 'لطفاً نام خانوادگی خود را وارد کنید'
    if (!formData.phone?.trim()) return 'شماره موبایل الزامی است'
    if (!formData.province?.trim()) return 'لطفاً استان را انتخاب کنید'
    if (!formData.city?.trim()) return 'لطفاً شهر را انتخاب کنید'
    if (!formData.postal_code?.trim()) return 'لطفاً کد پستی را وارد کنید'
    if (formData.postal_code.length !== 10) return 'کد پستی باید ۱۰ رقم باشد'
    if (!formData.address_1?.trim()) return 'لطفاً آدرس دقیق را وارد کنید'
    if (!selectedShipping) return 'لطفاً روش ارسال را انتخاب کنید'
    if (!selectedPayment) return 'لطفاً روش پرداخت را انتخاب کنید'
    return null
  }

  const handleCompleteOrder = async () => {
    console.log("%c🔴 SUBMIT CALLED", "color:red;font-size:20px")
    // Improvement 2: Validate first
    setSubmitted(true)
    setFormError(null)
    const validationError = validateForm()
    if (validationError) {
      setFormError(validationError)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    setLoading(true); setError(null)

    // ─── Zarinpal: save address first, then redirect to payment gateway ──
    if (selectedPayment === "zarinpal" || selectedPayment === "pp_zarinpal_zarinpal") {
      try {
        // 1. Build address data from form
        const addressData = {
          first_name: formData.first_name || customer?.first_name || "",
          last_name: formData.last_name || customer?.last_name || "",
          address_1: formData.address_1,
          address_2: "",
          city: formData.city,
          country_code: "ir",
          province: formData.province || "",
          postal_code: formData.postal_code || "",
          phone: formData.phone || customer?.phone || "",
        }

        // 2. Validate address is complete
        if (!addressData.address_1 || !addressData.city) {
          setError("لطفاً آدرس و شهر را وارد کنید")
          setLoading(false)
          return
        }

        console.log('[Checkout Pre-Zarinpal] Saving address to cart...')

        // 3. Save address to cart BEFORE redirecting to Zarinpal
        const updatedCart = await updateCart({
          shipping_address: addressData,
          billing_address: addressData,
        })

        console.log('[VERIFY] cart.shipping_address after update:', 
          updatedCart?.shipping_address)

        // 4. If still null, stop
        if (!updatedCart?.shipping_address?.address_1) {
          setError("خطا در ذخیره آدرس. لطفاً دوباره تلاش کنید.")
          setLoading(false)
          return
        }

        // 5. Save customer name
        if (customer && (formData.first_name !== customer.first_name || formData.last_name !== customer.last_name)) {
          try { await updateCustomer({ first_name: formData.first_name, last_name: formData.last_name }) } catch { /* silent */ }
        }

        // 5b. Save address to customer address book (Zarinpal path) — using server action with proper auth
        try {
          const result = await addAddressToCustomerBook({
            first_name: formData.first_name,
            last_name: formData.last_name,
            address_1: formData.address_1,
            postal_code: formData.postal_code,
            city: formData.city,
            province: formData.province,
            country_code: "ir",
            phone: formData.phone,
          })
          console.log("[ADDR-SAVE] result:", JSON.stringify(result))
        } catch (e: any) {
          console.error("[ADDR-SAVE-ERROR]", e?.message, e?.stack)
        }

        // 6. Set shipping method
        if (selectedShipping) {
          await setShippingMethod({ cartId: cart.id, shippingMethodId: selectedShipping })
        }

        // 7. Create payment session via custom endpoint that bypasses Medusa's
        // createPaymentSessionsWorkflow (which crashes in createPaymentAccountHolderStep
        // for logged-in users due to container key mismatch).
        // The provider_id is hardcoded to "pp_zarinpal_zarinpal" on both the
        // client-side (cart.ts) and server-side (route.ts) to guarantee the
        // correct DI container key is used.
        let pc = cart.payment_collection
        if (!pc) pc = await createPaymentCollection(cart.id)
        if (pc) {
          // Pass cart_id so backend can fallback to cart.total
          // if payment_collection.amount is 0
          await createZarinpalPaymentSession(pc.id, cart.id)
        }

        // 8. Verify cart has address before redirect
        const verifyCart = await retrieveCart(cart.id)
        console.log('[Checkout Pre-Zarinpal] cart.shipping_address:', JSON.stringify(verifyCart?.shipping_address))

        if (!verifyCart?.shipping_address?.address_1) {
          console.error('[Checkout] ABORT: shipping_address is still empty after all steps!')
          setError('آدرس تحویل تکمیل نشده است')
          setLoading(false)
          return
        }

        // 9. Call Zarinpal payment API
        const res = await fetch(
          `${MEDUSA_BACKEND_URL}/store/payment/zarinpal`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-publishable-api-key": PUBLISHABLE_KEY,
            },
            credentials: "include",
            body: JSON.stringify({
              cart_id: cart.id,
              mobile: formData.phone,
            }),
          }
        )

        const data = await res.json()

        if (!res.ok || !data.success) {
          setError(data.message || "خطا در اتصال به درگاه پرداخت زرین‌پال")
          setLoading(false)
          return
        }

        window.location.href = data.payment_url
        return
      } catch (err: any) {
        setError("خطا در اتصال به درگاه پرداخت زرین‌پال")
        setLoading(false)
        return
      }
    }

    // ─── Default (COD, Medusa providers): standard order flow ──────
    try {
      await updateCart({ shipping_address: { first_name: formData.first_name, last_name: formData.last_name, address_1: formData.address_1, address_2: "", postal_code: formData.postal_code, city: formData.city, country_code: "ir", province: formData.province, phone: formData.phone } })

      // Save address to customer address book (COD/default path) — using server action with proper auth
      try {
        const result = await addAddressToCustomerBook({
          first_name: formData.first_name,
          last_name: formData.last_name,
          address_1: formData.address_1,
          postal_code: formData.postal_code,
          city: formData.city,
          province: formData.province,
          country_code: "ir",
          phone: formData.phone,
        })
        console.log("[ADDR-SAVE] result:", JSON.stringify(result))
      } catch (e: any) {
        console.error("[ADDR-SAVE-ERROR]", e?.message, e?.stack)
      }

      if (customer && (formData.first_name !== customer.first_name || formData.last_name !== customer.last_name)) { try { await updateCustomer({ first_name: formData.first_name, last_name: formData.last_name }) } catch { /* silent */ } }
      if (selectedShipping) await setShippingMethod({ cartId: cart.id, shippingMethodId: selectedShipping })
      let pc = cart.payment_collection; if (!pc) pc = await createPaymentCollection(cart.id)
      if (pc && selectedPayment && !cart.payment_collection?.payment_sessions?.find((s: any) => s.provider_id === selectedPayment)) await createPaymentSession(pc.id, selectedPayment)
      await initiatePaymentSession(cart, { provider_id: selectedPayment })
      await placeOrder() // redirects to /order/{id}/confirmed internally
    } catch (err: any) { setError(err.message || "خطا در ثبت سفارش") }
    finally { setLoading(false) }
  }

  const getPrice = (o: HttpTypes.StoreCartShippingOption): number | null => {
    if (o.price_type === "flat") return o.amount ?? null
    if (calculatedPrices[o.id]) return calculatedPrices[o.id]
    return null
  }

  const shippingIcon = (o: HttpTypes.StoreCartShippingOption) => { const c = (o as any)?.type?.code || ""; return shippingIcons[c] || defaultShippingIcon }
  const canSubmit = !!selectedPayment && !!selectedShipping && !loading

  // Payment section state
  const hasShippingMethod = !!cart?.shipping_methods?.length || !!selectedShipping
  const paymentDisabled = !hasShippingMethod

  return (
    <>
      <div className="w-full max-w-6xl mx-auto" dir="rtl">
        <div className="mb-6"><Heading level="h1" className="text-xl md:text-2xl font-bold text-gray-900">صفحه پرداخت</Heading></div>

        <div className="grid grid-cols-1 lg:grid-cols-[60%_40%] gap-6">
          {/* RIGHT COLUMN (60%) — Address + Shipping */}
          <div className="flex flex-col gap-4 order-1">
            {/* Address */}
            <SectionCard icon={<MapPin className="w-5 h-5" />} iconBg="bg-amber-50" iconColor="text-amber-600" title="آدرس تحویل">
              {/* Improvement 2: Error banner */}
              {formError && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4 flex items-center gap-3">
                  <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
                  <p className="text-red-700 text-sm font-medium">{formError}</p>
                  <button onClick={() => setFormError(null)} className="mr-auto text-red-400 hover:text-red-600">✕</button>
                </div>
              )}

              {/* Saved address cards — only when customer has addresses */}
              {customer?.addresses && (customer.addresses?.length ?? 0) > 0 && !showNewForm && (
                <div className="mb-4">
                  <p className="text-xs font-medium text-gray-700 mb-3">از آدرس‌های ذخیره‌شده انتخاب کنید:</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {customer.addresses.map((addr) => {
                      const isSelected = formData.address_1 === addr.address_1 && formData.postal_code === addr.postal_code
                      return (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => {
                            setShowNewForm(false)
                            setFormData(prev => ({
                              ...prev,
                              province: addr.province || "",
                              city: addr.city || "",
                              postal_code: addr.postal_code || "",
                              address_1: addr.address_1 || "",
                            }))
                          }}
                          className={`text-right w-full p-3 rounded-xl border transition-all duration-200 group ${
                            isSelected
                              ? "border-amber-500 bg-amber-50/50 shadow-sm shadow-amber-100"
                              : "border-gray-100 bg-white hover:border-amber-300 hover:shadow-md hover:-translate-y-0.5"
                          }`}
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex items-start gap-2 min-w-0 flex-1">
                              <MapPin className={`w-4 h-4 mt-0.5 shrink-0 ${isSelected ? "text-amber-500" : "text-gray-300"}`} />
                              <div className="flex flex-col min-w-0">
                                <span className="text-sm font-bold text-gray-900 truncate">{addr.province && `${addr.province}، `}{addr.city}</span>
                                <span className="text-xs text-gray-400 mt-0.5">کد پستی: {addr.postal_code}</span>
                                <span className="text-xs text-gray-600 mt-0.5 line-clamp-1">{addr.address_1}</span>
                              </div>
                            </div>
                            <div className="flex gap-1 mr-2 shrink-0">
                              <span className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-amber-100 transition-colors">
                                <svg className="w-3 h-3 text-gray-400 hover:text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
                              </span>
                              <span className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-red-50 transition-colors">
                                <svg className="w-3 h-3 text-gray-400 hover:text-red-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                              </span>
                            </div>
                          </div>
                        </button>
                      )
                    })}
                    {/* Add new address button */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewForm(true)
                        setFormData(prev => ({ ...prev, province: "", city: "", postal_code: "", address_1: "" }))
                      }}
                      className="text-right w-full p-3 rounded-xl border-2 border-dashed border-gray-200 hover:border-amber-400 bg-white hover:bg-amber-50/50 transition-all duration-200 group"
                    >
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-gray-50 flex items-center justify-center group-hover:bg-amber-100 transition-colors">
                          <svg className="w-3.5 h-3.5 text-gray-400 group-hover:text-amber-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
                        </div>
                        <span className="text-sm font-medium text-gray-500 group-hover:text-amber-600">افزودن آدرس جدید</span>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* Address form — shown when no saved addresses, or "add new" was clicked */}
              {(!customer?.addresses || (customer.addresses?.length ?? 0) === 0 || showNewForm) && (
                <>
                  <div className="grid grid-cols-3 gap-3 mb-3">
                    <FormField label="نام" name="first_name" value={formData.first_name} onChange={handleChange} error={formErrors.first_name} required icon={<User className="w-3.5 h-3.5" />} placeholder="علی" submitted={submitted} />
                    <FormField label="نام خانوادگی" name="last_name" value={formData.last_name} onChange={handleChange} error={formErrors.last_name} required icon={<User className="w-3.5 h-3.5" />} placeholder="محمدی" submitted={submitted} />
                    <FormField label="شماره موبایل" name="phone" value={formData.phone} onChange={handleChange} error={formErrors.phone} required icon={<Phone className="w-3.5 h-3.5" />} placeholder="09123456789" dir="ltr" readOnly={!!formData.phone} submitted={submitted} />
                  </div>
                  <div className="grid grid-cols-3 gap-3 mb-3">
                    <IranCombobox label="استان" placeholder="انتخاب استان" options={provinceOptions} value={formData.province} onChange={handleProvinceChange} name="province" required error={provinceError || (submitted && !formData.province ? 'لطفاً استان را انتخاب کنید' : '')} />
                    <IranCombobox label="شهرستان / شهر" placeholder={formData.province ? "انتخاب شهرستان" : "ابتدا استان را انتخاب کنید"} options={cityOptions} value={formData.city} onChange={handleCityChange} name="city" required disabled={!formData.province} error={cityError || (submitted && !formData.city ? 'لطفاً شهر را انتخاب کنید' : '')} />
                    <FormField label="کد پستی" name="postal_code" value={formData.postal_code} onChange={handleChange} error={formErrors.postal_code} required icon={<Hash className="w-3.5 h-3.5" />} placeholder="1234567890" dir="ltr" submitted={submitted} />
                  </div>
                  <div className="mb-3"><FormField label="آدرس دقیق" name="address_1" value={formData.address_1} onChange={handleChange} error={formErrors.address_1} required icon={<MapPin className="w-3.5 h-3.5" />} placeholder="خیابان ولیعصر، کوچه گلستان، پلاک ۵" className="w-full" multiline submitted={submitted} /></div>
                </>
              )}

              {/* Back to saved addresses link — only when "add new" form is shown */}
              {showNewForm && (customer?.addresses ?? []).length > 0 && (
                <button type="button" onClick={() => setShowNewForm(false)} className="text-xs text-amber-600 hover:text-amber-800 font-medium mb-3 inline-flex items-center gap-1">
                  <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
                  بازگشت به آدرس‌های ذخیره‌شده
                </button>
              )}
              <IsSameAddress checked={true} onChange={() => {}} />
            </SectionCard>

            {/* Shipping */}
            <SectionCard icon={<Truck className="w-5 h-5" />} iconBg="bg-blue-50" iconColor="text-blue-600" title="روش ارسال">
              {!addressReady ? (
                <div className="text-center py-6 px-4 bg-gray-50 rounded-xl border border-gray-200">
                  <MapPin className="w-8 h-8 text-gray-300 mx-auto mb-2" /><p className="text-sm text-gray-500">ابتدا استان و شهر را انتخاب کنید</p>
                </div>
              ) : loadingShipping ? (
                <div className="flex items-center justify-center py-6"><Loader className="animate-spin text-gray-400 w-6 h-6" /><span className="mr-3 text-sm text-gray-500">در حال بارگذاری...</span></div>
              ) : shippingOptions.length === 0 ? (
                <div className="text-center py-6 px-4 bg-amber-50 rounded-xl border border-amber-200">
                  <Truck className="w-8 h-8 text-amber-400 mx-auto mb-2" /><p className="text-sm font-medium text-amber-800">برای این آدرس روش ارسالی موجود نیست</p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {shippingOptions.map((opt) => {
                    const price = getPrice(opt); const sel = opt.id === selectedShipping; const dis = opt.price_type === "calculated" && price === null
                    return (
                      <label key={opt.id} className={clx("flex items-center justify-between p-3.5 rounded-xl border-2 cursor-pointer transition-all", sel ? "border-amber-500 bg-amber-50/50 shadow-sm" : dis ? "border-gray-100 bg-gray-50 opacity-60 cursor-not-allowed" : "border-gray-200 bg-white hover:border-amber-300")}>
                        <div className="flex items-center gap-2.5">
                          <input type="radio" name="shipping" value={opt.id} checked={sel} onChange={() => { if (!dis) handleShippingSelect(opt.id) }} className="accent-amber-500 w-4 h-4" />
                          <div className={clx("w-8 h-8 rounded-lg flex items-center justify-center shrink-0", sel ? "bg-amber-100 text-amber-600" : "bg-gray-100 text-gray-500")}>{shippingIcon(opt)}</div>
                          <div><p className={clx("text-sm font-semibold", sel ? "text-amber-700" : "text-gray-900")}>{opt.name}</p><p className="text-xs text-gray-400">{(opt as any)?.type?.description || ""}</p></div>
                        </div>
                        <span className={clx("text-xs font-bold whitespace-nowrap", price === 0 ? "text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-lg" : "text-gray-900")}>
                          {price === 0 ? "رایگان" : price !== null ? convertToLocale({ amount: price, currency_code: cart?.currency_code }) : opt.price_type === "flat" ? convertToLocale({ amount: opt.amount ?? 0, currency_code: cart?.currency_code }) : "\u2014"}
                        </span>
                      </label>
                    )
                  })}
                </div>
              )}
              {shippingError && <ErrorMessage error={shippingError} data-testid="shipping-error" />}
            </SectionCard>
          </div>

          {/* LEFT COLUMN (40%) — Cart + Payment + Agreement + Button */}
          <div className="flex flex-col gap-4 order-2">
            <SectionCard icon={<ShoppingCart className="w-5 h-5" />} iconBg="bg-orange-50" iconColor="text-orange-600" title="خلاصه سبد خرید">
              <ItemsPreviewTemplate cart={cart} />
              <div className="mt-4 pt-4 border-t border-gray-100"><CartTotals totals={cart} /></div>
              <div className="mt-4"><DiscountCode cart={cart} /></div>
            </SectionCard>

            {/* Improvement 1: Payment — always rendered, always visible, controlled via CSS */}
            <section
              className={`rounded-2xl border bg-white p-5 shadow-sm transition-all duration-300 ${
                paymentDisabled ? "opacity-50 pointer-events-none select-none" : "opacity-100"
              }`}
              aria-disabled={paymentDisabled}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-blue-500" />
                  <h3 className="font-bold text-gray-800">روش پرداخت</h3>
                </div>
              </div>

              {!paymentFetched && hasShippingMethod ? (
                <div className="flex items-center justify-center py-4">
                  <Loader className="animate-spin text-gray-400 w-5 h-5" />
                  <span className="mr-2 text-sm text-gray-500">در حال بارگذاری...</span>
                </div>
              ) : paymentProviders.length === 0 && paymentFetched ? (
                <div className="text-center py-4 px-4 bg-amber-50 rounded-xl border border-amber-200">
                  <CreditCard className="w-6 h-6 text-amber-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-amber-800">روش پرداختی تعریف نشده</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {paymentProviders.length === 0 ? (
                    // Before shipping: show placeholder cards structure
                    Array.from({ length: 2 }).map((_, i) => (
                      <div key={i} className="flex items-center gap-3 p-4 rounded-xl border-2 border-gray-200 bg-gray-50">
                        <div className="w-4 h-4 rounded-full border-2 border-gray-300" />
                        <CreditCard className="w-5 h-5 text-gray-400" />
                        <span className="font-medium text-gray-400">{i === 0 ? 'پرداخت اینترنتی' : 'پرداخت در محل'}</span>
                      </div>
                    ))
                  ) : (
                    <>
                      {/* Standard Medusa payment providers (from /store/payment/methods) */}
                      {paymentProviders.map(provider => {
                        // Use title from API response if available, fallback to paymentInfoMap
                        const title = (provider as any).title || paymentInfoMap[provider.id]?.title || provider.id
                        return (
                          <label key={provider.id}
                            className={`flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                              selectedPayment === provider.id
                                ? 'border-blue-500 bg-blue-50'
                                : 'border-gray-200 hover:border-gray-300 bg-gray-50'
                            }`}
                          >
                            <input
                              type="radio"
                              name="payment_provider"
                              value={provider.id}
                              checked={selectedPayment === provider.id}
                              onChange={() => handlePaymentSelect(provider.id)}
                              className="accent-blue-500"
                            />
                            {isManual(provider.id) ? (
                              <Banknote className="w-5 h-5 text-green-500" />
                            ) : (
                              <CreditCard className="w-5 h-5 text-blue-500" />
                            )}
                            <span className="font-medium text-gray-700">{title}</span>
                          </label>
                        )
                      })}

                      {/* Custom payment methods from payment_settings metadata */}
                      {/* Show ALL custom methods that are enabled and not already shown as standard providers */}
                      {customPaymentMethods
                        .filter(m => m.enabled && !paymentProviders.some(p => p.id === m.provider_id || p.id === m.id))
                        .map(method => {
                          const Icon = method.id === "zarinpal" ? CreditCard : CreditCard
                          return (
                            <label key={method.id}
                              className={`flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                                selectedPayment === method.id
                                  ? 'border-blue-500 bg-blue-50'
                                  : 'border-gray-200 hover:border-gray-300 bg-gray-50'
                              }`}
                            >
                              <input
                                type="radio"
                                name="payment_provider"
                                value={method.id}
                                checked={selectedPayment === method.id}
                                onChange={() => handlePaymentSelect(method.id)}
                                className="accent-blue-500"
                              />
                              <Icon className="w-5 h-5 text-blue-500" />
                              <div className="flex-1">
                                <span className="font-medium text-gray-700">{method.title}</span>
                                <p className="text-xs text-gray-400 mt-0.5">{method.description}</p>
                              </div>
                              {method.mode && (
                                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                                  method.mode === "sandbox" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"
                                }`}>
                                  {method.mode === "sandbox" ? "تست" : "واقعی"}
                                </span>
                              )}
                            </label>
                          )
                        })}
                    </>
                  )}
                </div>
              )}
              {paymentError && <ErrorMessage error={paymentError} data-testid="payment-error" />}
            </section>

            {/* Agreement */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4">
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-100">
                  <Text className="text-xs text-amber-800 leading-6">
                    با کلیک روی ثبت سفارش،{" "}
                    <button type="button" onClick={() => setTermsOpen(true)} className="text-amber-600 underline hover:text-amber-700 font-medium">شرایط و قوانین فروشگاه</button>{" "}
                    را خوانده‌ام و می‌پذیرم
                  </Text>
                </div>
              </div>
            </div>

            {/* Submit */}
            {error && <ErrorMessage error={error} data-testid="checkout-error" />}
            <button type="button" onClick={handleCompleteOrder} disabled={!canSubmit}
              className={clx("w-full h-14 rounded-2xl text-base font-bold transition-all duration-200 flex items-center justify-center gap-2",
                canSubmit ? "bg-gradient-to-l from-green-500 to-emerald-600 text-white shadow-lg shadow-emerald-200 hover:shadow-xl hover:opacity-90 active:scale-[0.99]" : "bg-gray-200 text-gray-400 cursor-not-allowed")}>
              {loading ? <><Loader2 className="animate-spin w-5 h-5" /><span>در حال پردازش...</span></> : <><ShoppingBag className="w-5 h-5" /><span>تکمیل سفارش</span></>}
            </button>
          </div>
        </div>
      </div>
      <TermsModal open={termsOpen} onClose={() => setTermsOpen(false)} />
    </>
  )
}