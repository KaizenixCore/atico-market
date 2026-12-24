import { Metadata } from "next"
import { buildAlternates } from "@lib/seo"
import HeroSlider from "@modules/home/components/atico-home/HeroSlider"
import ServiceBenefits from "@modules/home/components/atico-home/ServiceBenefits"
import CategoriesSection from "@modules/home/components/atico-home/CategoriesSection"
import AmazingOffers from "@modules/home/components/atico-home/AmazingOffers"
import InspiringBanners from "@modules/home/components/atico-home/InspiringBanners"
import BestSellers from "@modules/home/components/atico-home/BestSellers"
import ShopByRoom from "@modules/home/components/atico-home/ShopByRoom"
import NewArrivals from "@modules/home/components/atico-home/NewArrivals"
import TrustedBrands from "@modules/home/components/atico-home/TrustedBrands"
import MagazineSection from "@modules/home/components/atico-home/MagazineSection"
import AticoTrustReviews from "@modules/home/components/atico-home/AticoTrustReviews"
import { getHomeHeroSlides } from "@lib/data/content"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ countryCode: string }>
}): Promise<Metadata> {
  const { countryCode } = await params

  const { canonical, languages } = await buildAlternates(countryCode, "")

  return {
    title: "آتیکو مارکت | خریدی آسان و مطمئن",
    description:
      "فروشگاه آنلاین آتیکو مارکت؛ خرید لوازم خانگی و برقی با بهترین قیمت، ارسال سریع و پشتیبانی مطمئن.",
    alternates: { canonical, languages },
    openGraph: {
      title: "آتیکو مارکت | خریدی آسان و مطمئن",
      description:
        "فروشگاه آنلاین آتیکو مارکت؛ خرید لوازم خانگی و برقی با بهترین قیمت، ارسال سریع و پشتیبانی مطمئن.",
      type: "website",
      url: canonical,
      locale: "fa_IR",
      siteName: "آتیکو مارکت",
    },
    twitter: {
      card: "summary",
      title: "آتیکو مارکت | خریدی آسان و مطمئن",
      description:
        "فروشگاه آنلاین آتیکو مارکت؛ خرید لوازم خانگی و برقی با بهترین قیمت، ارسال سریع و پشتیبانی مطمئن.",
    },
  }
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ countryCode: string }>
}) {
  const { countryCode } = await params

  const heroSlides = await getHomeHeroSlides()

  return (
    <main
      dir="rtl"
      className="min-h-screen overflow-x-hidden bg-[#f5f6f8]"
    >
      {/* Hero باید تمام‌عرض باقی بماند */}
      <HeroSlider slides={heroSlides} />

      {/* محتوای اصلی صفحه */}
      <div className="mx-auto w-full max-w-[1440px] space-y-6 px-3 py-4 sm:px-4 md:space-y-8 lg:px-6 lg:py-6">
        <ServiceBenefits />

        <CategoriesSection />

        <AmazingOffers countryCode={countryCode} />

        <InspiringBanners />

        <BestSellers countryCode={countryCode} />

        <ShopByRoom />

        <NewArrivals countryCode={countryCode} />

        {/* G45 — «برندها»: live CMS section (auto/manual), resolved by the
            backend at /store/content/home. Hidden entirely when disabled/empty. */}
        <TrustedBrands />

        <MagazineSection />

        <AticoTrustReviews />
      </div>
    </main>
  )
}