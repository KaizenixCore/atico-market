// ─── Persian Number & Date Formatters ────────────────────────────────────────

const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

/**
 * Convert English numerals to Persian numerals
 */
export function toPersianDigits(num: string | number): string {
  return String(num).replace(/\d/g, (d) => persianDigits[parseInt(d)]);
}

/**
 * Format currency amount to Persian toman display
 *
 * نکته مهم برای آتیکو مارکت:
 * - ارز اصلی فروشگاه تومان است.
 * - مدوسا معمولاً قیمت IRR را به ریال نگه می‌دارد.
 * - پس برای نمایش تومان، amount / 10 می‌کنیم.
 * - اگر ارز EUR یا USD باشد، دیگر آن را در فروشگاه فارسی به یورو/دلار نشان نمی‌دهیم
 *   مگر اینکه صریحاً بخواهی. فعلاً طبق درخواست شما فقط تومان نمایش می‌دهیم.
 */
export function formatCurrency(
  amount: number,
  currencyCode: string = 'IRR',
  useToman: boolean = true
): string {
  const normalizedCurrency = (currencyCode || 'IRR').toLowerCase();

  // اگر مقدار معتبر نبود
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return '—';
  }

  // IRR => ریال به تومان
  if (normalizedCurrency === 'irr' || normalizedCurrency === 'ir') {
    const toman = useToman ? Math.floor(Number(amount) / 10) : Number(amount);

    const formatted = new Intl.NumberFormat('fa-IR', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(toman);

    return `${formatted} تومان`;
  }

  /**
   * اگر قیمت محصول یورو/دلار بود:
   * چون شما گفتی فقط تومان می‌خوای، اینجا یورو/دلار نمایش نمی‌دیم.
   * این باعث می‌شه تو جدول محصولات به‌جای €0.10، پیام واضح ببینی.
   */
  if (normalizedCurrency === 'eur' || normalizedCurrency === 'usd' || normalizedCurrency === 'gbp') {
    return 'قیمت تومان ندارد';
  }

  // حالت fallback برای ارزهای ناشناخته
  const formatted = new Intl.NumberFormat('fa-IR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number(amount));

  return `${formatted} تومان`;
}

/**
 * Format raw toman number
 * مثال: 85000 => ۸۵,۰۰۰ تومان
 */
export function formatToman(amount: number): string {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return '—';
  }

  const formatted = new Intl.NumberFormat('fa-IR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number(amount));

  return `${formatted} تومان`;
}

/**
 * Convert toman to rial for Medusa IRR price
 * مثال: 85000 تومان => 850000 ریال
 */
export function tomanToRial(toman: number | string): number {
  const value = Number(String(toman).replace(/,/g, '').trim());
  if (Number.isNaN(value)) return 0;
  return Math.round(value * 10);
}

/**
 * Convert rial to toman for form display
 * مثال: 850000 ریال => 85000 تومان
 */
export function rialToToman(rial: number | string): number {
  const value = Number(String(rial).replace(/,/g, '').trim());
  if (Number.isNaN(value)) return 0;
  return Math.floor(value / 10);
}

/**
 * Format large numbers with Persian abbreviations
 */
export function formatCompactNumber(num: number): string {
  if (num >= 1_000_000_000) {
    return toPersianDigits((num / 1_000_000_000).toFixed(1)) + ' میلیارد';
  }

  if (num >= 1_000_000) {
    return toPersianDigits((num / 1_000_000).toFixed(1)) + ' میلیون';
  }

  if (num >= 1_000) {
    return toPersianDigits((num / 1_000).toFixed(1)) + ' هزار';
  }

  return toPersianDigits(num);
}

/**
 * Format a number with Persian thousand separators
 */
export function formatNumber(num: number): string {
  return new Intl.NumberFormat('fa-IR').format(num);
}

/**
 * Format date to Persian locale string
 */
export function formatDate(
  dateStr: string | Date,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;

  if (isNaN(date.getTime())) return '—';

  const defaultOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    calendar: 'persian',
    ...options,
  };

  try {
    return new Intl.DateTimeFormat('fa-IR', defaultOptions).format(date);
  } catch {
    // Fallback without Persian calendar
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  }
}

/**
 * Format date with time
 */
export function formatDateTime(dateStr: string | Date): string {
  const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;

  if (isNaN(date.getTime())) return '—';

  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      calendar: 'persian',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
}

/**
 * Format Persian date and time in the format:
 * ۷ تیر ۱۴۰۵، ساعت ۱۴:۳۰
 *
 * با timezone ایران (Asia/Tehran) و اعداد فارسی
 */
export function formatPersianDateTime(dateStr: string | Date): string {
  const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;

  if (isNaN(date.getTime())) return '—';

  try {
    // Convert to Tehran time
    const tehranDate = new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Tehran' }));

    // Format date part with Persian calendar
    const datePart = new Intl.DateTimeFormat('fa-IR', {
      calendar: 'persian',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'Asia/Tehran',
    }).format(tehranDate);

    // Format time part
    const timePart = new Intl.DateTimeFormat('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Tehran',
    }).format(tehranDate);

    return `${datePart}، ساعت ${timePart}`;
  } catch {
    // Fallback
    try {
      const datePart = new Intl.DateTimeFormat('fa-IR', {
        calendar: 'persian',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }).format(date);

      const timePart = new Intl.DateTimeFormat('fa-IR', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);

      return `${datePart}، ساعت ${timePart}`;
    } catch {
      return formatDateTime(dateStr);
    }
  }
}

/**
 * Relative time in Persian
 */
export function formatRelativeTime(dateStr: string | Date): string {
  const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;

  if (isNaN(date.getTime())) return '—';

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSecs < 60) return 'همین الان';
  if (diffMins < 60) return `${toPersianDigits(diffMins)} دقیقه پیش`;
  if (diffHours < 24) return `${toPersianDigits(diffHours)} ساعت پیش`;
  if (diffDays < 7) return `${toPersianDigits(diffDays)} روز پیش`;
  if (diffDays < 30) return `${toPersianDigits(Math.floor(diffDays / 7))} هفته پیش`;
  if (diffDays < 365) return `${toPersianDigits(Math.floor(diffDays / 30))} ماه پیش`;

  return `${toPersianDigits(Math.floor(diffDays / 365))} سال پیش`;
}

/**
 * Get Persian month name
 */
export function getPersianMonth(monthIndex: number): string {
  const months = [
    'فروردین',
    'اردیبهشت',
    'خرداد',
    'تیر',
    'مرداد',
    'شهریور',
    'مهر',
    'آبان',
    'آذر',
    'دی',
    'بهمن',
    'اسفند',
  ];

  return months[monthIndex] || '';
}