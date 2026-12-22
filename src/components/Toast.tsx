import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.kind === 'success' ? CheckCircle2 : toast.kind === 'error' ? AlertCircle : Info;
        const iconColor =
          toast.kind === 'success'
            ? 'text-[#059669]'
            : toast.kind === 'error'
              ? 'text-[#DC2626]'
              : 'text-[#6D28D9]';

        return (
          <div
            key={toast.id}
            className="flex items-start gap-3 rounded-xl border border-[#E8E5F0] bg-white p-4 shadow-lg"
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#171422]">{toast.title}</p>
              {toast.detail && (
                <p className="mt-0.5 text-xs leading-relaxed text-[#5E5A6E]">{toast.detail}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded-md p-1 text-[#8A8599] transition-colors hover:bg-[#F1EFF6] hover:text-[#171422]"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
