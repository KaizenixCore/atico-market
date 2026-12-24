/**
 * G63-TOROB-4-IMG — integration: mapVariantToTorobProduct روی محصول نمونه.
 */
import { mapVariantToTorobProduct } from "../feed"
import type { TorobConfig } from "../config"

const CONFIG: TorobConfig = {
  price_unit: "rial",
  api_hostname: "api.aticomarket.com",
  storefront_url: "https://aticomarket.com",
  product_path_prefix: "/ir/products/",
  seller_name: null,
  seller_city: null,
}

describe("G63-TOROB-4-IMG mapVariantToTorobProduct image_links", () => {
  it("همهٔ image_links نرمال، مطلق و بدون کاراکتر غیرمجاز هستند", () => {
    const product: any = {
      id: "prod_mnd",
      title: "کانسیلر ام ان دی",
      handle: "mnd-concealer-301-5ml",
      status: "published",
      created_at: "2026-01-01T00:00:00.000Z",
      thumbnail:
        "https://api.aticomarket.com/static/1790252478971-Untitled design.png",
      images: [
        {
          url: "https://api.aticomarket.com/static/1791244799328-L'DORA HERBAL MOISTURIZING CREAM.webp",
          rank: 0,
        },
        {
          url: "https://api.aticomarket.com/static/1791243098334-L%C3%A2%C2%80%C2%99DORA%20HERBAL%20daily%20hair%20shampoo1.webp",
          rank: 1,
        },
        { url: "/static/relative-pic.webp", rank: 2 },
        { url: "javascript:alert(1)", rank: 3 },
      ],
    }
    const variant: any = {
      id: "variant_1",
      manage_inventory: true,
      inventory_quantity: 3,
      calculated_price: {
        calculated_amount: 6500000,
        original_amount: 7000000,
        currency_code: "irr",
      },
    }

    const { product: out } = mapVariantToTorobProduct(product, variant, CONFIG)

    // حداکثر ۶ تصویر + javascript: حذف شده
    expect(out.image_links.length).toBe(3)
    // همه مطلق و https
    for (const u of out.image_links) {
      expect(u.startsWith("https://")).toBe(true)
      // کاراکتر غیرمجاز WHATWG نباید وجود داشته باشد
      expect(/[^A-Za-z0-9\-._~!$&'()*+,;=:@/?%#[\]]/.test(u)).toBe(false)
      // فاصلهٔ خام نباید باشد
      expect(/\s/.test(u)).toBe(false)
      // باید URL معتبر باشد
      expect(() => new URL(u)).not.toThrow()
    }

    // rank حفظ می‌شود: rank 0 اول. آپوستروف همیشه %27 می‌شود (برخی کلاینت‌ها
    // URL را در محل ' می‌برند → ۴۰۴ روی فید واقعی) و فاصله → %20.
    expect(out.image_links[0]).toContain("L%27DORA%20HERBAL%20MOISTURIZING")
    // نسبی → مطلق
    expect(out.image_links).toContain("https://api.aticomarket.com/static/relative-pic.webp")
    // javascript: حذف
    expect(out.image_links.some((u) => u.includes("javascript"))).toBe(false)
  })

  it("fallback thumbnail وقتی images خالی است (با فاصله → encode)", () => {
    const product: any = {
      id: "prod_2",
      title: "تست",
      handle: "test",
      status: "published",
      created_at: "2026-01-01T00:00:00.000Z",
      thumbnail: "https://api.aticomarket.com/static/Untitled design.png",
    }
    const variant: any = {
      id: "variant_2",
      manage_inventory: true,
      inventory_quantity: 1,
      calculated_price: { calculated_amount: 100000, currency_code: "irr" },
    }
    const { product: out, warnings } = mapVariantToTorobProduct(product, variant, CONFIG)
    expect(out.image_links).toEqual([
      "https://api.aticomarket.com/static/Untitled%20design.png",
    ])
    expect(warnings.some((w) => w.type === "no_image")).toBe(false)
  })

  it("تصویر کاملاً نامعتبر → warning no_image", () => {
    const product: any = {
      id: "prod_3",
      title: "تست",
      handle: "test3",
      status: "published",
      created_at: "2026-01-01T00:00:00.000Z",
      thumbnail: "javascript:alert(1)",
    }
    const variant: any = {
      id: "variant_3",
      manage_inventory: true,
      inventory_quantity: 1,
      calculated_price: { calculated_amount: 100000, currency_code: "irr" },
    }
    const { product: out, warnings } = mapVariantToTorobProduct(product, variant, CONFIG)
    expect(out.image_links).toEqual([])
    expect(warnings.some((w) => w.type === "no_image")).toBe(true)
  })
})
