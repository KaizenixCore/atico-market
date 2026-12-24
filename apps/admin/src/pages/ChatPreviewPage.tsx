import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  MessageCircle,
  X,
  Send,
  Search,
  User,
  UserCircle2,
  ArrowRight,
  RefreshCw,
  AlertTriangle,
  MoreHorizontal,
  CheckCircle2,
  RotateCcw,
  Trash2,
  Undo2,
  Loader2,
} from 'lucide-react';
import {
  STATUS_CLASSES,
  STATUS_LABEL,
  formatPreviewTime,
  lastMessagePreview,
  toPersianDigits,
  type ChatStatus,
} from '@/lib/chat-preview-data';
import { adminApiFetch } from '@/lib/medusa-client';
import { parseAssistantMessage } from '@/lib/chat/parse-assistant-message';

/**
 * ATICO-CHAT-P2 — پنل گفتگوهای چت، متصل به API واقعی.
 *
 * داده‌ها: GET /admin/chat/conversations و
 * GET /admin/chat/conversations/:id/messages با احراز هویت ادمین
 * (توکن اپراتور از adminApiFetch). هیچ دادهٔ نمونه‌ای جای خطای API
 * را نمی‌گیرد؛ حالت‌های بارگذاری، خالی و خطا هر کدام پیام فارسی خودشان
 * را دارند.
 *
 * وضعیت اتصال:
 *  - فهرست گفتگوها و تاریخچهٔ پیام‌ها: واقعی.
 *  - ارسال پاسخ اپراتور: متصل به POST /admin/chat/conversations/:id/messages
 *    (پاسخ ماندگار در دیتابیس؛ خطای ارسال با پیام خودش نمایش داده می‌شود).
 */

interface ApiConversation {
  id: string;
  status: ChatStatus;
  subject: string | null;
  display_name: string;
  is_guest: boolean;
  unread: number;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_message_role: string | null;
  /** آیا مشتری داخل TTL شش‌ثانیه‌ای تایپ می‌کند؟ (از poll فعلی لیست) */
  typing_customer?: boolean;
  /** فقط در نمای حذف‌شده‌ها (؟status=deleted) پر می‌شود. */
  deleted_at?: string | null;
}

interface ApiMessage {
  id: string;
  role: 'customer' | 'operator' | 'system';
  content: string;
  status: string;
  created_at: string | null;
}

interface ApiConversationSummary {
  id: string;
  status: ChatStatus;
  subject: string | null;
  guest_display_name: string;
  is_guest: boolean;
  created_at: string | null;
  last_message_at: string | null;
}

type ListState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; items: ApiConversation[] };

type MessagesState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  /** گفتگوی نرم‌حذف‌شده: پیام‌ها تا بازیابی در دسترس نیستند (بدون fetch). */
  | { kind: 'deleted' }
  | { kind: 'ready'; items: ApiMessage[]; summary: ApiConversationSummary | null };

/** کلید فیلتر لیست: همه/فعال/پایان‌یافته (سمت کلاینت) + حذف‌شده (سرور). */
type StatusFilterKey = 'all' | 'active' | 'closed' | 'deleted';

/** عملیات روی گفتگو (POST /admin/chat/conversations/:id/status). */
type OpAction = 'close' | 'reopen' | 'delete' | 'restore';

const LIST_LIMIT = 100;
const MESSAGES_LIMIT = 50;

/**
 * فاصلهٔ دریافت خودکار پنل (۴ ثانیه — بازهٔ ۳ تا ۵ ثانیهٔ مجاز).
 * قواعد: فقط تب فعال (visibility)، بدون درخواست هم‌پوشان، بدون پیام تکراری
 * (ادغام بر اساس id) و بدون جابه‌جایی ناخواستهٔ اسکرول (چسبیدن به انتها
 * فقط وقتی کاربر خودش در انتهای صفحه بوده است).
 */
const POLL_INTERVAL_MS = 4000;
/** حداقل فاصلهٔ بین دو درخواست «در حال تایپ» (throttle فقط با timestamp). */
const TYPING_THROTTLE_MS = 3000;
/** فاصلهٔ «چسبیده به انتها» برای تصمیم اسکرول خودکار (پیکسل). */
const NEAR_BOTTOM_PX = 48;
/** حداکثر اعلان‌های هم‌زمان روی صفحه. */
const MAX_TOASTS = 3;

interface PanelToast {
  id: string;
  conversationId: string;
  title: string;
  body: string;
}

function errorMessageOf(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  const status = (error as { status?: number } | null)?.status;
  if (status === 401 || status === 403) {
    return 'دسترسی به گفتگوها امکان‌پذیر نیست. با حساب اپراتور وارد شوید.';
  }
  return fallback;
}

/**
 * پیام خطای عملیات روی گفتگو — تفکیک صریح شبکه / 400 / 404 / 409.
 * پیام‌های 400 از سرور می‌آیند (فارسی و مشخص: از قبل پایان یافته / فقط
 * از closed قابل بازگشایی).
 */
function opErrorMessageOf(error: unknown): string {
  const status = (error as { status?: number } | null)?.status;
  if (status === undefined || status === null) {
    return 'خطای شبکه؛ اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.';
  }
  if (status === 400) return errorMessageOf(error, 'درخواست نامعتبر است.');
  if (status === 404) return 'گفتگو یافت نشد؛ ممکن است قبلاً حذف شده باشد.';
  if (status === 409) return 'گفتگوی فعال دیگری برای این مشتری وجود دارد.';
  if (status === 401 || status === 403) {
    return 'دسترسی به این عملیات امکان‌پذیر نیست. با حساب اپراتور وارد شوید.';
  }
  return errorMessageOf(error, 'عملیات روی گفتگو ناموفق بود. دوباره تلاش کنید.');
}

export function ChatPreviewPage() {
  const [listState, setListState] = useState<ListState>({ kind: 'loading' });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messagesState, setMessagesState] = useState<MessagesState>({ kind: 'idle' });
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('all');
  const [draft, setDraft] = useState('');
  // شمارش صفحهٔ فعلی (برای شمارندهٔ چیپ‌ها فقط وقتی لیست کامل است)
  const [listHasMore, setListHasMore] = useState(false);
  // عملیات وضعیت گفتگو (POST /admin/chat/conversations/:id/status)
  const [opAction, setOpAction] = useState<OpAction | null>(null);
  const [opError, setOpError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  // وضعیت ارسال واقعی پاسخ اپراتور (POST /admin/chat/conversations/:id/messages)
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  // اعلان‌های درون‌برنامه‌ای (اعلان مرورگر فقط با اجازهٔ صریح کاربر — اینجا استفاده نمی‌شود)
  const [toasts, setToasts] = useState<PanelToast[]>([]);

  // ── مراجع polling (بدون رندر مستقیم) ──────────────────────────────
  const listItemsRef = useRef<ApiConversation[]>([]);
  const selectedIdRef = useRef<string | null>(null);
  const pollBusyRef = useRef(false);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  /** true = بعد از رندر بعدی، اسکرول به انتها (پیام تازه یا بازکردن گفتگو). */
  const pendingScrollToBottomRef = useRef(false);
  // کلید idempotency آخرین تلاش ارسال ناموفق — تا retry همان متن همان کلید را نگه دارد.
  const pendingSendRef = useRef<{ conversationId: string; clientId: string; content: string } | null>(null);
  const toastTimersRef = useRef<Map<string, number>>(new Map());
  /** فیلتر جاری برای استفاده در callbackهای polling (بدون وابستگی رندر). */
  const statusFilterRef = useRef<StatusFilterKey>('all');
  /** آخرین زمان ارسال typing اپراتور (throttle فقط با timestamp؛ حداکثر ۱ در ۳ ثانیه). */
  const lastTypingSentAtRef = useRef(0);
  /** اگر typing برای گفتگویی 404 گرفت، برای همان متوقف می‌شود (بدون لوپ). */
  const typingStoppedCidRef = useRef<string | null>(null);
  /** نمای سرور در حال بارگذاری: active (بدون پارامتر) یا deleted (؟status=deleted). */
  const serverViewRef = useRef<'active' | 'deleted'>('active');

  const conversations = listState.kind === 'ready' ? listState.items : [];

  /**
   * بارگذاری فهرست از سرور.
   * @param view "active" فهرست عادی (بدون پارامتر) | "deleted" نمای حذف‌شده‌ها
   *   (؟status=deleted — فقط ردیف‌های نرم‌حذف‌شده).
   */
  const loadConversations = useCallback(async (view: 'active' | 'deleted' = 'active') => {
    setListState({ kind: 'loading' });
    try {
      const qs = view === 'deleted' ? '&status=deleted' : '';
      const response = await adminApiFetch<{
        conversations: ApiConversation[];
        has_more?: boolean;
      }>(`/admin/chat/conversations?limit=${LIST_LIMIT}&offset=0${qs}`);
      const items = Array.isArray(response?.conversations) ? response.conversations : [];
      listItemsRef.current = items;
      serverViewRef.current = view;
      setListHasMore(response?.has_more === true);
      setListState({ kind: 'ready', items });
    } catch (error) {
      setListState({
        kind: 'error',
        message: errorMessageOf(error, 'دریافت فهرست گفتگوها ناموفق بود. دوباره تلاش کنید.'),
      });
    }
  }, []);

  useEffect(() => {
    void loadConversations('active');
  }, [loadConversations]);

  // جابه‌جایی نمای فیلتر: فیلترهای سمت کلاینت فقط لیست حاضر را صافی می‌کنند؛
  // «حذف‌شده» بارگذاری تازه از سرور می‌خواهد.
  useEffect(() => {
    statusFilterRef.current = statusFilter;
    if (statusFilter === 'deleted') {
      void loadConversations('deleted');
    } else if (serverViewRef.current === 'deleted') {
      // برگشت از نمای حذف‌شده به نمای فعال
      void loadConversations('active');
    }
  }, [statusFilter, loadConversations]);

  const loadMessages = useCallback(async (id: string) => {
    // گفتگوی نرم‌حذف‌شده: پیام‌ها تا بازیابی در دسترس نیستند — بدون fetch
    // (مسیر عادی سرور 404 می‌دهد؛ اینجا حالت اختصاصی نمایش داده می‌شود).
    const fromList = listItemsRef.current.find((c) => c.id === id);
    if (fromList?.deleted_at) {
      setMessagesState({ kind: 'deleted' });
      return;
    }
    setMessagesState({ kind: 'loading' });
    try {
      const response = await adminApiFetch<{
        conversation?: ApiConversationSummary | null;
        messages?: ApiMessage[];
        pagination?: { has_more?: boolean };
      }>(`/admin/chat/conversations/${encodeURIComponent(id)}/messages?limit=${MESSAGES_LIMIT}&offset=0`);
      const items = Array.isArray(response?.messages) ? response.messages : [];
      setMessagesState({
        kind: 'ready',
        items,
        summary: response?.conversation ?? null,
      });
    } catch (error) {
      setMessagesState({
        kind: 'error',
        message: errorMessageOf(error, 'دریافت پیام‌ها ناموفق بود. دوباره تلاش کنید.'),
      });
    }
  }, []);

  // بارگذاری پیام‌ها هنگام انتخاب گفتگو
  useEffect(() => {
    selectedIdRef.current = selectedId;
    if (!selectedId) {
      setMessagesState({ kind: 'idle' });
      return;
    }
    // بازکردن گفتگو: نمایش از آخرین پیام (خواستهٔ کاربر هنگام انتخاب)
    pendingScrollToBottomRef.current = true;
    void loadMessages(selectedId);
  }, [selectedId, loadMessages]);

  const selected = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId]
  );

  // ── اعلان درون‌برنامه‌ای ───────────────────────────────────────────
  const dismissToast = useCallback((toastId: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== toastId));
    const timer = toastTimersRef.current.get(toastId);
    if (timer) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(toastId);
    }
  }, []);

  const pushToast = useCallback((toast: PanelToast) => {
    setToasts((prev) => {
      const next = [...prev.filter((t) => t.conversationId !== toast.conversationId), toast];
      return next.length > MAX_TOASTS ? next.slice(next.length - MAX_TOASTS) : next;
    });
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== toast.id));
      toastTimersRef.current.delete(toast.id);
    }, 6000);
    toastTimersRef.current.set(toast.id, timer);
  }, []);

  // پاک‌سازی تایمرها هنگام ترک صفحه
  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  // ── دریافت خودکار (polling) ───────────────────────────────────────
  /** به‌روزرسانی بی‌صدای فهرست + اعلان برای افزایش unread گفتگوهای دیگر. */
  const refreshListSilent = useCallback(async () => {
    try {
      // نمای جاری را نگه می‌دارد: در نمای حذف‌شده فقط همان fetch می‌شود.
      const qs = statusFilterRef.current === 'deleted' ? '&status=deleted' : '';
      const response = await adminApiFetch<{
        conversations: ApiConversation[];
      }>(`/admin/chat/conversations?limit=${LIST_LIMIT}&offset=0${qs}`);
      const items = Array.isArray(response?.conversations) ? response.conversations : [];

      // اعلان فقط برای «افزایش» unread نسبت به آخرین وضعیت شناخته‌شده
      // (بار اول baseline می‌شود تا اعلان انبوه رخ ندهد) و گفتگوی جاری نه.
      const prevById = new Map(listItemsRef.current.map((c) => [c.id, c.unread] as const));
      const selectedNow = selectedIdRef.current;
      for (const conv of items) {
        if (conv.id === selectedNow || conv.unread <= 0) continue;
        const prevUnread = prevById.get(conv.id);
        const isNewConversation = prevUnread === undefined;
        const increased = prevUnread !== undefined && conv.unread > prevUnread;
        if (isNewConversation || increased) {
          pushToast({
            id: `${conv.id}:${conv.unread}`,
            conversationId: conv.id,
            title: 'پیام جدید در گفتگوها',
            body: `${conv.display_name}${conv.last_message_preview ? ' — ' + conv.last_message_preview : ''}`,
          });
        }
      }

      const selectedId = selectedNow;
      const merged = items.map((c) =>
        // گفتگوی بازِ انتخاب‌شده تا پایان این tick صفر نمایش داده می‌شود؛
        // mark-read سرور (handleSelect) مقدار واقعی را صفر کرده است.
        c.id === selectedId && c.unread > 0 ? { ...c, unread: 0 } : c
      );
      listItemsRef.current = merged;
      setListState({ kind: 'ready', items: merged });
    } catch {
      // خطای polling فهرست بی‌صدا نادیده گرفته می‌شود (مثل storefront)
    }
  }, [pushToast]);

  /** به‌روزرسانی بی‌صدای پیام‌های گفتگوی انتخاب‌شده؛ بدون تکرار و بدون پرش اسکرول. */
  const refreshMessagesSilent = useCallback(async (id: string) => {
    try {
      const response = await adminApiFetch<{
        conversation?: ApiConversationSummary | null;
        messages?: ApiMessage[];
      }>(`/admin/chat/conversations/${encodeURIComponent(id)}/messages?limit=${MESSAGES_LIMIT}&offset=0`);
      if (selectedIdRef.current !== id) return; // کاربر در این فاصله گفتگو عوض کرده
      const serverItems = Array.isArray(response?.messages) ? response.messages : [];
      // چسبیدن به انتها فقط وقتی کاربر خودش انتهای صفحه بوده —
      // در غیر این صورت اسکرول او دست‌نخورده می‌ماند (بدون پرش ناخواسته).
      const el = messagesContainerRef.current;
      const wasNearBottom = el
        ? el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR_BOTTOM_PX
        : true;

      setMessagesState((prev) => {
        if (prev.kind !== 'ready' || prev.summary?.id !== id) return prev;
        const prevById = new Map(prev.items.map((m) => [m.id, m] as const));
        // منبع حقیقت: پاسخ سرور؛ برای پیامِ درج‌شدهٔ همین لحظه که created_at
        // هنوز ندارد، مقدار سرور جایگزین می‌شود (رفع null بودن زمان).
        const merged = serverItems.map((m) => {
          const local = prevById.get(m.id);
          if (local && !m.created_at && local.created_at) {
            return { ...m, created_at: local.created_at };
          }
          return m;
        });
        const grew = merged.length > prev.items.length;
        if (grew && wasNearBottom) pendingScrollToBottomRef.current = true;
        return { kind: 'ready', items: merged, summary: response?.conversation ?? prev.summary };
      });
    } catch {
      // خطای polling پیام‌ها بی‌صدا نادیده گرفته می‌شود
    }
  }, []);

  // اعمال اسکرول «چسبیده به انتها» پس از رندر — فقط وقتی کاربر خودش انتهای صفحه بوده
  useEffect(() => {
    if (!pendingScrollToBottomRef.current) return;
    const el = messagesContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
    pendingScrollToBottomRef.current = false;
  }, [messagesState]);

  // حلقهٔ polling: ۴ ثانیه، فقط تب فعال، بدون درخواست هم‌پوشان
  useEffect(() => {
    let disposed = false;
    const tick = () => {
      if (disposed || pollBusyRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      pollBusyRef.current = true;
      const jobs: Promise<void>[] = [refreshListSilent()];
      const selectedNow = selectedIdRef.current;
      if (selectedNow) jobs.push(refreshMessagesSilent(selectedNow));
      void Promise.allSettled(jobs).finally(() => {
        pollBusyRef.current = false;
      });
    };
    const timer = window.setInterval(tick, POLL_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshListSilent, refreshMessagesSilent]);

  const filtered = useMemo(() => {
    return conversations.filter((c) => {
      // نمای «حذف‌شده» از سرور فقط ردیف حذف‌شده آورده — صافی وضعیت لازم ندارد.
      if (statusFilter === 'active' && c.status === 'closed') return false;
      if (statusFilter === 'closed' && c.status !== 'closed') return false;
      if (query.trim()) {
        const q = query.trim();
        return (
          c.display_name.includes(q) ||
          (c.subject ?? '').includes(q) ||
          (c.last_message_preview ?? '').includes(q)
        );
      }
      return true;
    });
  }, [conversations, query, statusFilter]);

  /** شمارندهٔ چیپ‌ها — فقط وقتی لیست کامل باشد (بدون endpoint جدید). */
  const activeCount = useMemo(
    () => (listHasMore ? null : conversations.filter((c) => c.status !== 'closed').length),
    [conversations, listHasMore]
  );
  const closedCount = useMemo(
    () => (listHasMore ? null : conversations.filter((c) => c.status === 'closed').length),
    [conversations, listHasMore]
  );

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unread, 0),
    [conversations]
  );

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setSendError(null);
    setOpError(null);
    setMenuOpen(false);
    setConfirmDeleteOpen(false);
    // علامت‌گذاری واقعی «خوانده‌شده» سمت سرور (بهترین تلاش؛ اگر شکست بخورد
    // polling بعدی وضعیت سرور را دوباره نشان می‌دهد — صفرسازی دروغین نمی‌ماند).
    void adminApiFetch(`/admin/chat/conversations/${encodeURIComponent(id)}/read`, {
      method: 'POST',
    }).catch(() => {
      /* بی‌صدا: polling فهرست وضعیت واقعی را تازه می‌کند */
    });
    // نمایش محلی: شمارنده خوانده‌نشده تا رفرش بعدی از سرور صفر می‌شود
    setListState((prev) =>
      prev.kind === 'ready'
        ? { kind: 'ready', items: prev.items.map((c) => (c.id === id ? { ...c, unread: 0 } : c)) }
        : prev
    );
  };

  /**
   * ارسال نشانگر «اپراتور در حال تایپ» با throttle فقط-m_timestamp
   * (حداکثر ۱ درخواست در هر ۳ ثانیه؛ بدون setTimeout زنجیره‌ای). قواعد:
   *  - فقط وقتی متن واقعاً غیرخالی است (کالر شرط را بررسی می‌کند).
   *  - بعد از ارسال پیام یا خالی‌شدن ورودی دیگر فرستاده نمی‌شود.
   *  - شکست بی‌صدا نادیده گرفته می‌شود (بدون ارور/retry/تأثیر روی پیام).
   *  - 404 → typing برای همین گفتگو متوقف؛ هیچ لوپ/ریکاوری ساخته نمی‌شود.
   */
  const maybeSendTyping = useCallback(() => {
    const cid = selectedIdRef.current;
    if (!cid) return;
    if (typingStoppedCidRef.current === cid) return;
    const now = Date.now();
    if (now - lastTypingSentAtRef.current < TYPING_THROTTLE_MS) return;
    lastTypingSentAtRef.current = now;
    void adminApiFetch(`/admin/chat/conversations/${encodeURIComponent(cid)}/typing`, {
      method: 'POST',
    })
      .then(() => undefined)
      .catch((error: unknown) => {
        // 404 (گفتگو حذف/ناموجود شده) → typing برای همین گفتگو متوقف می‌شود؛
        // هیچ لوپ یا ریکاوری ساخته نمی‌شود. سایر خطاها بی‌صدا نادیده.
        if ((error as { status?: number } | null)?.status === 404) {
          typingStoppedCidRef.current = cid;
        }
      });
  }, []);

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || !selected || sending) return;

    const conversationId = selected.id;
    // بعد از ارسال، typing متوقف و throttle ریست می‌شود تا اولین تایپِ
    // پیام بعدی بی‌درنگ برود (ورودی خالی هرگز typing نمی‌فرستد).
    lastTypingSentAtRef.current = 0;
    // Idempotency: کلید هر پیام منطقی یک‌بار ساخته می‌شود و تا موفقیت
    // ارسال همان می‌ماند — اگر ارسال شکست بخورد و اپراتور همان متن را
    // دوباره بفرستد، همان کلید ارسال می‌شود تا سرور پیام تکراری نسازد.
    // متن جدید (یا گفتگوی دیگر) کلید تازه می‌گیرد.
    const pending = pendingSendRef.current;
    const clientId =
      pending && pending.conversationId === conversationId && pending.content === text
        ? pending.clientId
        : (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
    pendingSendRef.current = { conversationId, clientId, content: text };

    setSending(true);
    setSendError(null);
    try {
      const response = await adminApiFetch<{ message?: string; data?: ApiMessage }>(
        `/admin/chat/conversations/${encodeURIComponent(conversationId)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ content: text, client_message_id: clientId }),
        }
      );
      const created = response?.data;
      if (!created || typeof created.id !== 'string' || !created.id) {
        // پاسخ نامعتبر = ارسال ناموفق؛ متن در کادر می‌ماند.
        setSendError('پاسخ سرور نامعتبر بود. دوباره تلاش کنید.');
        return;
      }

      // الحاق پیام برگشتی از سرور (بدون تکرار بر اساس id)
      setMessagesState((prev) =>
        prev.kind === 'ready' && prev.summary?.id === conversationId
          ? {
              kind: 'ready',
              items: prev.items.some((m) => m.id === created.id)
                ? prev.items
                : [...prev.items, created],
              summary: prev.summary,
            }
          : prev
      );
      // به‌روزرسانی پیش‌نمایش ردیف در فهرست کناری
      setListState((prev) =>
        prev.kind === 'ready'
          ? {
              kind: 'ready',
              items: prev.items.map((c) =>
                c.id === conversationId
                  ? {
                      ...c,
                      last_message_preview:
                        created.content.trim().length > 60
                          ? created.content.trim().slice(0, 60).trimEnd() + '…'
                          : created.content.trim(),
                      last_message_role: created.role,
                      last_message_at: created.created_at ?? c.last_message_at,
                    }
                  : c
              ),
            }
          : prev
      );
      setDraft('');
      // ارسال موفق؛ کلید این پیام مصرف شد و برای پیام بعدی تازه ساخته می‌شود.
      pendingSendRef.current = null;
      // پیام خودِ اپراتور: چسبیدن به انتها خواستهٔ او پس از ارسال است
      pendingScrollToBottomRef.current = true;
    } catch (error) {
      // ارسال ناموفق هرگز به‌صورت موفق نمایش داده نمی‌شود؛ متن حفظ می‌شود.
      setSendError(errorMessageOf(error, 'ارسال پاسخ ناموفق بود. دوباره تلاش کنید.'));
    } finally {
      setSending(false);
    }
  };

  /**
   * عملیات وضعیت گفتگو (پایان/بازگشایی/حذف/بازیابی).
   * فقط یک عملیات هم‌زمان (opAction)؛ دکمه‌ها حین اجرا disabled می‌شوند.
   * پس از موفقیت: لیست و گفتگوی انتخاب‌شده تازه می‌شوند.
   */
  const handleOpAction = async (action: OpAction) => {
    if (!selected || opAction) return;
    setOpAction(action);
    setOpError(null);
    try {
      await adminApiFetch(
        `/admin/chat/conversations/${encodeURIComponent(selected.id)}/status`,
        { method: 'POST', body: JSON.stringify({ action }) }
      );
      setMenuOpen(false);
      setConfirmDeleteOpen(false);
      // تازه‌سازی لیست (با نمای جاری) و گفتگوی انتخاب‌شده
      await loadConversations(
        statusFilterRef.current === 'deleted' ? 'deleted' : 'active'
      );
      if (action === 'delete') {
        // حذف شد: از نمای فعال ناپدید می‌شود — انتخاب برداشته می‌شود
        if (serverViewRef.current !== 'deleted') {
          setSelectedId(null);
          setMessagesState({ kind: 'idle' });
        } else {
          void loadMessages(selected.id);
        }
      } else if (action === 'restore') {
        // بازیابی شد: در نمای فعال ظاهر می‌شود — اگر در نمای حذف بودیم برگردیم
        if (statusFilterRef.current === 'deleted') {
          setStatusFilter('all');
        }
        void loadMessages(selected.id);
      } else {
        // close/reopen — وضعیت گفتگو عوض شده
        void loadMessages(selected.id);
      }
    } catch (error) {
      setOpError(opErrorMessageOf(error));
      // 404 یعنی گفتگو دیگر نیست (حذف/بازیابی جای دیگر) — لیست تازه شود
      if ((error as { status?: number } | null)?.status === 404) {
        setMenuOpen(false);
        setConfirmDeleteOpen(false);
        setSelectedId(null);
        setMessagesState({ kind: 'idle' });
        void loadConversations(
          statusFilterRef.current === 'deleted' ? 'deleted' : 'active'
        );
      }
    } finally {
      setOpAction(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const showList = !selected;

  return (
    <div dir="rtl" className="flex h-full flex-col bg-slate-50">
      {/* هدر صفحه */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-600 text-white">
            <MessageCircle className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-base font-bold text-slate-900">چت و پشتیبانی</h1>
            <p className="text-[11px] text-slate-500">
              گفتگوهای واقعی کاربران سایت
            </p>
          </div>
        </div>
        {totalUnread > 0 && (
          <span className="flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700">
            {toPersianDigits(totalUnread)} خوانده‌نشده
          </span>
        )}
      </div>

      <div className="flex min-h-0 flex-1">
        {/* ستون فهرست گفتگوها */}
        <section
          className={cn(
            'flex w-full flex-col border-l border-slate-200 bg-white md:w-80 lg:w-96',
            showList ? 'flex' : 'hidden md:flex'
          )}
        >
          {/* جستجو و فیلتر */}
          <div className="space-y-2 border-b border-slate-100 p-3">
            <div className="relative">
              <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجو در گفتگوها…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-9 pl-3 text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
              />
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { key: 'all' as const, label: 'همه', count: null },
                  { key: 'active' as const, label: 'فعال', count: activeCount },
                  { key: 'closed' as const, label: 'پایان‌یافته', count: closedCount },
                  { key: 'deleted' as const, label: 'حذف‌شده', count: null },
                ]
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setStatusFilter(f.key)}
                  className={cn(
                    'flex items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-[11.5px] font-medium transition',
                    statusFilter === f.key
                      ? 'border-[#C2410C] bg-orange-50 text-[#C2410C]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  )}
                >
                  {f.label}
                  {f.count !== null && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 text-[10px] font-bold',
                        statusFilter === f.key
                          ? 'bg-[#F97316] text-white'
                          : 'bg-slate-100 text-slate-500'
                      )}
                    >
                      {toPersianDigits(f.count)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* لیست: بارگذاری / خطا / خالی / دادهٔ واقعی */}
          {listState.kind === 'loading' ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <p className="text-[12.5px] text-slate-500">در حال بارگذاری گفتگوها…</p>
            </div>
          ) : listState.kind === 'error' ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <p className="text-[12.5px] leading-relaxed text-slate-600">{listState.message}</p>
              <button
                type="button"
                onClick={() => void loadConversations()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                تلاش مجدد
              </button>
            </div>
          ) : (
            <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
              {filtered.length === 0 && (
                <li className="p-6 text-center text-[12.5px] text-slate-400">
                  گفتگویی یافت نشد.
                </li>
              )}
              {filtered.map((conv) => (
                <li key={conv.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(conv.id)}
                    className={cn(
                      'flex w-full items-start gap-3 px-3.5 py-3 text-right transition hover:bg-slate-50',
                      selectedId === conv.id && 'bg-orange-50/70'
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                        conv.is_guest
                          ? 'bg-slate-100 text-slate-500'
                          : 'bg-orange-100 text-orange-600'
                      )}
                    >
                      {conv.is_guest ? (
                        <UserCircle2 className="h-5 w-5" />
                      ) : (
                        <User className="h-5 w-5" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[13.5px] font-bold text-slate-900">
                          {conv.display_name}
                        </p>
                        <time className="shrink-0 text-[10.5px] text-slate-400">
                          {conv.last_message_at
                            ? formatPreviewTime(conv.last_message_at)
                            : '—'}
                        </time>
                      </div>
                      <p className="mt-0.5 truncate text-[12px] text-slate-500">
                        {conv.last_message_preview
                          ? conv.last_message_role === 'customer'
                            ? conv.last_message_preview
                            : `شما: ${conv.last_message_preview}`
                          : '—'}
                      </p>
                      {/* نشانگر «مشتری در حال نوشتن» — از poll فعلی لیست؛
                          سه‌نقطهٔ متحرک با احترام به prefers-reduced-motion. */}
                      {conv.typing_customer ? (
                        <p
                          className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-[#C2410C]"
                          role="status"
                          aria-live="polite"
                        >
                          <span className="flex items-center gap-0.5" aria-hidden="true">
                            {[0, 1, 2].map((i) => (
                              <span
                                key={i}
                                className="h-1 w-1 rounded-full bg-[#F97316] motion-reduce:bg-[#C2410C] animate-bounce motion-reduce:animate-none"
                                style={{ animationDelay: `${i * 150}ms` }}
                              />
                            ))}
                          </span>
                          <span>مشتری در حال نوشتن…</span>
                        </p>
                      ) : null}
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span
                          className={cn(
                            'rounded-full border px-2 py-0.5 text-[10px] font-medium',
                            STATUS_CLASSES[conv.status]
                          )}
                        >
                          {STATUS_LABEL[conv.status]}
                        </span>
                        {conv.deleted_at && (
                          <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-medium text-rose-600">
                            حذف‌شده
                          </span>
                        )}
                        {conv.subject && (
                          <span className="truncate text-[10.5px] text-slate-400">
                            {conv.subject}
                          </span>
                        )}
                      </div>
                    </div>

                    {conv.unread > 0 && (
                      <span className="flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                        {toPersianDigits(conv.unread)}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ستون گفتگوی انتخاب‌شده */}
        <section
          className={cn(
            'flex min-h-0 flex-1 flex-col bg-white',
            showList ? 'hidden md:flex' : 'flex'
          )}
        >
          {!selected ? (
            <div className="flex h-full items-center justify-center p-6 text-center">
              <div>
                <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <MessageCircle className="h-7 w-7" />
                </span>
                <p className="text-[13px] font-medium text-slate-600">
                  یک گفتگو را برای مشاهدهٔ تاریخچه انتخاب کنید
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* هدر گفتگو */}
              <div className="flex items-center gap-3 border-b border-slate-200 px-3.5 py-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 md:hidden"
                  aria-label="بازگشت به فهرست"
                >
                  <ArrowRight className="h-5 w-5" />
                </button>
                <span
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                    selected.is_guest
                      ? 'bg-slate-100 text-slate-500'
                      : 'bg-orange-100 text-orange-600'
                  )}
                >
                  {selected.is_guest ? (
                    <UserCircle2 className="h-5 w-5" />
                  ) : (
                    <User className="h-5 w-5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-bold text-slate-900">
                    {selected.display_name}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {selected.is_guest ? 'کاربر مهمان' : 'مشتری ثبت‌شده'}
                    {selected.subject ? ` · ${selected.subject}` : ''}
                  </p>
                </div>
                <span
                  className={cn(
                    'shrink-0 rounded-full border px-2.5 py-1 text-[10.5px] font-medium',
                    STATUS_CLASSES[selected.status]
                  )}
                >
                  {STATUS_LABEL[selected.status]}
                </span>

                {/* منوی عملیات گفتگو (⋮) — فقط گزینه‌های مجاز طبق وضعیت */}
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen((v) => !v);
                      setOpError(null);
                    }}
                    disabled={opAction !== null}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label="منوی عملیات گفتگو"
                    aria-expanded={menuOpen}
                  >
                    {opAction !== null ? (
                      <Loader2 className="h-5 w-5 animate-spin text-[#F97316]" />
                    ) : (
                      <MoreHorizontal className="h-5 w-5" />
                    )}
                  </button>
                  {menuOpen && opAction === null && (
                    <>
                      {/* کلیک بیرون: بستن منو */}
                      <button
                        type="button"
                        aria-label="بستن منو"
                        onClick={() => setMenuOpen(false)}
                        className="fixed inset-0 z-30 cursor-default"
                      />
                      <div
                        dir="rtl"
                        className="absolute left-0 top-full z-40 mt-1 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
                      >
                        {(
                          selected.deleted_at
                            ? [{ action: 'restore' as const, label: 'بازیابی گفتگو', Icon: Undo2 }]
                            : selected.status === 'closed'
                              ? [
                                  { action: 'reopen' as const, label: 'بازگشایی گفتگو', Icon: RotateCcw },
                                  { action: 'delete' as const, label: 'حذف گفتگو', Icon: Trash2 },
                                ]
                              : [
                                  { action: 'close' as const, label: 'پایان گفتگو', Icon: CheckCircle2 },
                                  { action: 'delete' as const, label: 'حذف گفتگو', Icon: Trash2 },
                                ]
                        ).map((item) => (
                          <button
                            key={item.action}
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              if (item.action === 'delete') {
                                setOpError(null);
                                setConfirmDeleteOpen(true);
                              } else {
                                void handleOpAction(item.action);
                              }
                            }}
                            className={cn(
                              'flex w-full items-center gap-2 px-3.5 py-2.5 text-right text-[12.5px] font-medium transition hover:bg-slate-50',
                              item.action === 'delete'
                                ? 'text-rose-600 hover:bg-rose-50'
                                : 'text-slate-700'
                            )}
                          >
                            <item.Icon className="h-4 w-4" />
                            {item.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 md:flex"
                  aria-label="بستن گفتگو"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* خطای عملیات (400/404/409/شبکه) — صریح و جدا از خطای ارسال */}
              {opError && (
                <div className="border-b border-rose-200 bg-rose-50 px-3.5 py-2">
                  <p className="text-center text-[11.5px] font-medium text-rose-700">
                    {opError}
                  </p>
                </div>
              )}

              {/* تاریخچه پیام‌ها: بارگذاری / خطا / دادهٔ واقعی */}
              {messagesState.kind === 'loading' ? (
                <div className="flex flex-1 items-center justify-center">
                  <p className="text-[12.5px] text-slate-500">در حال بارگذاری پیام‌ها…</p>
                </div>
              ) : messagesState.kind === 'error' ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                    <AlertTriangle className="h-5 w-5" />
                  </span>
                  <p className="text-[12.5px] leading-relaxed text-slate-600">
                    {messagesState.message}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadMessages(selected.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    تلاش مجدد
                  </button>
                </div>
              ) : messagesState.kind === 'deleted' ? (
                /* گفتگوی نرم‌حذف‌شده: پیام‌ها تا بازیابی در دسترس نیستند */
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-500">
                    <Trash2 className="h-5 w-5" />
                  </span>
                  <p className="text-[12.5px] leading-relaxed text-slate-600">
                    این گفتگو حذف شده است و پیام‌هایش نمایش داده نمی‌شود.
                    <br />
                    با «بازیابی گفتگو» از منوی ⋮ دوباره قابل دسترسی است.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleOpAction('restore')}
                    disabled={opAction !== null}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#F97316] bg-orange-50 px-3.5 py-2 text-[12.5px] font-medium text-[#C2410C] transition hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {opAction === 'restore' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Undo2 className="h-4 w-4" />
                    )}
                    بازیابی گفتگو
                  </button>
                </div>
              ) : messagesState.kind === 'ready' ? (
                <div
                  ref={messagesContainerRef}
                  className="min-h-0 flex-1 space-y-0.5 overflow-y-auto bg-[#f8f5ef] px-3 py-3"
                >
                  {messagesState.items.map((m) => {
                    if (m.role === 'system') {
                      return (
                        <div key={m.id} className="my-2 flex justify-center">
                          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-center text-[11px] text-amber-700">
                            {m.content}
                          </p>
                        </div>
                      );
                    }
                    const isCustomer = m.role === 'customer';
                    return (
                      <div
                        key={m.id}
                        className={cn(
                          'flex w-full my-1',
                          isCustomer ? 'justify-end' : 'justify-start'
                        )}
                      >
                        <div
                          className={cn(
                            'max-w-[80%] rounded-2xl px-3 py-2 shadow-sm lg:max-w-[65%]',
                            isCustomer
                              ? 'rounded-tr-sm bg-gradient-to-br from-orange-500 to-rose-600 text-white'
                              : 'rounded-tl-sm border border-slate-200 bg-white text-slate-800'
                          )}
                        >
                          {/* متن پیام خالی نمی‌رسد: JSON فنس و خط __BTNS__ پرده شده و فقط متن نمایش داده می‌شود. */}
                          {(() => {
                            const parsed = m.role !== 'customer' ? parseAssistantMessage(m.content) : null
                            // هرگز حباب خالی: شکست پارس یا متن خالی ⇒ متن خام نمایش داده می‌شود.
                            const displayText = parsed ? (parsed.text || m.content) : m.content
                            return (
                              <>
                                <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">
                                  {displayText}
                                </p>
                                {parsed && parsed.products.length > 0 && (
                                  <AssistantChatProducts products={parsed.products} />
                                )}
                                {parsed && parsed.buttons.length > 0 && (
                                  <div className="mt-2 flex flex-wrap gap-1.5" dir="rtl">
                                    {parsed.buttons.map((label) => (
                                      <button
                                        key={label}
                                        type="button"
                                        disabled
                                        aria-disabled="true"
                                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500 cursor-not-allowed"
                                        aria-label={label}
                                      >
                                        {label}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </>
                            )
                          })()}
                          <time
                            className={cn(
                              'mt-1 block text-[10px]',
                              isCustomer ? 'text-white/70' : 'text-slate-400'
                            )}
                            dateTime={m.created_at ?? undefined}
                          >
                            {m.created_at ? formatPreviewTime(m.created_at) : ''}
                          </time>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {/* خطای ارسال — فقط وقتی رخ داده باشد؛ ارسال ناموفق هرگز پنهان نمی‌شود */}
              {sendError && (
                <div className="border-t border-rose-200 bg-rose-50 px-3 py-1">
                  <p className="text-center text-[10.5px] text-rose-700">{sendError}</p>
                </div>
              )}

              {/* نشانگر «مشتری در حال نوشتن» در ناحیهٔ جزئیات — از همان
                  دادهٔ لیست (selected)؛ بدون هیچ endpoint جدید. */}
              {selected?.typing_customer ? (
                <div
                  dir="rtl"
                  className="border-t border-slate-200 bg-slate-50 px-4 py-2"
                  role="status"
                  aria-live="polite"
                >
                  <div className="flex items-center gap-2 text-[11.5px] font-medium text-[#C2410C]">
                    <span className="flex items-center gap-1" aria-hidden="true">
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          className="h-1.5 w-1.5 rounded-full bg-[#F97316] motion-reduce:bg-[#C2410C] animate-bounce motion-reduce:animate-none"
                          style={{ animationDelay: `${i * 150}ms` }}
                        />
                      ))}
                    </span>
                    <span>مشتری در حال نوشتن…</span>
                  </div>
                </div>
              ) : null}

              {/* کادر پاسخ */}
              <div
                className="flex items-end gap-2 border-t border-slate-200 bg-white p-3"
                style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.75rem)' }}
              >
                <textarea
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    // فقط هنگام تایپِ واقعی (متن غیرخالی)؛ خالی/ارسال → stop
                    if (e.target.value.trim().length > 0) maybeSendTyping();
                  }}
                  onKeyDown={handleKeyDown}
                  rows={1}
                  maxLength={2000}
                  placeholder={
                    selected.deleted_at
                      ? 'این گفتگو حذف شده است؛ ابتدا بازیابی کنید…'
                      : selected.status === 'closed'
                        ? 'این گفتگو پایان یافته است؛ برای ارسال ابتدا بازگشایی کنید…'
                        : 'پاسخ را بنویسید…'
                  }
                  disabled={
                    sending ||
                    !!selected.deleted_at ||
                    selected.status === 'closed'
                  }
                  className="max-h-28 min-h-[2.5rem] flex-1 resize-none rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-[13px] leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-[#F97316] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F97316]/20 disabled:opacity-60"
                  aria-label="متن پاسخ"
                />
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={
                    !draft.trim() ||
                    sending ||
                    !!selected.deleted_at ||
                    selected.status === 'closed'
                  }
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F97316] text-white shadow-md transition hover:bg-[#C2410C] disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label={sending ? 'در حال ارسال…' : 'ارسال پاسخ'}
                >
                  <Send className={sending ? 'h-5 w-5 animate-pulse -scale-x-100' : 'h-5 w-5 -scale-x-100'} />
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      {/* modal تأیید حذف نرم — صریح و قرمز؛ حذف دائمی وجود ندارد */}
      {confirmDeleteOpen && selected && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                <Trash2 className="h-5 w-5" />
              </span>
              <h2
                id="confirm-delete-title"
                className="text-[14px] font-bold text-slate-900"
              >
                حذف گفتگو
              </h2>
            </div>
            <p className="mt-3 text-[12.5px] leading-relaxed text-slate-600">
              این گفتگو حذف می‌شود و قابل بازیابی است.
            </p>
            <p className="mt-1 truncate text-[12px] font-medium text-slate-800">
              {selected.display_name}
            </p>
            {opError && (
              <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-[11.5px] font-medium text-rose-700">
                {opError}
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  setOpError(null);
                }}
                disabled={opAction !== null}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[12.5px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => void handleOpAction('delete')}
                disabled={opAction !== null}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-[12.5px] font-bold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {opAction === 'delete' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                حذف گفتگو
              </button>
            </div>
          </div>
        </div>
      )}

      {/* اعلان‌های درون‌برنامه‌ای — بدون اعلان مرورگر (نیازمند اجازهٔ کاربر است) */}
      {toasts.length > 0 && (
        <div
          dir="rtl"
          className="pointer-events-none fixed bottom-4 left-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
          role="status"
          aria-live="polite"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="pointer-events-auto flex items-start gap-2 rounded-xl border border-orange-200 bg-white p-3 shadow-lg"
            >
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
                <MessageCircle className="h-4 w-4" />
              </span>
              <button
                type="button"
                onClick={() => {
                  handleSelect(toast.conversationId);
                  dismissToast(toast.id);
                }}
                className="min-w-0 flex-1 text-right"
              >
                <p className="truncate text-[12px] font-bold text-slate-800">{toast.title}</p>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                  {toast.body}
                </p>
              </button>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="shrink-0 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                aria-label="بستن اعلان"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


/** کارت‌های کوچک محصول در پاسخ دستیار (پنل ادمین).
 * عکس ۴۸px از absoluteImageUrl یا مسیر /static، نام، قیمت تومان،
 * لینک باز شدن در تب جدید، badge فقط روی کارت اول.
 */
interface AssistantChatProduct {
  title?: string | null
  price_toman?: number | null
  image?: string | null
  url?: string | null
  badge?: string | null
}

function AssistantChatProducts({ products }: { products: unknown[] }) {
  const items = products as AssistantChatProduct[]
  return (
    <div className="mt-2 flex flex-col gap-2 w-full max-w-xs">
      {items.map((item, i) => (
        <div
          key={String(i) + "|" + (item.title ?? "")}
          className="flex gap-2 w-full max-w-sm rounded-xl border border-[#F0E8DC] bg-white shadow-sm p-2"
          dir="rtl"
        >
          <div className="shrink-0 flex h-[48px] w-[48px] items-center justify-center rounded-lg bg-[#FAF6F0] p-0.5">
            {item.image ? (
              <img
                src={String(item.image)}
                alt=""
                width={48}
                height={48}
                className="h-[48px] w-[48px] rounded-lg object-contain"
                loading="lazy"
              />
            ) : (
              <span className="text-[20px]">🧴</span>
            )}
          </div>
          <div className="flex-1 min-w-0 flex flex-col gap-1">
            {i === 0 && item.badge ? (
              <span className="shrink-0 inline-flex items-center gap-0.5 rounded-full bg-[#FDF0CA] border border-[#F5D37A] px-2 py-0.5 text-[10px] font-medium text-[#92400E]">
                {item.badge}
              </span>
            ) : null}
            <h3
              className="line-clamp-1 text-[#2B2B2B] font-bold text-[12px] leading-5 mb-0"
              title={String(item.title ?? "")}
            >
              {item.title ?? "محصول"}
            </h3>
            <div className="mt-0.5 flex items-baseline gap-1">
              {typeof item.price_toman === "number" && item.price_toman > 0 ? (
                <>
                  <span className="text-[#2B2B2B] text-[13px] font-extrabold">
                    {item.price_toman.toLocaleString("fa-IR")}
                  </span>
                  <span className="text-[#6B7280] text-[10px]">تومان</span>
                </>
              ) : (
                <span className="text-[#6B7280] text-[10px]">قیمت ثبت نشده</span>
              )}
            </div>
            {item.url ? (
              <a
                href={String(item.url)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`مشاهده و خرید ${item.title}`}
                className="mt-1 block min-h-[32px] h-8 w-full items-center justify-center rounded border border-[#E9E1D4] bg-[#F3F4F6] px-2 text-center text-[11.5px] font-medium text-[#1F2937] transition hover:bg-[#F5F5F4] focus-visible:ring-2 focus-visible:ring-[#F97316]/40"
              >
                مشاهده و خرید →
              </a>
            ) : (
              <button
                disabled
                className="mt-1 block min-h-[32px] h-8 w-full items-center justify-center rounded border border-[#E5E7EB] bg-[#F3F4F6] px-2 text-center text-[11.5px] font-medium text-[#9CA3AF] cursor-not-allowed"
              >
                مشاهده و خرید →
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

export default ChatPreviewPage;

