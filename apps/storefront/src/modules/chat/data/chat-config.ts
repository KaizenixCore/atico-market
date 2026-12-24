/**
 * ATICO-CHAT-P3 — پیکربندی مسیر مشاوره پوست و مو (فقط فرانت، فقط dev).
 * ساختار تایپ‌شده: سوالات، گزینه‌ها، آیکون و کلمات کلیدی از این فایل خوانده
 * می‌شوند؛ نه هاردکد در کامپوننت.
 * قانون: کلیک گزینه‌ها هیچ درخواستی به بک‌اند نمی‌فرستند؛ در نهایت فقط یک
 * پیام با metadata type consult_result ارسال می‌شود.
 */

export type ConsultDomain = "skin" | "hair"

export interface ConsultOption {
  id: string
  label: string
  icon: string // نام کامپوننت lucide-react
  keywords: string[] // مترادف فارسی + انگلیسی + ترکیب‌های کلیدی (فیلد keywords پیام نهایی)
}

export interface ConsultStep {
  id: string
  question: string
  type: "single" | "multi"
  maxSelect?: number // فقط وقتی type === "multi" معنی دارد
  options: ConsultOption[]
}

export interface ConsultFlow {
  domain: ConsultDomain
  title: string
  steps: ConsultStep[]
}

/** گزینهٔ همیشه موجود برای تایپ آزاد (حفظ‌شده از نسخه قبلی). */
export const CUSTOM_QUESTION_LABEL = "سوال دیگه دارم"

export type ChatStarterId = "consult" | "order" | "expert" | "custom"
export function isConsultStarter(starterId: string): starterId is ChatStarterId {
  return starterId === "consult"
}

const BUDGET_OPTIONS: ConsultOption[] = [
  {
    id: "budget_under_300k",
    label: "زیر ۳۰۰ هزار تومان",
    icon: "Minus",
    keywords: [
      "زیر ۳۰۰ هزار",
      "۳۰۰ هزار تومان",
      "کمتر از ۳۰۰۰۰۰ تومان",
      "under 300k",
      "below 300k toman",
    ],
  },
  {
    id: "budget_300k_700k",
    label: "۳۰۰ تا ۷۰۰ هزار تومان",
    icon: "Circle",
    keywords: [
      "۳۰۰ تا ۷۰۰ هزار",
      "۳۰۰–۷۰۰ هزار تومان",
      "between 300k and 700k",
      "miyan 300 ta 700 hazar",
    ],
  },
  {
    id: "budget_over_700k",
    label: "بالای ۷۰۰ هزار تومان",
    icon: "Plus",
    keywords: [
      "بالای ۷۰۰ هزار",
      "بیشتر از ۷۰۰ هزار تومان",
      "above 700k",
      "more than 700k toman",
    ],
  },
]

export const CONSULT_FLOWS: ConsultFlow[] = [
  {
    domain: "skin",
    title: "مشاوره پوست",
    steps: [
      {
        id: "skin_type",
        question: "نوع پوست شما چیه؟",
        type: "single",
        options: [
          {
            id: "dry",
            label: "خشک",
            icon: "Droplet",
            keywords: ["خشک", "خوشک", "dry skin", "skin dry", "کم‌رطوبت"],
          },
          {
            id: "oily",
            label: "چرب",
            icon: "Sun",
            keywords: ["چرب", "روغن‌پر", "oily skin", "sebum", "چمک"],
          },
          {
            id: "combination",
            label: "مختلط",
            icon: "Wind",
            keywords: ["مختلط", "مخلوط", "combination skin", "تی و خشک"],
          },
          {
            id: "normal",
            label: "نرمال",
            icon: "CheckCircle",
            keywords: ["نرمال", "عادی", "normal skin", "متعادل"],
          },
          {
            id: "sensitive",
            label: "حساس",
            icon: "AlertTriangle",
            keywords: ["حساس", "sensitive", "آلرژیک", "بسیار حساس"],
          },
          {
            id: "dont_know",
            label: "نمی‌دانم",
            icon: "HelpCircle",
            keywords: ["نمی‌دانم", "نمی دانم", "unknown", "بدانم نه"],
          },
        ],
      },
      {
id: "skin_concern",
question: "دغدقه‌ی پوست شما چی است؟ (بیشترین ۳ مورد)",
type: "multi",
maxSelect: 3,
options: [
  {
    id: "acne",
    label: "جوش",
    icon: "AlertTriangle",
    keywords: ["جوش", "آکنه", "acne", "سالیسیلیک", "نیاسینامید"],
  },
  {
    id: "spot",
    label: "لک",
    icon: "Target",
    keywords: ["لک", "رنگ پوست", "dark spot", "hyperpigmentation"],
  },
  {
    id: "wrinkle",
    label: "چین‌وچروک",
    icon: "Layers",
    keywords: ["چین‌وچروک", "چین و چروک", "wrinkle", "fine lines"],
  },
  {
    id: "dehydration",
    label: "کم‌آبی",
    icon: "Droplet",
    keywords: ["کم‌آبی", "کم آب", "سکته", "dehydration", "مرطوب‌سازی"],
  },
  {
    id: "pores",
    label: "منافذ باز",
    icon: "Eye",
    keywords: ["منافذ باز", "پراژ", "pores", "بزرگ بودن منافذ"],
  },
  {
    id: "redness",
    label: "قرمزی",
    icon: "Thermometer",
    keywords: ["قرمزی", "redness", "rosacea"],
  },
  {
    id: "dark_circles",
    label: "دور چشم",
    icon: "Moon",
    keywords: ["دور چشم", "سیانور", "dark circles", "under eye"],
  },
],
},
{
  id: "skin_product",
  question: "محصول مدنظر شما چیست؟",
  type: "multi",
  options: [
    {
      id: "cleanser",
      label: "شوینده",
      icon: "Droplets",
      keywords: ["شوینده", "فوم", "cleanser", "face wash"],
    },
    { id: "serum", label: "سرم", icon: "Wand", keywords: ["سرم", "serum"] },
    {
      id: "moisturizer",
      label: "مرطوب‌کننده",
      icon: "Hand",
      keywords: ["مرطوب‌کننده", "کرم مرطوب‌کننده", "moisturizer", "cream"],
    },
    {
      id: "sunscreen",
      label: "ضدآفتاب",
      icon: "Sun",
      keywords: ["ضدآفتاب", "سنسکرین", "sunscreen", "spf"],
    },
    { id: "mask", label: "ماسک", icon: "UserCircle", keywords: ["ماسک", "mask"] },
    {
      id: "routine",
      label: "روتین کامل",
      icon: "LayoutList",
      keywords: ["روتین", "روتین کامل", "routine"],
    },
  ],
},
{
  id: "skin_condition",
  question: "شرایط خاص؟",
  type: "multi",
  options: [
    {
      id: "pregnancy",
      label: "بارداری-شیردهی",
      icon: "Baby",
      keywords: ["بارداری", "شیردهی", "pregnancy", "breastfeeding"],
    },
    {
      id: "fragrance",
      label: "حساسیت به عطر",
      icon: "ShieldAlert",
      keywords: ["عطر", "parfum", "بدون عطر", "حساسیت به عطر"],
    },
    {
      id: "medication",
      label: "داروی پوستی",
      icon: "Pill",
      keywords: ["داروی پوستی", "topical", "دارو", "مرهم"],
    },
    { id: "none", label: "هیچکدام", icon: "X", keywords: ["هیچکدام", "none"] },
  ],
},
{
  id: "budget",
  question: "بودجه‌ی شما چقدر است؟",
  type: "single",
  options: BUDGET_OPTIONS,
},
],
},
{
  domain: "hair",
  title: "مشاوره مو",
  steps: [
    {
      id: "hair_type",
      question: "نوع مو شما چیه؟",
      type: "single",
      options: [
        { id: "straight", label: "صاف", icon: "Minus", keywords: ["صاف", "straight"] },
        {
          id: "wavy",
          label: "موج‌دار",
          icon: "Wind",
          keywords: ["موج‌دار", "موج دار", "wavy"],
        },
        { id: "curly", label: "فر", icon: "Zap", keywords: ["فر", "curly", "coily"] },
      ],
    },
    {
      id: "scalp_type",
      question: "پوست سر شما چیه؟",
      type: "single",
      options: [
        {
          id: "oily",
          label: "چرب",
          icon: "Droplet",
          keywords: ["چرب", "oily scalp", "sebum"],
        },
        { id: "dry", label: "خشک", icon: "Sun", keywords: ["خشک", "dry scalp"] },
        {
          id: "normal",
          label: "نرمال",
          icon: "CheckCircle",
          keywords: ["نرمال", "normal scalp"],
        },
        {
          id: "dandruff",
          label: "شوره",
          icon: "AlertTriangle",
          keywords: ["شوره", "dandruff"],
        },
        { id: "itchy", label: "خارش", icon: "Zap", keywords: ["خارش", "itchy"] },
      ],
    },
    {
      id: "hair_concern",
      question: "دغدقه‌ی مو شما چی است؟ (بیشترین ۳ مورد)",
      type: "multi",
      maxSelect: 3,
      options: [
        {
          id: "loss",
          label: "ریزش",
          icon: "TrendingDown",
          keywords: ["ریزش", "ریزش مو", "hair loss", "alopecia"],
        },
        {
          id: "dandruff_hair",
          label: "مخورده",
          icon: "Layers",
          keywords: ["مخورده", "شوره", "dandruff", "flakes"],
        },
        { id: "volume", label: "وز", icon: "TrendingUp", keywords: ["وز", "volume", "حجم مو"] },
        { id: "dryness", label: "خشکی", icon: "Droplet", keywords: ["خشکی", "dry hair", "مو خشک"] },
        {
          id: "flatness",
          label: "کم‌پشتی",
          icon: "Minus",
          keywords: ["کم‌پشتی", "flat hair", "بی‌حجمی"],
        },
        {
          id: "dullness",
          label: "بی‌حالتی",
          icon: "Moon",
          keywords: ["بی‌حالتی", "dull", "بدون تم"],
        },
      ],
    },
    {
      id: "hair_history",
      question: "سابقه؟",
      type: "multi",
      options: [
        {
          id: "color",
          label: "رنگ-دکلره",
          icon: "Wand",
          keywords: ["رنگ", "دکلره", "color", "bleach"],
        },
        {
          id: "keratin",
          label: "کراتین",
          icon: "List",
          keywords: ["لاتینه", "کراتین", "keratin"],
        },
        { id: "heat", label: "حرارت", icon: "Thermometer", keywords: ["حرارت", "heat", "straightener"] },
        { id: "none", label: "هیچکدام", icon: "X", keywords: ["هیچکدام", "none"] },
      ],
    },
    {
      id: "budget",
      question: "بودجه‌ی شما چقدر است؟",
      type: "single",
      options: BUDGET_OPTIONS,
    },
  ],
},
]