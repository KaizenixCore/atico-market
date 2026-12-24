export function formatJalaliDateTime(
  dateInput: string | Date | null | undefined
): string {
  if (!dateInput) return "—";
  
  try {
    const date = new Date(dateInput);
    
    // بررسی معتبر بودن تاریخ
    if (isNaN(date.getTime())) return "—";
    
    // تبدیل به timezone ایران + تقویم شمسی
    const formatter = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      calendar: 'persian',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    
    return formatter.format(date);
  } catch (error) {
    console.error('Date formatting error:', error);
    return "—";
  }
}

// برای مواقعی که فقط تاریخ میخوای (بدون ساعت)
export function formatJalaliDateOnly(
  dateInput: string | Date | null | undefined
): string {
  if (!dateInput) return "—";
  
  try {
    const date = new Date(dateInput);
    
    if (isNaN(date.getTime())) return "—";
    
    const formatter = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      calendar: 'persian',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    
    return formatter.format(date);
  } catch (error) {
    console.error('Date formatting error:', error);
    return "—";
  }
}