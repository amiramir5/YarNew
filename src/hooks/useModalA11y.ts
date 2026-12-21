import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  'summary',
].join(',');

type ModalStackEntry = {
  panel: () => HTMLElement | null;
  onClose: () => void;
};

const modalStack: ModalStackEntry[] = [];
let scrollLockCount = 0;
let previousBodyOverflow = '';
let previousBodyPaddingRight = '';

function lockBodyScroll() {
  if (scrollLockCount === 0) {
    previousBodyOverflow = document.body.style.overflow;
    previousBodyPaddingRight = document.body.style.paddingRight;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbar > 0) {
      const current = parseFloat(getComputedStyle(document.body).paddingRight) || 0;
      document.body.style.paddingRight = `${current + scrollbar}px`;
    }
  }
  scrollLockCount += 1;
}

function unlockBodyScroll() {
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount === 0) {
    document.body.style.overflow = previousBodyOverflow;
    document.body.style.paddingRight = previousBodyPaddingRight;
  }
}

function getFocusable(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false;
    if (el.tabIndex < 0) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;
    const style = window.getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
  });
}

interface ModalA11yOptions {
  /** Optional explicit selector for the element that should receive initial focus. */
  initialFocusSelector?: string;
  /** Set false to keep native or custom focus handling untouched. */
  initialFocus?: boolean;
}

/**
 * Shared accessibility behaviour for custom overlays:
 * - marks the overlay as a modal dialog for assistive tech
 * - traps Tab / Shift+Tab inside the panel
 * - closes the topmost overlay with Escape
 * - moves focus into the panel on open and restores it on close
 * - locks background scrolling while any overlay is open
 */
export function useModalA11y<T extends HTMLElement = HTMLDivElement>(
  isOpen: boolean,
  onClose: () => void,
  options: ModalA11yOptions = {}
): RefObject<T | null> {
  const panelRef = useRef<T | null>(null);
  const onCloseRef = useRef(onClose);
  const optionsRef = useRef(options);
  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  onCloseRef.current = onClose;
  optionsRef.current = options;

  // Capture the trigger before commit: inputs with native `autoFocus` (or any
  // focus moved during mount) would otherwise replace document.activeElement
  // before the effect below runs, losing the element to restore focus to.
  if (isOpen && !wasOpenRef.current) {
    const active = document.activeElement;
    openerRef.current =
      active instanceof HTMLElement && active !== document.body && active !== document.documentElement
        ? active
        : null;
  }
  wasOpenRef.current = isOpen;

  useEffect(() => {
    if (!isOpen) return;

    const previousActive = openerRef.current;
    const entry: ModalStackEntry = {
      panel: () => panelRef.current,
      onClose: () => onCloseRef.current(),
    };

    modalStack.push(entry);
    lockBodyScroll();

    const focusInitial = () => {
      const panel = panelRef.current;
      if (!panel) return;
      if (panel.contains(document.activeElement)) return;

      if (optionsRef.current.initialFocus === false) return;

      const selector = optionsRef.current.initialFocusSelector;
      const preferred = selector ? panel.querySelector<HTMLElement>(selector) : null;
      const target = preferred || panel;
      if (!target.hasAttribute('tabindex') && target === panel) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    };

    const focusTimer = window.setTimeout(focusInitial, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== entry) return;
      const panel = panelRef.current;
      if (!panel) return;

      if (event.key === 'Escape' && !event.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        entry.onClose();
        return;
      }

      if (event.key !== 'Tab') return;

      const focusable = getFocusable(panel);
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (!active || !panel.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
        return;
      }

      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (modalStack[modalStack.length - 1] !== entry) return;
      const panel = panelRef.current;
      if (!panel) return;
      const target = event.target;
      if (target instanceof Node && panel.contains(target)) return;

      const focusable = getFocusable(panel);
      if (focusable.length > 0) {
        focusable[0].focus({ preventScroll: true });
      } else {
        if (!panel.hasAttribute('tabindex')) panel.setAttribute('tabindex', '-1');
        panel.focus({ preventScroll: true });
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('focusin', handleFocusIn);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('focusin', handleFocusIn);
      const index = modalStack.indexOf(entry);
      const wasTopmost = index >= 0 && index === modalStack.length - 1;
      if (index >= 0) modalStack.splice(index, 1);
      unlockBodyScroll();

      const panel = panelRef.current;
      if (
        wasTopmost &&
        previousActive &&
        previousActive.isConnected &&
        (!panel || !panel.contains(previousActive))
      ) {
        previousActive.focus({ preventScroll: true });
      }
    };
  }, [isOpen]);

  return panelRef;
}
