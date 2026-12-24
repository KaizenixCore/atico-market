import Link from "next/link"

const categories = [
  {
    title: "موبایل و تبلت",
    subtitle: "جدیدترین گوشی‌ها",
    icon: "📱",
    href: "/ir/store",
  },
  {
    title: "لپ‌تاپ و کامپیوتر",
    subtitle: "حرفه‌ای و اقتصادی",
    icon: "💻",
    href: "/ir/store",
  },
  {
    title: "هدفون و گجت",
    subtitle: "هوشمند و کاربردی",
    icon: "🎧",
    href: "/ir/store",
  },
  {
    title: "لوازم خانگی",
    subtitle: "مدرن و باکیفیت",
    icon: "🏠",
    href: "/ir/store",
  },
  {
    title: "مد و پوشاک",
    subtitle: "استایل روز",
    icon: "👕",
    href: "/ir/store",
  },
  {
    title: "اکسسوری",
    subtitle: "خاص و جذاب",
    icon: "⌚",
    href: "/ir/store",
  },
]

const products = [
  {
    title: "گوشی موبایل آتیکو X Pro",
    category: "موبایل",
    price: "۲۸,۹۰۰,۰۰۰",
    oldPrice: "۳۲,۵۰۰,۰۰۰",
    badge: "پرفروش",
    image: "📱",
  },
  {
    title: "لپ‌تاپ سبک AticoBook Air",
    category: "لپ‌تاپ",
    price: "۴۸,۷۰۰,۰۰۰",
    oldPrice: "۵۳,۰۰۰,۰۰۰",
    badge: "تخفیف ویژه",
    image: "💻",
  },
  {
    title: "هدفون بی‌سیم Noise Cancel",
    category: "گجت",
    price: "۳,۹۵۰,۰۰۰",
    oldPrice: "۴,۸۰۰,۰۰۰",
    badge: "جدید",
    image: "🎧",
  },
  {
    title: "ساعت هوشمند Atico Watch 5",
    category: "اکسسوری",
    price: "۶,۴۰۰,۰۰۰",
    oldPrice: "۷,۹۰۰,۰۰۰",
    badge: "محبوب",
    image: "⌚",
  },
  {
    title: "اسپیکر بلوتوثی قدرتمند",
    category: "صوتی",
    price: "۲,۴۹۰,۰۰۰",
    oldPrice: "۳,۱۰۰,۰۰۰",
    badge: "ارسال سریع",
    image: "🔊",
  },
  {
    title: "کیبورد مکانیکال RGB",
    category: "کامپیوتر",
    price: "۱,۸۹۰,۰۰۰",
    oldPrice: "۲,۳۵۰,۰۰۰",
    badge: "گیمینگ",
    image: "⌨️",
  },
  {
    title: "مانیتور ۲۷ اینچ Full HD",
    category: "کامپیوتر",
    price: "۹,۸۰۰,۰۰۰",
    oldPrice: "۱۱,۴۰۰,۰۰۰",
    badge: "اقتصادی",
    image: "🖥️",
  },
  {
    title: "دوربین امنیتی هوشمند",
    category: "خانه هوشمند",
    price: "۲,۹۹۰,۰۰۰",
    oldPrice: "۳,۷۰۰,۰۰۰",
    badge: "پیشنهادی",
    image: "📷",
  },
]

const features = [
  {
    title: "ارسال سریع",
    text: "تحویل سریع سفارش‌ها در کمترین زمان",
    icon: "🚚",
  },
  {
    title: "ضمانت اصالت",
    text: "کالاهای اصل با گارانتی معتبر",
    icon: "✅",
  },
  {
    title: "پرداخت امن",
    text: "پرداخت مطمئن و قابل پیگیری",
    icon: "🔐",
  },
  {
    title: "پشتیبانی حرفه‌ای",
    text: "همراه شما قبل و بعد از خرید",
    icon: "🎧",
  },
]

export default function Home() {
  return (
    <main dir="rtl" className="bg-[#f6f7fb] text-slate-900">
      {/* Top announcement */}
      <section className="bg-slate-950 text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-3 text-sm md:flex-row">
          <p>🔥 جشنواره افتتاحیه آتیکو مارکت؛ تخفیف‌های ویژه محصولات منتخب</p>
          <p className="text-slate-300">ارسال سریع | ضمانت اصالت | پشتیبانی تخصصی</p>
        </div>
      </section>

      {/* Hero */}
      <section className="mx-auto grid max-w-7xl gap-5 px-4 py-6 lg:grid-cols-[2fr_1fr]">
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-l from-slate-950 via-slate-900 to-indigo-950 p-8 text-white shadow-2xl md:p-12">
          <div className="absolute -left-20 -top-20 h-72 w-72 rounded-full bg-indigo-500/30 blur-3xl" />
          <div className="absolute -bottom-24 right-20 h-80 w-80 rounded-full bg-cyan-400/20 blur-3xl" />

          <div className="relative z-10 max-w-2xl">
            <span className="mb-5 inline-flex rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm backdrop-blur">
              فروشگاه مدرن آتیکو مارکت
            </span>

            <h1 className="text-4xl font-black leading-[1.35] md:text-6xl">
              خرید هوشمند،
              <br />
              سریع و مطمئن
            </h1>

            <p className="mt-5 max-w-xl text-base leading-8 text-slate-200 md:text-lg">
              تجربه خریدی مدرن با محصولات تستی، طراحی شیک، رابط کاربری سریع و ساختاری حرفه‌ای بر پایه Medusa و Next.js.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/ir/store"
                className="rounded-2xl bg-white px-6 py-3 font-bold text-slate-950 transition hover:bg-slate-100"
              >
                مشاهده محصولات
              </Link>

              <Link
                href="/ir/store"
                className="rounded-2xl border border-white/25 px-6 py-3 font-bold text-white transition hover:bg-white/10"
              >
                تخفیف‌های امروز
              </Link>
            </div>
          </div>

          <div className="relative z-10 mt-10 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
              <strong className="block text-2xl">+۱۲۰</strong>
              <span className="text-sm text-slate-300">محصول تستی</span>
            </div>
            <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
              <strong className="block text-2xl">۲۴/۷</strong>
              <span className="text-sm text-slate-300">پشتیبانی</span>
            </div>
            <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
              <strong className="block text-2xl">IRR</strong>
              <span className="text-sm text-slate-300">ریال/تومان</span>
            </div>
          </div>
        </div>

        <div className="grid gap-5">
          <div className="overflow-hidden rounded-[2rem] bg-white p-7 shadow-xl">
            <span className="rounded-full bg-red-100 px-3 py-1 text-sm font-bold text-red-600">
              پیشنهاد شگفت‌انگیز
            </span>
            <h2 className="mt-5 text-2xl font-black">هدفون بی‌سیم حرفه‌ای</h2>
            <p className="mt-2 leading-7 text-slate-500">
              کیفیت صدای عالی، باتری قدرتمند و طراحی سبک.
            </p>
            <div className="my-6 flex justify-center text-8xl">🎧</div>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-sm text-slate-400 line-through">۴,۸۰۰,۰۰۰ تومان</p>
                <p className="text-2xl font-black text-red-600">۳,۹۵۰,۰۰۰ تومان</p>
              </div>
              <Link href="/ir/store" className="rounded-xl bg-slate-950 px-4 py-3 text-sm font-bold text-white">
                خرید
              </Link>
            </div>
          </div>

          <div className="rounded-[2rem] bg-gradient-to-l from-orange-500 to-red-500 p-7 text-white shadow-xl">
            <p className="text-sm font-bold opacity-90">تخفیف محدود</p>
            <h3 className="mt-2 text-2xl font-black">تا ۴۰٪ تخفیف ویژه افتتاحیه</h3>
            <p className="mt-2 text-sm opacity-90">
              محصولات منتخب آتیکو مارکت را با قیمت ویژه ببینید.
            </p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-7xl px-4 py-4">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {features.map((item) => (
            <div key={item.title} className="flex items-center gap-4 rounded-3xl bg-white p-5 shadow-sm">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-2xl">
                {item.icon}
              </div>
              <div>
                <h3 className="font-black">{item.title}</h3>
                <p className="mt-1 text-sm leading-6 text-slate-500">{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 py-10">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <p className="font-bold text-indigo-600">دسته‌بندی‌ها</p>
            <h2 className="mt-2 text-3xl font-black">خرید بر اساس دسته‌بندی</h2>
          </div>
          <Link href="/ir/store" className="hidden rounded-xl bg-white px-4 py-2 text-sm font-bold shadow-sm md:block">
            مشاهده همه
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {categories.map((cat) => (
            <Link
              href={cat.href}
              key={cat.title}
              className="group rounded-3xl bg-white p-5 text-center shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-slate-100 text-4xl transition group-hover:bg-indigo-50">
                {cat.icon}
              </div>
              <h3 className="mt-4 font-black">{cat.title}</h3>
              <p className="mt-1 text-sm text-slate-500">{cat.subtitle}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Products */}
      <section className="mx-auto max-w-7xl px-4 py-8">
        <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="font-bold text-red-600">محصولات تستی</p>
            <h2 className="mt-2 text-3xl font-black">پرفروش‌ترین محصولات آتیکو</h2>
          </div>

          <div className="flex flex-wrap gap-2">
            <button className="rounded-xl bg-slate-950 px-4 py-2 text-sm font-bold text-white">همه</button>
            <button className="rounded-xl bg-white px-4 py-2 text-sm font-bold shadow-sm">موبایل</button>
            <button className="rounded-xl bg-white px-4 py-2 text-sm font-bold shadow-sm">لپ‌تاپ</button>
            <button className="rounded-xl bg-white px-4 py-2 text-sm font-bold shadow-sm">گجت</button>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
            <article
              key={product.title}
              className="group overflow-hidden rounded-[1.7rem] bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-2xl"
            >
              <div className="relative flex h-56 items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-8xl">
                <span className="absolute right-4 top-4 rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white">
                  {product.badge}
                </span>
                <span className="transition duration-300 group-hover:scale-110">{product.image}</span>
              </div>

              <div className="p-5">
                <p className="text-sm font-bold text-indigo-600">{product.category}</p>
                <h3 className="mt-2 min-h-14 text-lg font-black leading-7">{product.title}</h3>

                <div className="mt-4">
                  <p className="text-sm text-slate-400 line-through">{product.oldPrice} تومان</p>
                  <p className="mt-1 text-xl font-black text-slate-950">{product.price} تومان</p>
                </div>

                <div className="mt-5 grid grid-cols-[1fr_auto] gap-2">
                  <Link
                    href="/ir/store"
                    className="rounded-xl bg-slate-950 px-4 py-3 text-center text-sm font-bold text-white transition hover:bg-indigo-700"
                  >
                    مشاهده و خرید
                  </Link>
                  <button className="rounded-xl border border-slate-200 px-4 py-3 text-lg transition hover:bg-slate-50">
                    ♡
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Promo banners */}
      <section className="mx-auto grid max-w-7xl gap-5 px-4 py-10 lg:grid-cols-2">
        <div className="rounded-[2rem] bg-gradient-to-l from-indigo-700 to-slate-950 p-8 text-white shadow-xl">
          <p className="font-bold text-indigo-200">آتیکو مارکت</p>
          <h2 className="mt-3 text-3xl font-black leading-[1.4]">خرید دیجیتال با تجربه‌ای سریع و مدرن</h2>
          <p className="mt-3 max-w-lg leading-8 text-slate-200">
            طراحی شده برای فروشگاهی حرفه‌ای، سریع، امن و آماده توسعه.
          </p>
          <Link href="/ir/store" className="mt-6 inline-flex rounded-2xl bg-white px-6 py-3 font-bold text-slate-950">
            شروع خرید
          </Link>
        </div>

        <div className="rounded-[2rem] bg-gradient-to-l from-emerald-600 to-teal-700 p-8 text-white shadow-xl">
          <p className="font-bold text-emerald-100">ضمانت خرید</p>
          <h2 className="mt-3 text-3xl font-black leading-[1.4]">کالاهای اصل با پشتیبانی تخصصی</h2>
          <p className="mt-3 max-w-lg leading-8 text-emerald-50">
            محصولات تستی امروز، محصولات واقعی فردا؛ ساختار آماده رشد آتیکو.
          </p>
          <Link href="/ir/store" className="mt-6 inline-flex rounded-2xl bg-white px-6 py-3 font-bold text-emerald-700">
            مشاهده دسته‌بندی‌ها
          </Link>
        </div>
      </section>

      {/* Newsletter */}
      <section className="mx-auto max-w-7xl px-4 pb-14 pt-4">
        <div className="rounded-[2rem] bg-white p-8 text-center shadow-sm md:p-12">
          <h2 className="text-3xl font-black">به باشگاه مشتریان آتیکو بپیوندید</h2>
          <p className="mx-auto mt-3 max-w-2xl leading-8 text-slate-500">
            برای دریافت تخفیف‌ها، پیشنهادهای ویژه و اخبار محصولات جدید، شماره موبایل خود را وارد کنید.
          </p>

          <div className="mx-auto mt-7 flex max-w-xl flex-col gap-3 rounded-2xl bg-slate-100 p-2 md:flex-row">
            <input
              dir="rtl"
              placeholder="شماره موبایل شما"
              className="min-h-12 flex-1 rounded-xl border-0 bg-white px-4 text-right outline-none"
            />
            <button className="rounded-xl bg-slate-950 px-6 py-3 font-bold text-white">
              عضویت
            </button>
          </div>
        </div>
      </section>
    </main>
  )
}
