import React from 'react';
import { AlertCircle, AlertTriangle, X, HelpCircle } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
  isAlertOnly?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'تأیید',
  cancelLabel = 'انصراف',
  isDestructive = false,
  isAlertOnly = false,
  onConfirm,
  onCancel,
}) => {
  const ref = React.useRef<HTMLDialogElement>(null);
  const cancel = React.useRef(onCancel);
  cancel.current = onCancel;
  React.useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || !isOpen) return;
    dialog.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const back = () => cancel.current();
    // A same-document entry lets Android Back dismiss the sheet first.
    if (!history.state?.yarConfirm) history.pushState({...history.state, yarConfirm:true}, '');
    window.addEventListener('popstate', back);
    return () => {
      window.removeEventListener('popstate', back);
      document.body.style.overflow = previous;
      dialog.close();
      queueMicrotask(() => {
        if (history.state?.yarConfirm && !document.querySelector('dialog[open].yar-confirm')) history.back();
      });
    };
  }, [isOpen]);
  if (!isOpen) return null;

  return (
    <dialog ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onCancel={e => {e.preventDefault(); onCancel();}}
      onClick={e => {if (e.target === e.currentTarget) onCancel();}}
      className="yar-confirm m-auto w-[min(24rem,92vw)] max-h-[88dvh] rounded-2xl bg-[var(--bg-surface)] text-[var(--ink-primary)] backdrop:bg-black/55"
    >
      <div className="p-5 text-right space-y-4">
        <button className="absolute left-2 top-2 size-11 grid place-items-center" aria-label="بستن" onClick={onCancel} type="button"><X size={18}/></button>
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              isDestructive
                ? 'bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400'
                : isAlertOnly
                ? 'bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400'
                : 'bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400'
            }`}
          >
            {isDestructive ? (
              <AlertTriangle className="w-5 h-5" />
            ) : isAlertOnly ? (
              <AlertCircle className="w-5 h-5" />
            ) : (
              <HelpCircle className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h3
              id="confirm-dialog-title"
              className="text-base font-black pl-8"
            >
              {title}
            </h3>
            <p className="text-sm text-[var(--ink-secondary)] mt-2 leading-7 whitespace-pre-line">
              {message}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2">
          <button
            type="button"
            onClick={onConfirm}
            className={`flex-1 py-2.5 rounded-xl font-extrabold text-xs transition-all cursor-pointer shadow-sm ${
              isDestructive
                ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20'
                : 'bg-[var(--accent)] text-[var(--accent-on-solid)]'
            }`}
          >
            {confirmLabel}
          </button>

          {!isAlertOnly && (
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 py-2.5 rounded-xl border border-[var(--border-hairline)] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-xs transition-colors cursor-pointer"
            >
              {cancelLabel}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
};
