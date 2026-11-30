import React, { useId, useLayoutEffect, useMemo, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

export interface TabRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface LiquidSloshTrackProps {
  /** Ref to the position-relative tablist container */
  containerRef: React.RefObject<HTMLDivElement | null>;
  /** Refs to each tab button inside the container */
  tabRefs: React.MutableRefObject<(HTMLButtonElement | null)[]>;
  /** Currently active tab index */
  activeIndex: number;
  /** Optional dependency trigger when tab labels/counts change width */
  layoutSignature?: string;
  /** Optional CSS linear-gradient(...) or solid color for the liquid fill */
  liquidBackground?: string;
  /** Corner radius matching the inner tab pill */
  borderRadius?: number;
  /** Render subtle vertical glass dividers between inactive tabs */
  showDividers?: boolean;
  /** Number of tabs (used for dividers) */
  tabCount: number;
}

interface Point {
  x: number;
  y: number;
}

const SLOSH_DURATION_MS = 540;
const TOP_SAMPLES = 24;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function extractGradientStops(bg?: string): [string, string] | null {
  if (!bg || !bg.includes('gradient')) return null;
  const matches = bg.match(/#[0-9a-fA-F]{3,8}/g);
  if (matches && matches.length >= 2) {
    return [matches[0], matches[1]];
  }
  return null;
}

/**
 * Converts an ordered array of points into a smooth Catmull-Rom SVG cubic Bezier segment.
 */
function smoothCurveSegments(pts: Point[]): string {
  if (pts.length < 2) return '';
  let d = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

interface BuiltWavePaths {
  main: string;
  back: string;
  meniscus: string;
  backOpacity: number;
  meniscusOpacity: number;
}

function buildLiquidPaths(
  x0: number,
  x1: number,
  topOffset: number,
  height: number,
  t: number,
  dir: number,
  targetWidth: number,
  cornerRadius: number
): BuiltWavePaths {
  const width = Math.max(16, x1 - x0);
  const bottom = topOffset + height;
  const yRest = Math.max(3.2, Math.min(5, height * 0.13));
  const rBot = Math.min(cornerRadius, width * 0.28, height * 0.34);
  const rSideTop = Math.min(cornerRadius * 0.72, width * 0.22, 7.5);

  const isSettled = t >= 0.999 || dir === 0;
  const stretchRatio = isSettled
    ? 0
    : clamp((width - targetWidth) / Math.max(36, targetWidth), 0, 1.35);

  // Physics envelopes (all strictly zero at t = 0 and t = 1)
  const launchEnv = isSettled ? 0 : Math.sin(clamp(t / 0.34, 0, 1) * Math.PI);
  const flightEnv = isSettled ? 0 : Math.sin(clamp((t - 0.08) / 0.62, 0, 1) * Math.PI);
  const arrivalT = isSettled ? 1 : clamp((t - 0.44) / 0.56, 0, 1);
  const arrivalDamp = isSettled ? 0 : Math.pow(1 - arrivalT, 1.85);
  const sloshStartFade = isSettled ? 0 : clamp((t - 0.38) / 0.12, 0, 1);

  const sampleSurface = (u: number, isBackLayer: boolean): number => {
    if (isSettled) return topOffset + yRest;

    const leadU = dir >= 0 ? u : 1 - u;
    const yBase = yRest + stretchRatio * 3.8;

    // 1. Launch curl leaning toward destination
    const launchPeakU = isBackLayer ? 0.58 : 0.72;
    const launchWave =
      -launchEnv *
      (isBackLayer ? 4.4 : 4.8) *
      Math.exp(-Math.pow((leadU - launchPeakU) / 0.34, 2));

    // 2. Traveling surface wave while elongated mid-flight
    const phaseShift = isBackLayer ? 1.15 : 0;
    const flightWave =
      flightEnv *
      (isBackLayer ? 3.2 : 3.4) *
      Math.sin(leadU * Math.PI * 2.15 - t * 11.5 + phaseShift);

    // 3. Arrival impact splash + damped harmonic slosh settling flat
    const sloshTilt =
      arrivalDamp *
      sloshStartFade *
      Math.sin(arrivalT * Math.PI * 2.9 + (isBackLayer ? 0.65 : 0)) *
      (isBackLayer ? 5.2 : 4.8) *
      (leadU - 0.5);

    const impactCrest =
      arrivalDamp *
      sloshStartFade *
      -Math.cos(arrivalT * Math.PI * 3.1 - leadU * Math.PI * 1.35 + (isBackLayer ? 0.85 : 0)) *
      (isBackLayer ? 3.8 : 3.4);

    // Taper wave displacement gently near walls so corners stay fluid
    const wallTaper = 0.45 + 0.55 * Math.sin(u * Math.PI);
    const totalRelY =
      yBase + (launchWave + flightWave + sloshTilt + impactCrest) * wallTaper;

    return topOffset + clamp(totalRelY, 0.6, height - rBot - 3);
  };

  const buildSingleContour = (isBackLayer: boolean): { contour: string; topCurve: string } => {
    const innerLeft = x0 + rSideTop;
    const innerRight = x1 - rSideTop;
    const span = Math.max(4, innerRight - innerLeft);

    const topPts: Point[] = [];
    for (let i = 0; i <= TOP_SAMPLES; i++) {
      const u = i / TOP_SAMPLES;
      topPts.push({
        x: innerLeft + u * span,
        y: sampleSurface(u, isBackLayer),
      });
    }

    const first = topPts[0];
    const last = topPts[topPts.length - 1];
    const startLeftY = clamp(first.y + rSideTop * 0.72, topOffset + 1, bottom - rBot);
    const endRightY = clamp(last.y + rSideTop * 0.72, topOffset + 1, bottom - rBot);

    const curveBody = smoothCurveSegments(topPts);
    const topCurve = `M ${first.x.toFixed(2)} ${first.y.toFixed(2)}${curveBody}`;

    const contour = [
      `M ${x0.toFixed(2)} ${startLeftY.toFixed(2)}`,
      `Q ${x0.toFixed(2)} ${first.y.toFixed(2)}, ${first.x.toFixed(2)} ${first.y.toFixed(2)}`,
      curveBody,
      `Q ${x1.toFixed(2)} ${last.y.toFixed(2)}, ${x1.toFixed(2)} ${endRightY.toFixed(2)}`,
      `L ${x1.toFixed(2)} ${(bottom - rBot).toFixed(2)}`,
      `Q ${x1.toFixed(2)} ${bottom.toFixed(2)}, ${(x1 - rBot).toFixed(2)} ${bottom.toFixed(2)}`,
      `L ${(x0 + rBot).toFixed(2)} ${bottom.toFixed(2)}`,
      `Q ${x0.toFixed(2)} ${bottom.toFixed(2)}, ${x0.toFixed(2)} ${(bottom - rBot).toFixed(2)}`,
      'Z',
    ].join(' ');

    return { contour, topCurve };
  };

  const mainRes = buildSingleContour(false);
  const backRes = isSettled ? mainRes : buildSingleContour(true);
  const activeMotionEnv = isSettled ? 0 : Math.sin(t * Math.PI);

  return {
    main: mainRes.contour,
    back: backRes.contour,
    meniscus: mainRes.topCurve,
    backOpacity: isSettled ? 0 : 0.44 * activeMotionEnv,
    meniscusOpacity: isSettled ? 0.24 : 0.24 + 0.34 * activeMotionEnv,
  };
}

/**
 * Water-in-glass liquid indicator overlay spanning the entire `tablist` track.
 * Drives an SVG liquid contour via a finite ~540ms `requestAnimationFrame`
 * spring/wave simulation whenever `activeIndex` changes, then halts completely
 * at rest (`0%` idle CPU/GPU).
 */
export const LiquidSloshTrack: React.FC<LiquidSloshTrackProps> = ({
  containerRef,
  tabRefs,
  activeIndex,
  layoutSignature = '',
  liquidBackground,
  borderRadius = 10,
  showDividers = true,
  tabCount,
}) => {
  const gradId = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();
  const gradientStops = useMemo(
    () => extractGradientStops(liquidBackground),
    [liquidBackground]
  );

  const backPathRef = useRef<SVGPathElement>(null);
  const mainPathRef = useRef<SVGPathElement>(null);
  const meniscusPathRef = useRef<SVGPathElement>(null);
  const reducedPillRef = useRef<HTMLDivElement>(null);
  const dividerRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const prevIndexRef = useRef<number>(activeIndex);
  const currentRectRef = useRef<TabRect | null>(null);
  const rafRef = useRef<number | null>(null);

  const measureTab = (index: number): TabRect | null => {
    const el = tabRefs.current[index];
    if (!el) return null;
    return {
      left: el.offsetLeft,
      top: el.offsetTop,
      width: el.offsetWidth,
      height: el.offsetHeight,
    };
  };

  const syncDividers = () => {
    if (!showDividers) return;
    for (let i = 0; i < Math.max(0, tabCount - 1); i++) {
      const divEl = dividerRefs.current[i];
      const a = tabRefs.current[i];
      const b = tabRefs.current[i + 1];
      if (!divEl) continue;
      if (!a || !b || Math.abs(a.offsetTop - b.offsetTop) > 4) {
        divEl.style.opacity = '0';
        continue;
      }
      const leftEl = a.offsetLeft < b.offsetLeft ? a : b;
      const rightEl = a.offsetLeft < b.offsetLeft ? b : a;
      const midX = (leftEl.offsetLeft + leftEl.offsetWidth + rightEl.offsetLeft) / 2;
      divEl.style.left = `${midX}px`;
      divEl.style.top = `${a.offsetTop + 7}px`;
      divEl.style.height = `${Math.max(12, a.offsetHeight - 14)}px`;
      divEl.style.opacity = '1';
    }
  };

  const applyPaths = (paths: BuiltWavePaths) => {
    if (mainPathRef.current) {
      mainPathRef.current.setAttribute('d', paths.main);
    }
    if (backPathRef.current) {
      backPathRef.current.setAttribute('d', paths.back);
      backPathRef.current.style.opacity = String(paths.backOpacity);
    }
    if (meniscusPathRef.current) {
      meniscusPathRef.current.setAttribute('d', paths.meniscus);
      meniscusPathRef.current.style.opacity = String(paths.meniscusOpacity);
    }
  };

  const snapToRect = (rect: TabRect) => {
    currentRectRef.current = rect;
    if (prefersReduced) {
      if (reducedPillRef.current) {
        const yRest = Math.max(3.2, Math.min(5, rect.height * 0.13));
        reducedPillRef.current.style.transform = `translate3d(${rect.left}px, ${rect.top + yRest}px, 0)`;
        reducedPillRef.current.style.width = `${rect.width}px`;
        reducedPillRef.current.style.height = `${Math.max(12, rect.height - yRest)}px`;
      }
      return;
    }
    const calm = buildLiquidPaths(
      rect.left,
      rect.left + rect.width,
      rect.top,
      rect.height,
      1,
      0,
      rect.width,
      borderRadius
    );
    applyPaths(calm);
  };

  useLayoutEffect(() => {
    syncDividers();
    const target = measureTab(activeIndex);
    if (!target) return;

    const indexChanged = prevIndexRef.current !== activeIndex;
    const fromRect = currentRectRef.current;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const rowChanged = fromRect ? Math.abs(target.top - fromRect.top) > 6 : false;

    if (prefersReduced || !indexChanged || !fromRect || rowChanged) {
      prevIndexRef.current = activeIndex;
      snapToRect(target);
      const rafSnap = requestAnimationFrame(() => {
        syncDividers();
        const fresh = measureTab(activeIndex);
        if (fresh && fresh.width > 0 && fresh.height > 0) {
          snapToRect(fresh);
        }
      });
      return () => cancelAnimationFrame(rafSnap);
    }

    prevIndexRef.current = activeIndex;

    const fromLeft = fromRect.left;
    const fromRight = fromRect.left + fromRect.width;
    const toLeft = target.left;
    const toRight = target.left + target.width;

    const fromCenter = (fromLeft + fromRight) / 2;
    const toCenter = (toLeft + toRight) / 2;
    const dir = toCenter >= fromCenter ? 1 : -1;

    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = clamp(elapsed / SLOSH_DURATION_MS, 0, 1);

      // Leading edge sprints ahead while trailing edge lags ~10% behind -> organic liquid stretch
      const leadProgress = easeInOutCubic(clamp(t / 0.66, 0, 1));
      const trailProgress = easeInOutCubic(clamp((t - 0.1) / 0.64, 0, 1));

      const leftProgress = dir > 0 ? trailProgress : leadProgress;
      const rightProgress = dir > 0 ? leadProgress : trailProgress;

      const curLeft = fromLeft + (toLeft - fromLeft) * leftProgress;
      const curRight = fromRight + (toRight - fromRight) * rightProgress;
      const curTop = fromRect.top + (target.top - fromRect.top) * leadProgress;
      const curHeight = fromRect.height + (target.height - fromRect.height) * leadProgress;

      currentRectRef.current = {
        left: curLeft,
        top: curTop,
        width: curRight - curLeft,
        height: curHeight,
      };

      const paths = buildLiquidPaths(
        curLeft,
        curRight,
        curTop,
        curHeight,
        t,
        dir,
        target.width,
        borderRadius
      );
      applyPaths(paths);

      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        currentRectRef.current = target;
      }
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [activeIndex, layoutSignature, prefersReduced, borderRadius, showDividers, tabCount]);

  // Keep resting indicator and dividers aligned cleanly on container resize
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver(() => {
      syncDividers();
      if (rafRef.current !== null) return;
      const rect = measureTab(activeIndex);
      if (rect) snapToRect(rect);
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [activeIndex, prefersReduced, borderRadius, showDividers, tabCount]);

  const fillRef = gradientStops ? `url(#liquid-fill-${gradId})` : 'var(--accent)';

  return (
    <>
      {/* Subtle vertical glass chamber dividers behind the liquid */}
      {showDividers && tabCount > 1 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          {Array.from({ length: tabCount - 1 }).map((_, idx) => (
            <span
              key={idx}
              ref={(el) => {
                dividerRefs.current[idx] = el;
              }}
              className="absolute w-px -translate-x-1/2 bg-[var(--border-hairline)]/75 transition-opacity duration-150"
              style={{ opacity: 0 }}
            />
          ))}
        </div>
      )}

      {prefersReduced ? (
        <div
          ref={reducedPillRef}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 transition-opacity duration-150 shadow-sm"
          style={{
            borderRadius,
            background: liquidBackground ?? 'var(--accent)',
          }}
        />
      ) : (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
        >
          {gradientStops && (
            <defs>
              <linearGradient id={`liquid-fill-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={gradientStops[0]} />
                <stop offset="100%" stopColor={gradientStops[1]} />
              </linearGradient>
            </defs>
          )}
          {/* Translucent back wave depth layer during travel/slosh */}
          <path ref={backPathRef} fill={fillRef} opacity={0} />
          {/* Primary liquid body */}
          <path ref={mainPathRef} fill={fillRef} />
          {/* Crisp specular meniscus rim along top surface */}
          <path
            ref={meniscusPathRef}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={1.5}
            strokeLinecap="round"
            opacity={0.24}
          />
        </svg>
      )}
    </>
  );
};
