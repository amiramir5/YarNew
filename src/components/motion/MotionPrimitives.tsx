import React, { memo, useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  type HTMLMotionProps,
} from 'motion/react';
import { toPersianDigits } from '../../utils/persian';

export const EASE_SMOOTH: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const PAGE_DURATION = 0.22;
export const CARD_DURATION = 0.32;
export const STAGGER_DELAY = 0.05;

/**
 * Smooth page transition wrapper — 220ms fade + subtle 8px vertical settle.
 * Uses transform & opacity only to avoid layout shifts.
 */
interface PageTransitionProps {
  pageKey: string;
  children: React.ReactNode;
}

export const PageTransition: React.FC<PageTransitionProps> = ({ pageKey, children }) => {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={pageKey}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: PAGE_DURATION, ease: EASE_SMOOTH }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

/**
 * Staggered entrance group for cards & analytical sections.
 */
interface StaggerGroupProps extends HTMLMotionProps<'div'> {
  delay?: number;
  stagger?: number;
  children: React.ReactNode;
}

export const StaggerGroup: React.FC<StaggerGroupProps> = ({
  delay = 0.02,
  stagger = STAGGER_DELAY,
  className = '',
  children,
  ...rest
}) => {
  // Stable variants per (delay, stagger) so re-renders never restart staggering.
  const variants = React.useMemo(
    () => ({
      hidden: {},
      visible: {
        transition: {
          delayChildren: delay,
          staggerChildren: stagger,
        },
      },
    }),
    [delay, stagger]
  );

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={variants}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
};

const STAGGER_ITEM_VARIANTS = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: CARD_DURATION, ease: EASE_SMOOTH },
  },
} as const;

/**
 * Individual staggered item — 320ms gentle fade + 10px rise.
 */
interface StaggerItemProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
}

export const StaggerItem: React.FC<StaggerItemProps> = ({
  className = '',
  children,
  ...rest
}) => {
  return (
    <motion.div
      variants={STAGGER_ITEM_VARIANTS}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
};

/**
 * Smooth accordion / collapsible section reveal without jarring jumps.
 */
interface AnimatedCollapseProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}

export const AnimatedCollapse: React.FC<AnimatedCollapseProps> = ({
  open,
  children,
  className = '',
}) => {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.24, ease: EASE_SMOOTH }}
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/**
 * Smooth Count-Up numeric display for real data values.
 * Animates from 0 on first mount and smoothly interpolates from old -> new on real data updates.
 * Always settles on the exact real number.
 */
interface CountUpNumberProps {
  value: number;
  decimals?: number;
  durationMs?: number;
  formatter?: (val: number) => string;
  tabular?: boolean;
  className?: string;
}

export const CountUpNumber: React.FC<CountUpNumberProps> = ({
  value,
  decimals = 0,
  durationMs = 520,
  formatter,
  tabular = true,
  className = '',
}) => {
  const [displayVal, setDisplayVal] = useState<number>(0);
  const prevValueRef = useRef<number>(0);

  useEffect(() => {
    const from = prevValueRef.current;
    const to = value;
    if (from === to) {
      setDisplayVal(to);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = from + (to - from) * eased;
      setDisplayVal(current);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        prevValueRef.current = to;
        setDisplayVal(to);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      prevValueRef.current = to;
    };
  }, [value, durationMs]);

  const rounded =
    decimals > 0
      ? Number(displayVal.toFixed(decimals))
      : Math.round(displayVal);

  const formatted = formatter
    ? formatter(rounded)
    : toPersianDigits(
        decimals > 0 ? rounded.toFixed(decimals).replace(/\.0$/, '') : rounded
      );

  return (
    <span className={`${tabular ? 'tabular-nums ' : ''}${className}`}>
      {formatted}
    </span>
  );
};

/**
 * Strictly scroll-triggered chart viewport wrapper.
 * Waits for page transition settle, requires the chart to genuinely enter the
 * visible viewport (threshold 0.3 with -36px bottom margin), then disconnects
 * the observer so it triggers ONCE when scrolled to and never replays on ticks/hovers.
 */
interface ChartViewportProps {
  children: (inView: boolean) => React.ReactNode;
  className?: string;
}

const ChartViewportComponent: React.FC<ChartViewportProps> = ({ children, className = '' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [hasEntered, setHasEntered] = useState<boolean>(false);

  useEffect(() => {
    if (hasEntered) return;

    const el = ref.current;
    if (!el) return;

    let observer: IntersectionObserver | null = null;
    // Let page transition & scroll-to-top settle before checking viewport visibility
    const timer = window.setTimeout(() => {
      if (typeof IntersectionObserver === 'undefined') {
        setHasEntered(true);
        return;
      }

      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting && entry.intersectionRatio >= 0.22) {
              setHasEntered(true);
              observer?.disconnect();
              break;
            }
          }
        },
        {
          threshold: [0.22, 0.45],
          rootMargin: '0px 0px -32px 0px',
        }
      );
      observer.observe(el);
    }, 160);

    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
    };
  }, [hasEntered]);

  return (
    <div ref={ref} className={`yar-chart ${className}`}>
      {children(hasEntered)}
    </div>
  );
};

/**
 * Memoized viewport: while a chart's props (and therefore its render-prop
 * children) stay referentially stable the viewport never re-renders, so the
 * chart subtree stays untouched across parent updates. Plain memo (without a
 * custom comparator) is intentional: the children render-prop closes over the
 * chart data, so a stale children call would render stale data.
 */
export const ChartViewport = memo(ChartViewportComponent);
ChartViewport.displayName = 'ChartViewport';
