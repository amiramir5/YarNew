import React from 'react';
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EASE_SMOOTH } from '../motion/MotionPrimitives';

export interface ToastItem {
  id: string;
  message: string;
  onHelp?: () => void;
  type: 'success' | 'info' | 'warning' | 'error';
}

export const ToastContainer: React.FC<{
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss: dismissToast }) => {
  const prefersReduced = useReducedMotion();

  return (
    <div
      className="fixed top-[62px] lg:top-[72px] left-3.5 right-3.5 sm:left-6 sm:right-auto z-50 flex flex-col gap-2 max-w-sm mx-auto sm:mx-0 pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const Icon =
            toast.type === 'success'
              ? CheckCircle2
              : toast.type === 'warning'
                ? AlertTriangle
                : toast.type === 'error'
                  ? XCircle
                  : Info;

          const iconColor =
            toast.type === 'success'
              ? 'text-[#19B889]'
              : toast.type === 'warning'
                ? 'text-[#F3AD43]'
                : toast.type === 'error'
                  ? 'text-[#E66C79]'
                  : 'text-[var(--accent-ink)]';

          return (
            <motion.div
              key={toast.id}
              layout={!prefersReduced}
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
              transition={{ duration: 0.2, ease: EASE_SMOOTH }}
              className="pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl bg-white/98 dark:bg-[color-mix(in_srgb,var(--bg-surface)_96%,transparent)] backdrop-blur-md border border-[#E6E8F2] dark:border-[var(--border-strong)] shadow-lg text-sm text-[#171B36] dark:text-[#F3F4FC]"
            >
              <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
              <span className="flex-1 leading-relaxed text-[13px] font-medium">{toast.message}
                {toast.onHelp&&<button className="block min-h-11 font-bold underline" onClick={()=>{dismissToast(toast.id);toast.onHelp?.()}}>بررسی فضا و پشتیبان‌گیری</button>}
              </span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="p-1 rounded-lg text-[#707793] hover:text-[#171B36] dark:hover:text-white transition-colors active:scale-90 cursor-pointer"
                aria-label="بستن اعلان"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
