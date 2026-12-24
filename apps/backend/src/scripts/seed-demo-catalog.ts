import { MedusaContainer } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  ModuleRegistrationName,
  ProductStatus,
} from "@medusajs/framework/utils"
import {
  createProductsWorkflow,
  linkProductsToSalesChannelWorkflow,
} from "@medusajs/medusa/core-flows"
import { SPEC_ATTRIBUTES_MODULE } from "../modules/spec-attributes"

// E1-c — DEMO catalog seed (36 products across 4 categories + spec attrs).
// Rules: NO raw SQL (products via createProductsWorkflow, sales-channel via
// linkProductsToSalesChannelWorkflow, specs via SpecAttributeService);
// no schema change; idempotent (list-then-create); only demo-* handles created;
// amount = toman * 10 (irr, baseline washer amount=80000000); unit ONLY for
// type=number; is_filterable everywhere; no filterable text attribute.

const DEFAULT_SALES_CHANNEL_ID = "sc_01KV6S42G25VF0QA43M01NRKQ5"
const DEFAULT_SHIPPING_PROFILE_ID = "sp_01KV6S42D68FWHMPRXJ79NFCM2"
const DEMO_THUMBNAIL = `${(process.env.MEDIA_PUBLIC_BASE || "http://localhost:9000").replace(/\/+$/, "")}/static/1786067558617-images.jpeg`

type CategoryKey = "wash" | "fridge" | "tv" | "dish"

const CATEGORY_IDS: Record<CategoryKey, string> = {
  wash: "pcat_01KZBB518TN0NN42NXGKMPCNB4", // ماشین لباسشویی
  fridge: "pcat_01KZBB6R8XR5KDR1737HDC0636", // یخچال و فریزر
  tv: "pcat_01KZBB8MHHB2F4VC9ZRVYHP4J2", // تلویزیون
  dish: "pcat_01KZBB1HER344K9M4NGVSCKKZ8", // ماشین ظرفشویی
}

const GROUPS: { name: string; slug: string; sort_order: number }[] = [
  { name: "عمومی", slug: "common", sort_order: 1 },
  { name: "ماشین لباسشویی", slug: "washer", sort_order: 2 },
  { name: "یخچال و فریزر", slug: "fridge", sort_order: 3 },
  { name: "تلویزیون", slug: "tv", sort_order: 4 },
  { name: "ماشین ظرفشویی", slug: "dishwasher", sort_order: 5 },
]

type AttrDef = {
  group: string
  name: string
  slug: string
  type: "select" | "multiselect" | "number" | "text" | "boolean"
  unit: string | null
  sort_order: number
}

const ATTRS: AttrDef[] = [
  // عمومی (مشترک)
  { group: "common", name: "رنگ", slug: "color", type: "select", unit: null, sort_order: 1 },
  { group: "common", name: "کلاس مصرف انرژی", slug: "energy-class", type: "select", unit: null, sort_order: 2 },
  { group: "common", name: "گارانتی", slug: "warranty", type: "select", unit: null, sort_order: 3 },
  // ماشین لباسشویی
  { group: "washer", name: "ظرفیت شست و شو", slug: "wash-capacity", type: "select", unit: null, sort_order: 1 },
  { group: "washer", name: "دور موتور", slug: "motor-rpm", type: "number", unit: "دور در دقیقه", sort_order: 2 },
  { group: "washer", name: "نوع درب", slug: "door-type", type: "select", unit: null, sort_order: 3 },
  { group: "washer", name: "سیستم بخارشویی", slug: "steam", type: "select", unit: null, sort_order: 4 },
  { group: "washer", name: "اتصال هوشمند", slug: "smart", type: "select", unit: null, sort_order: 5 },
  // یخچال و فریزر
  { group: "fridge", name: "حجم کل", slug: "fridge-capacity", type: "number", unit: "لیتر", sort_order: 1 },
  { group: "fridge", name: "نوع یخچال", slug: "fridge-type", type: "select", unit: null, sort_order: 2 },
  { group: "fridge", name: "سیستم خنک کننده", slug: "cooling", type: "select", unit: null, sort_order: 3 },
  { group: "fridge", name: "آبسردکن", slug: "water-dispenser", type: "select", unit: null, sort_order: 4 },
  // تلویزیون
  { group: "tv", name: "اندازه صفحه", slug: "screen-size", type: "select", unit: null, sort_order: 1 },
  { group: "tv", name: "رزولوشن", slug: "resolution", type: "select", unit: null, sort_order: 2 },
  { group: "tv", name: "نوع پنل", slug: "panel-type", type: "select", unit: null, sort_order: 3 },
  { group: "tv", name: "سیستم عامل", slug: "os", type: "select", unit: null, sort_order: 4 },
  { group: "tv", name: "نرخ نوسازی", slug: "refresh-rate", type: "number", unit: "هرتز", sort_order: 5 },
  // ماشین ظرفشویی
  { group: "dishwasher", name: "ظرفیت", slug: "dish-capacity", type: "select", unit: null, sort_order: 1 },
  { group: "dishwasher", name: "تعداد برنامه", slug: "programs", type: "number", unit: "عدد", sort_order: 2 },
  { group: "dishwasher", name: "خشک کن", slug: "dryer", type: "select", unit: null, sort_order: 3 },
]

// Catalog values only for select attributes (number attrs keep raw numeric_value on the product row)
const VALUES: Record<string, { value: string; slug: string }[]> = {
  color: [
    { value: "سفید", slug: "white" },
    { value: "نقره ای", slug: "silver" },
    { value: "مشکی", slug: "black" },
    { value: "استیل", slug: "steel" },
    { value: "طلایی", slug: "gold" },
  ],
  "energy-class": [
    { value: "A+++", slug: "a3plus" },
    { value: "A++", slug: "a2plus" },
    { value: "A+", slug: "a1plus" },
    { value: "A", slug: "a" },
  ],
  warranty: [
    { value: "۱۸ ماهه", slug: "18-months" },
    { value: "۲۴ ماهه", slug: "24-months" },
    { value: "۳۶ ماهه", slug: "36-months" },
  ],
  "wash-capacity": [
    { value: "۸ کیلویی", slug: "8kg" },
    { value: "۱۰ کیلویی", slug: "10kg" },
    { value: "۱۲ کیلویی", slug: "12kg" },
    { value: "۱۴ کیلویی", slug: "14kg" },
    { value: "۱۶ کیلویی", slug: "16kg" },
  ],
  "door-type": [
    { value: "درب از جلو", slug: "front-load" },
    { value: "درب از بالا", slug: "top-load" },
  ],
  steam: [
    { value: "دارد", slug: "yes" },
    { value: "ندارد", slug: "no" },
  ],
  smart: [
    { value: "دارد", slug: "yes" },
    { value: "ندارد", slug: "no" },
  ],
  "fridge-type": [
    { value: "ساید بای ساید", slug: "side-by-side" },
    { value: "دوقلو", slug: "twin" },
    { value: "دو درب", slug: "double-door" },
    { value: "تک درب", slug: "single-door" },
  ],
  cooling: [
    { value: "نوفراست", slug: "no-frost" },
    { value: "فریزری", slug: "static" },
  ],
  "water-dispenser": [
    { value: "دارد", slug: "yes" },
    { value: "ندارد", slug: "no" },
  ],
  "screen-size": [
    { value: "۴۳ اینچ", slug: "43-inch" },
    { value: "۵۰ اینچ", slug: "50-inch" },
    { value: "۵۵ اینچ", slug: "55-inch" },
    { value: "۶۵ اینچ", slug: "65-inch" },
    { value: "۷۵ اینچ", slug: "75-inch" },
  ],
  resolution: [
    { value: "Full HD", slug: "full-hd" },
    { value: "4K", slug: "4k" },
    { value: "8K", slug: "8k" },
  ],
  "panel-type": [
    { value: "LED", slug: "led" },
    { value: "QLED", slug: "qled" },
    { value: "OLED", slug: "oled" },
  ],
  os: [
    { value: "Android TV", slug: "android" },
    { value: "WebOS", slug: "webos" },
    { value: "Tizen", slug: "tizen" },
    { value: "Google TV", slug: "google" },
  ],
  "dish-capacity": [
    { value: "۱۲ نفره", slug: "12-person" },
    { value: "۱۴ نفره", slug: "14-person" },
    { value: "۱۵ نفره", slug: "15-person" },
  ],
  dryer: [
    { value: "دارد", slug: "yes" },
    { value: "ندارد", slug: "no" },
  ],
}

type ProductDef = {
  handle: string
  title: string
  sku: string
  brand: string
  cat: CategoryKey
  priceToman: number
  // attrSlug -> value slug (select) or raw number (number attrs); includes common (color/energy-class/warranty)
  specs: Record<string, string | number>
}

// Every select value below intentionally appears on >= 2 products so facet counts are meaningful.
const PRODUCTS: ProductDef[] = [
  // ── ماشین لباسشویی (۱۰) ──
  { handle: "demo-uw-8120", title: "ماشین لباسشویی ۸ کیلویی یونیوا UW-8120", sku: "DEMO-UW-8120", brand: "یونیوا", cat: "wash", priceToman: 12_000_000, specs: { color: "white", "energy-class": "a2plus", warranty: "18-months", "wash-capacity": "8kg", "motor-rpm": 1200, "door-type": "front-load", steam: "no", smart: "no" } },
  { handle: "demo-uw-1015", title: "ماشین لباسشویی ۱۰ کیلویی یونیوا UW-1015", sku: "DEMO-UW-1015", brand: "یونیوا", cat: "wash", priceToman: 15_000_000, specs: { color: "white", "energy-class": "a3plus", warranty: "18-months", "wash-capacity": "10kg", "motor-rpm": 1400, "door-type": "front-load", steam: "yes", smart: "no" } },
  { handle: "demo-uw-1220", title: "ماشین لباسشویی ۱۲ کیلویی یونیوا UW-1220", sku: "DEMO-UW-1220", brand: "یونیوا", cat: "wash", priceToman: 18_000_000, specs: { color: "silver", "energy-class": "a3plus", warranty: "18-months", "wash-capacity": "12kg", "motor-rpm": 1400, "door-type": "front-load", steam: "yes", smart: "yes" } },
  { handle: "demo-uw-1460", title: "ماشین لباسشویی ۱۴ کیلویی یونیوا UW-1460", sku: "DEMO-UW-1460", brand: "یونیوا", cat: "wash", priceToman: 22_000_000, specs: { color: "black", "energy-class": "a3plus", warranty: "18-months", "wash-capacity": "14kg", "motor-rpm": 1600, "door-type": "front-load", steam: "yes", smart: "yes" } },
  { handle: "demo-lg-f4", title: "ماشین لباسشویی ۱۶ کیلویی ال جی F4", sku: "DEMO-LG-F4", brand: "ال جی", cat: "wash", priceToman: 24_000_000, specs: { color: "white", "energy-class": "a1plus", warranty: "24-months", "wash-capacity": "16kg", "motor-rpm": 1600, "door-type": "front-load", steam: "yes", smart: "yes" } },
  { handle: "demo-lg-f5", title: "ماشین لباسشویی ۱۰ کیلویی ال جی F5", sku: "DEMO-LG-F5", brand: "ال جی", cat: "wash", priceToman: 22_000_000, specs: { color: "gold", "energy-class": "a2plus", warranty: "24-months", "wash-capacity": "10kg", "motor-rpm": 1400, "door-type": "front-load", steam: "yes", smart: "yes" } },
  { handle: "demo-lg-wt9", title: "ماشین لباسشویی ۱۴ کیلویی ال جی WT9", sku: "DEMO-LG-WT9", brand: "ال جی", cat: "wash", priceToman: 25_000_000, specs: { color: "white", "energy-class": "a2plus", warranty: "24-months", "wash-capacity": "14kg", "motor-rpm": 1200, "door-type": "top-load", steam: "yes", smart: "yes" } },
  { handle: "demo-samsung-ww80", title: "ماشین لباسشویی ۸ کیلویی سامسونگ WW80", sku: "DEMO-SAMSUNG-WW80", brand: "سامسونگ", cat: "wash", priceToman: 16_000_000, specs: { color: "white", "energy-class": "a1plus", warranty: "24-months", "wash-capacity": "8kg", "motor-rpm": 1200, "door-type": "front-load", steam: "no", smart: "no" } },
  { handle: "demo-samsung-ww90", title: "ماشین لباسشویی ۱۶ کیلویی سامسونگ WW90", sku: "DEMO-SAMSUNG-WW90", brand: "سامسونگ", cat: "wash", priceToman: 20_000_000, specs: { color: "silver", "energy-class": "a2plus", warranty: "24-months", "wash-capacity": "16kg", "motor-rpm": 1400, "door-type": "front-load", steam: "yes", smart: "yes" } },
  { handle: "demo-bosch-wat", title: "ماشین لباسشویی ۱۲ کیلویی بوش WAT", sku: "DEMO-BOSCH-WAT", brand: "بوش", cat: "wash", priceToman: 24_000_000, specs: { color: "steel", "energy-class": "a3plus", warranty: "36-months", "wash-capacity": "12kg", "motor-rpm": 1600, "door-type": "top-load", steam: "yes", smart: "yes" } },

  // ── یخچال و فریزر (۱۰) ──
  { handle: "demo-samsung-rs26", title: "یخچال ساید بای ساید سامسونگ RS26", sku: "DEMO-SAMSUNG-RS26", brand: "سامسونگ", cat: "fridge", priceToman: 85_000_000, specs: { color: "steel", "energy-class": "a2plus", warranty: "24-months", "fridge-capacity": 650, "fridge-type": "side-by-side", cooling: "no-frost", "water-dispenser": "yes" } },
  { handle: "demo-samsung-rt22", title: "یخچال دوقلو سامسونگ RT22", sku: "DEMO-SAMSUNG-RT22", brand: "سامسونگ", cat: "fridge", priceToman: 55_000_000, specs: { color: "silver", "energy-class": "a1plus", warranty: "24-months", "fridge-capacity": 480, "fridge-type": "twin", cooling: "no-frost", "water-dispenser": "yes" } },
  { handle: "demo-samsung-rt18", title: "یخچال دو درب سامسونگ RT18", sku: "DEMO-SAMSUNG-RT18", brand: "سامسونگ", cat: "fridge", priceToman: 35_000_000, specs: { color: "white", "energy-class": "a1plus", warranty: "24-months", "fridge-capacity": 380, "fridge-type": "double-door", cooling: "static", "water-dispenser": "no" } },
  { handle: "demo-lg-gr28", title: "یخچال ساید بای ساید ال جی GR28", sku: "DEMO-LG-GR28", brand: "ال جی", cat: "fridge", priceToman: 88_000_000, specs: { color: "silver", "energy-class": "a2plus", warranty: "24-months", "fridge-capacity": 700, "fridge-type": "side-by-side", cooling: "no-frost", "water-dispenser": "yes" } },
  { handle: "demo-lg-gr20", title: "یخچال دوقلو ال جی GR20", sku: "DEMO-LG-GR20", brand: "ال جی", cat: "fridge", priceToman: 52_000_000, specs: { color: "white", "energy-class": "a2plus", warranty: "24-months", "fridge-capacity": 480, "fridge-type": "twin", cooling: "no-frost", "water-dispenser": "yes" } },
  { handle: "demo-lg-single", title: "یخچال تک درب ال جی FR", sku: "DEMO-LG-SINGLE", brand: "ال جی", cat: "fridge", priceToman: 18_000_000, specs: { color: "white", "energy-class": "a", warranty: "24-months", "fridge-capacity": 220, "fridge-type": "single-door", cooling: "static", "water-dispenser": "no" } },
  { handle: "demo-bosch-ksv", title: "یخچال ساید بای ساید بوش KSV", sku: "DEMO-BOSCH-KSV", brand: "بوش", cat: "fridge", priceToman: 78_000_000, specs: { color: "steel", "energy-class": "a3plus", warranty: "36-months", "fridge-capacity": 600, "fridge-type": "side-by-side", cooling: "no-frost", "water-dispenser": "yes" } },
  { handle: "demo-bosch-kgn", title: "یخچال دو درب بوش KGN", sku: "DEMO-BOSCH-KGN", brand: "بوش", cat: "fridge", priceToman: 45_000_000, specs: { color: "steel", "energy-class": "a2plus", warranty: "36-months", "fridge-capacity": 400, "fridge-type": "double-door", cooling: "no-frost", "water-dispenser": "no" } },
  { handle: "demo-univa-fr450", title: "یخچال دوقلو یونیوا FR450", sku: "DEMO-UNIVA-FR450", brand: "یونیوا", cat: "fridge", priceToman: 40_000_000, specs: { color: "gold", "energy-class": "a1plus", warranty: "18-months", "fridge-capacity": 450, "fridge-type": "twin", cooling: "static", "water-dispenser": "yes" } },
  { handle: "demo-univa-fr280", title: "یخچال تک درب یونیوا FR280", sku: "DEMO-UNIVA-FR280", brand: "یونیوا", cat: "fridge", priceToman: 15_000_000, specs: { color: "white", "energy-class": "a", warranty: "18-months", "fridge-capacity": 200, "fridge-type": "single-door", cooling: "static", "water-dispenser": "no" } },

  // ── تلویزیون (۱۰) ──
  { handle: "demo-samsung-qn65", title: "تلویزیون ۶۵ اینچ 4K سامسونگ QN65", sku: "DEMO-SAMSUNG-QN65", brand: "سامسونگ", cat: "tv", priceToman: 95_000_000, specs: { color: "black", "energy-class": "a2plus", warranty: "24-months", "screen-size": "65-inch", resolution: "4k", "panel-type": "qled", os: "tizen", "refresh-rate": 120 } },
  { handle: "demo-samsung-qn55", title: "تلویزیون ۵۵ اینچ 4K سامسونگ QN55", sku: "DEMO-SAMSUNG-QN55", brand: "سامسونگ", cat: "tv", priceToman: 65_000_000, specs: { color: "black", "energy-class": "a2plus", warranty: "24-months", "screen-size": "55-inch", resolution: "4k", "panel-type": "qled", os: "tizen", "refresh-rate": 120 } },
  { handle: "demo-samsung-au75", title: "تلویزیون ۷۵ اینچ 4K سامسونگ AU75", sku: "DEMO-SAMSUNG-AU75", brand: "سامسونگ", cat: "tv", priceToman: 85_000_000, specs: { color: "silver", "energy-class": "a1plus", warranty: "24-months", "screen-size": "75-inch", resolution: "4k", "panel-type": "led", os: "tizen", "refresh-rate": 60 } },
  { handle: "demo-lg-oled55", title: "تلویزیون ۵۵ اینچ 4K ال جی OLED55", sku: "DEMO-LG-OLED55", brand: "ال جی", cat: "tv", priceToman: 88_000_000, specs: { color: "black", "energy-class": "a2plus", warranty: "24-months", "screen-size": "55-inch", resolution: "4k", "panel-type": "oled", os: "webos", "refresh-rate": 120 } },
  { handle: "demo-lg-oled75", title: "تلویزیون ۷۵ اینچ 8K ال جی OLED75", sku: "DEMO-LG-OLED75", brand: "ال جی", cat: "tv", priceToman: 118_000_000, specs: { color: "black", "energy-class": "a1plus", warranty: "24-months", "screen-size": "75-inch", resolution: "8k", "panel-type": "oled", os: "webos", "refresh-rate": 120 } },
  { handle: "demo-lg-ur43", title: "تلویزیون ۴۳ اینچ 4K ال جی UR43", sku: "DEMO-LG-UR43", brand: "ال جی", cat: "tv", priceToman: 25_000_000, specs: { color: "white", "energy-class": "a", warranty: "24-months", "screen-size": "43-inch", resolution: "4k", "panel-type": "led", os: "webos", "refresh-rate": 60 } },
  { handle: "demo-univa-tv50", title: "تلویزیون ۵۰ اینچ Full HD یونیوا TV50", sku: "DEMO-UNIVA-TV50", brand: "یونیوا", cat: "tv", priceToman: 22_000_000, specs: { color: "black", "energy-class": "a1plus", warranty: "18-months", "screen-size": "50-inch", resolution: "full-hd", "panel-type": "led", os: "android", "refresh-rate": 60 } },
  { handle: "demo-univa-tv43", title: "تلویزیون ۴۳ اینچ Full HD یونیوا TV43", sku: "DEMO-UNIVA-TV43", brand: "یونیوا", cat: "tv", priceToman: 12_000_000, specs: { color: "white", "energy-class": "a", warranty: "18-months", "screen-size": "43-inch", resolution: "full-hd", "panel-type": "led", os: "android", "refresh-rate": 60 } },
  { handle: "demo-bosch-tv50", title: "تلویزیون ۵۰ اینچ 4K بوش TV50", sku: "DEMO-BOSCH-TV50", brand: "بوش", cat: "tv", priceToman: 48_000_000, specs: { color: "black", "energy-class": "a2plus", warranty: "36-months", "screen-size": "50-inch", resolution: "4k", "panel-type": "led", os: "google", "refresh-rate": 60 } },
  { handle: "demo-bosch-tv65", title: "تلویزیون ۶۵ اینچ 8K بوش TV65", sku: "DEMO-BOSCH-TV65", brand: "بوش", cat: "tv", priceToman: 68_000_000, specs: { color: "black", "energy-class": "a3plus", warranty: "36-months", "screen-size": "65-inch", resolution: "8k", "panel-type": "led", os: "google", "refresh-rate": 60 } },

  // ── ماشین ظرفشویی (۶) ──
  { handle: "demo-bosch-sms46", title: "ماشین ظرفشویی ۱۴ نفره بوش SMS46", sku: "DEMO-BOSCH-SMS46", brand: "بوش", cat: "dish", priceToman: 40_000_000, specs: { color: "steel", "energy-class": "a3plus", warranty: "36-months", "dish-capacity": "14-person", programs: 6, dryer: "yes" } },
  { handle: "demo-bosch-sms58", title: "ماشین ظرفشویی ۱۵ نفره بوش SMS58", sku: "DEMO-BOSCH-SMS58", brand: "بوش", cat: "dish", priceToman: 45_000_000, specs: { color: "steel", "energy-class": "a3plus", warranty: "36-months", "dish-capacity": "15-person", programs: 6, dryer: "yes" } },
  { handle: "demo-samsung-dw80", title: "ماشین ظرفشویی ۱۴ نفره سامسونگ DW80", sku: "DEMO-SAMSUNG-DW80", brand: "سامسونگ", cat: "dish", priceToman: 32_000_000, specs: { color: "silver", "energy-class": "a2plus", warranty: "24-months", "dish-capacity": "14-person", programs: 5, dryer: "yes" } },
  { handle: "demo-samsung-dw60", title: "ماشین ظرفشویی ۱۲ نفره سامسونگ DW60", sku: "DEMO-SAMSUNG-DW60", brand: "سامسونگ", cat: "dish", priceToman: 22_000_000, specs: { color: "white", "energy-class": "a1plus", warranty: "24-months", "dish-capacity": "12-person", programs: 4, dryer: "no" } },
  { handle: "demo-lg-dfw12", title: "ماشین ظرفشویی ۱۲ نفره ال جی DFW12", sku: "DEMO-LG-DFW12", brand: "ال جی", cat: "dish", priceToman: 24_000_000, specs: { color: "white", "energy-class": "a1plus", warranty: "24-months", "dish-capacity": "12-person", programs: 5, dryer: "yes" } },
  { handle: "demo-univa-dw12", title: "ماشین ظرفشویی ۱۵ نفره یونیوا DW12", sku: "DEMO-UNIVA-DW12", brand: "یونیوا", cat: "dish", priceToman: 15_000_000, specs: { color: "white", "energy-class": "a", warranty: "18-months", "dish-capacity": "15-person", programs: 4, dryer: "no" } },
]

export default async function seedDemoCatalog({ container }: { container: MedusaContainer }) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const productModuleService = container.resolve(ModuleRegistrationName.PRODUCT)
  const specService = container.resolve(SPEC_ATTRIBUTES_MODULE) as any

  const groupIdBySlug = new Map<string, string>()
  const attrIdBySlug = new Map<string, string>()
  const attrTypeBySlug = new Map<string, string>()
  const valueIdBySlug = new Map<string, Map<string, string>>()

  const existingHandles = new Set<string>()
  const prodRes = await productModuleService.listProducts({}, { take: 10000, select: ["id", "handle"] })
  ;(prodRes || []).forEach((p: any) => existingHandles.add(p.handle))
  logger.info(`Existing products loaded: ${existingHandles.size}`)

  // ── S1: Groups (list-then-create) ──
  for (const g of GROUPS) {
    const found = await specService.listSpecAttributeGroups({ slug: g.slug })
    const id = found?.[0]?.id
    if (id) {
      groupIdBySlug.set(g.slug, id)
      logger.info(`Group exists: ${g.slug}`)
    } else {
      const created = await specService.createSpecAttributeGroups([
        { name: g.name, slug: g.slug, sort_order: g.sort_order },
      ])
      groupIdBySlug.set(g.slug, created[0].id)
      logger.info(`Group created: ${g.slug}`)
    }
  }

  // ── S2: Attributes (list-then-create) + S3 values ──
  for (const a of ATTRS) {
    const groupId = groupIdBySlug.get(a.group)!
    const foundAttr = await specService.listSpecAttributes({ slug: a.slug })
    let attrId = foundAttr?.[0]?.id
    if (attrId) {
      attrIdBySlug.set(a.slug, attrId)
      logger.info(`Attribute exists: ${a.slug}`)
    } else {
      const created = await specService.createSpecAttributes([
        {
          group_id: groupId,
          name: a.name,
          slug: a.slug,
          type: a.type,
          unit: a.unit,
          is_filterable: true,
          is_visible: true,
          sort_order: a.sort_order,
          metadata: null,
        },
      ])
      attrId = created[0].id
      attrIdBySlug.set(a.slug, attrId)
      logger.info(`Attribute created: ${a.slug}`)
    }
    attrTypeBySlug.set(a.slug, a.type)

    // values only for select/multiselect
    const valueDefs = VALUES[a.slug]
    if (valueDefs && valueDefs.length > 0) {
      valueIdBySlug.set(a.slug, new Map())
      for (const v of valueDefs) {
        const existing = await specService.listSpecAttributeValues({ attribute_id: attrId, slug: v.slug })
        if (existing?.[0]?.id) {
          valueIdBySlug.get(a.slug)!.set(v.slug, existing[0].id)
        } else {
          const created = await specService.createSpecAttributeValues([
            { attribute_id: attrId, value: v.value, slug: v.slug, numeric_value: null, sort_order: 0 },
          ])
          valueIdBySlug.get(a.slug)!.set(v.slug, created[0].id)
        }
      }
    }
  }

    // ── S4: Products (batches of 6, skip existing handles) ──
  const createdProductIds: string[] = []
  const createdByHandle = new Map<string, string>()
  const toCreate = PRODUCTS.filter((p) => !existingHandles.has(p.handle))
  logger.info(`Products to create: ${toCreate.length} (${PRODUCTS.length - toCreate.length} already exist)`)

  for (let i = 0; i < toCreate.length; i += 6) {
    const batch = toCreate.slice(i, i + 6)
    const batchStart = i + 1
    const batchEnd = i + batch.length
    try {
      const payload: any = {
        products: batch.map((def) => ({
          title: def.title,
          handle: def.handle,
          status: ProductStatus.PUBLISHED,
          thumbnail: DEMO_THUMBNAIL,
          category_ids: [CATEGORY_IDS[def.cat]],
          shipping_profile_id: DEFAULT_SHIPPING_PROFILE_ID,
          metadata: { brand: def.brand, is_demo: true },
          options: [{ title: "نوع", values: ["پیش‌فرض"] }],
          variants: [
            {
              title: "پیش‌فرض",
              sku: def.sku,
              manage_inventory: false,
              allow_backorder: false,
              prices: [{ currency_code: "irr", amount: def.priceToman * 10 }],
            },
          ],
        })),
      }
      const { result } = await createProductsWorkflow(container).run({ input: payload })
      result.forEach((prod: any, idx: number) => {
        createdProductIds.push(prod.id)
        createdByHandle.set(batch[idx].handle, prod.id)
      })
      logger.info(`Batch ${batchStart}-${batchEnd}/${toCreate.length} created (${result.length})`)
    } catch (err: any) {
      logger.error(`Batch ${batchStart}-${batchEnd} FAILED. Aborting.`)
      logger.error(err?.message || String(err))
      throw err
    }
  }

  // ── S5: Link newly created products to Default Sales Channel ──
  if (createdProductIds.length > 0) {
    try {
      await linkProductsToSalesChannelWorkflow(container).run({
        input: { id: DEFAULT_SALES_CHANNEL_ID, add: createdProductIds, remove: [] },
      })
      logger.info(`Linked ${createdProductIds.length} products to sales channel`)
    } catch (err: any) {
      logger.error("Sales-channel linking FAILED. Aborting.")
      logger.error(err?.message || String(err))
      throw err
    }
  }

    // ── S6: Assign spec values (idempotent — skip products that already have rows) ──
  const allProductsRes = await productModuleService.listProducts(
    {},
    { take: 10000, select: ["id", "handle"] }
  )
  const productIdByHandle = new Map<string, string>()
  ;(allProductsRes || []).forEach((p: any) => productIdByHandle.set(p.handle, p.id))

  let assignedCount = 0
  let skippedCount = 0

  for (const def of PRODUCTS) {
    const productId = productIdByHandle.get(def.handle)
    if (!productId) {
      logger.warn(`No product id for handle ${def.handle} — skipping`)
      continue
    }
    const existingRows = await specService.listProductSpecAttributeValues({ product_id: productId })
    if (existingRows && existingRows.length > 0) {
      skippedCount++
      continue
    }

    const rows: any[] = []
    for (const [attrSlug, value] of Object.entries(def.specs)) {
      const attrId = attrIdBySlug.get(attrSlug)
      if (!attrId) {
        logger.warn(`Attribute not found for slug ${attrSlug} (${def.handle})`)
        continue
      }
      const type = attrTypeBySlug.get(attrSlug)
      if (type === "number") {
        rows.push({ product_id: productId, attribute_id: attrId, value_id: null, numeric_value: Number(value) })
      } else {
        const valueId = valueIdBySlug.get(attrSlug)?.get(String(value))
        if (!valueId) {
          logger.warn(`Value not found for ${attrSlug}/${String(value)} (${def.handle})`)
          continue
        }
        rows.push({ product_id: productId, attribute_id: attrId, value_id: valueId })
      }
    }
    if (rows.length > 0) {
      await specService.createProductSpecAttributeValues(rows)
      assignedCount++
    }
  }

  // ── S7: Summary ──
  logger.info("=== SEED DEMO CATALOG COMPLETE ===")
  logger.info(`Products created: ${createdProductIds.length}`)
  logger.info(`Products with spec values assigned: ${assignedCount}`)
  logger.info(`Products skipped (already had spec rows): ${skippedCount}`)
  logger.info(`Groups ensured: ${groupIdBySlug.size} | Attributes ensured: ${attrIdBySlug.size}`)
  logger.info(`Linked to sales channel: ${createdProductIds.length}`)
}