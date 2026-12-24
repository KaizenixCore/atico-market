/**
 * G61-S4a.1 — small ErrorBoundary for the bulk page: a render error must never
 * blank-screen the panel again; show a Persian message + the error text instead.
 */
import React from 'react';
import { AlertTriangle } from 'lucide-react';

export class BulkErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      const message = this.state.error instanceof Error ? this.state.error.message : String(this.state.error);
      return (
        <div dir="rtl" className="flex min-h-[60vh] items-center justify-center bg-slate-50 p-6">
          <div className="w-full max-w-md rounded-2xl border border-rose-100 bg-white p-6 shadow-sm">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50">
              <AlertTriangle className="h-5 w-5 text-rose-500" />
            </div>
            <h2 className="text-base font-extrabold text-slate-900">خطا در بارگذاری ویرایش گروهی</h2>
            <p className="mt-1 text-xs text-slate-500">
              صفحهٔ ویرایش گروهی محصولات با خطا مواجه شد. صفحه را تازه کنید؛ اگر مشکل تکرار شد، با پشتیبانی تماس بگیرید.
            </p>
            <pre dir="ltr" className="mt-3 overflow-x-auto rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-rose-600">
              {message}
            </pre>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
