import { getHomeBrandsSection } from "@lib/data/content";
import TrustedBrandsSlider from "./TrustedBrandsSlider";

/**
 * G45 — server component: reads the CMS «برندها» homepage section (settings +
 * brand list already resolved live by the backend at /store/content/home).
 *
 * There is NO hardcoded brand array anymore. A missing/disabled/empty section
 * returns null → the section NEVER renders (same hide-don't-break contract as
 * NewArrivals — no mock, no empty cards, no white screen).
 */
export default async function TrustedBrands() {
  const section = await getHomeBrandsSection();
  if (!section || !section.is_enabled || section.brands.length === 0) return null;

  return <TrustedBrandsSlider title={section.title} brands={section.brands} />;
}
