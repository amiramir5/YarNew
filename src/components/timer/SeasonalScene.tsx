import React, { memo, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Flower2, Leaf, Snowflake, Sun } from 'lucide-react';
import { EASE_SMOOTH } from '../motion/MotionPrimitives';
import { getDateISO, isoToJalali } from '../../utils/persian';
import springImg from '../../assets/images/timer_season_spring_1795895135225.jpg';
import summerImg from '../../assets/images/timer_season_summer_1795895136912.jpg';
import autumnImg from '../../assets/images/timer_season_autumn_1795895137704.jpg';
import winterImg from '../../assets/images/timer_season_winter_serene_1795897634841.jpg';

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type SeasonPreference = 'auto' | SeasonId;

export interface SeasonUITheme {
  accent: string;
  accentHover: string;
  onSolid: string;
  inkLight: string;
  inkDark: string;
  softLight: string;
  softHoverLight: string;
  softDark: string;
  softHoverDark: string;
  shadowLight: string;
  shadowDark: string;
  auraLight: string;
  auraDark: string;
  surfaceLight: string;
  surfaceDark: string;
  subtleLight: string;
  subtleDark: string;
  hoverLight: string;
  hoverDark: string;
  borderLight: string;
  borderDark: string;
  borderStrongLight: string;
  borderStrongDark: string;
  liquidGradient: string;
}

export interface SeasonThemeConfig {
  id: SeasonId;
  label: string;
  subtitle: string;
  image: string;
  fallbackGradient: string;
  icon: React.FC<{ className?: string }>;
  ringStops: [string, string, string];
  ringTrack: string;
  ringFill: string;
  veilGradient: string;
  borderClass: string;
  playButtonClass: string;
  chipActiveClass: string;
  accentTextClass: string;
  badgeTextClass: string;
  finishHoverClass: string;
  uiTheme: SeasonUITheme;
}

export const SEASON_THEMES: Record<SeasonId, SeasonThemeConfig> = {
  spring: {
    id: 'spring',
    label: 'بهار',
    subtitle: 'شکوفه‌های بهاری',
    image: springImg,
    fallbackGradient: 'linear-gradient(180deg, #2B244C 0%, #5B436E 55%, #231D3D 100%)',
    icon: Flower2,
    ringStops: ['#FF9EC7', '#C4A5FF', '#7BA8FF'],
    ringTrack: 'rgba(255, 226, 240, 0.2)',
    ringFill: 'rgba(24, 18, 44, 0.44)',
    veilGradient:
      'linear-gradient(180deg, rgba(24,18,46,0.62) 0%, rgba(39,28,66,0.24) 48%, rgba(20,16,38,0.68) 100%)',
    borderClass: 'border-[#634980]/60',
    playButtonClass: 'bg-[#FFEAF3] hover:bg-white text-[#4A2044]',
    chipActiveClass: 'bg-[#FF9EC7]/28 text-[#FFE8F2] border-[#FF9EC7]/55',
    accentTextClass: 'text-[#FFD6E8]',
    badgeTextClass: 'text-[#F5C6E0]',
    finishHoverClass: 'hover:bg-[#E079A8]',
    uiTheme: {
      accent: '#C9427B',
      accentHover: '#B5366C',
      onSolid: '#FFFFFF',
      inkLight: '#A82E63',
      inkDark: '#F79AC2',
      softLight: 'rgba(201, 66, 123, 0.10)',
      softHoverLight: 'rgba(201, 66, 123, 0.17)',
      softDark: 'rgba(244, 134, 182, 0.16)',
      softHoverDark: 'rgba(244, 134, 182, 0.24)',
      shadowLight: 'rgba(201, 66, 123, 0.28)',
      shadowDark: 'rgba(201, 66, 123, 0.36)',
      auraLight: 'rgba(232, 121, 169, 0.14)',
      auraDark: 'rgba(201, 66, 123, 0.18)',
      surfaceLight: '#FFF9FC',
      surfaceDark: '#1C1626',
      subtleLight: '#FCEFF5',
      subtleDark: '#261E34',
      hoverLight: '#F8E3EE',
      hoverDark: '#302641',
      borderLight: '#F1D8E6',
      borderDark: '#3B2D4E',
      borderStrongLight: '#E5BED4',
      borderStrongDark: '#513E6B',
      liquidGradient: 'linear-gradient(135deg, #D94E8A 0%, #9E6CE6 100%)',
    },
  },
  summer: {
    id: 'summer',
    label: 'تابستان',
    subtitle: 'شب‌تاب‌های کوهستان',
    image: summerImg,
    fallbackGradient: 'linear-gradient(180deg, #0C2536 0%, #194A4D 55%, #091C24 100%)',
    icon: Sun,
    ringStops: ['#FFE07D', '#34D399', '#38BDF8'],
    ringTrack: 'rgba(216, 255, 240, 0.18)',
    ringFill: 'rgba(8, 28, 36, 0.46)',
    veilGradient:
      'linear-gradient(180deg, rgba(7,24,35,0.60) 0%, rgba(12,40,48,0.22) 48%, rgba(6,22,28,0.68) 100%)',
    borderClass: 'border-[#2D646B]/60',
    playButtonClass: 'bg-[#E5FFF5] hover:bg-white text-[#103C34]',
    chipActiveClass: 'bg-[#34D399]/28 text-[#D8FFF0] border-[#34D399]/55',
    accentTextClass: 'text-[#BFF5DF]',
    badgeTextClass: 'text-[#FCE59E]',
    finishHoverClass: 'hover:bg-[#19B889]',
    uiTheme: {
      accent: '#0E9472',
      accentHover: '#0B7D60',
      onSolid: '#FFFFFF',
      inkLight: '#0B785C',
      inkDark: '#5CE5C1',
      softLight: 'rgba(14, 148, 114, 0.10)',
      softHoverLight: 'rgba(14, 148, 114, 0.17)',
      softDark: 'rgba(52, 211, 153, 0.16)',
      softHoverDark: 'rgba(52, 211, 153, 0.24)',
      shadowLight: 'rgba(14, 148, 114, 0.26)',
      shadowDark: 'rgba(14, 148, 114, 0.34)',
      auraLight: 'rgba(52, 211, 153, 0.13)',
      auraDark: 'rgba(20, 184, 145, 0.16)',
      surfaceLight: '#F6FCF9',
      surfaceDark: '#102022',
      subtleLight: '#EAF7F1',
      subtleDark: '#162C2E',
      hoverLight: '#DCF1E8',
      hoverDark: '#1E3A3C',
      borderLight: '#CFECE0',
      borderDark: '#234548',
      borderStrongLight: '#B2DEC9',
      borderStrongDark: '#305E62',
      liquidGradient: 'linear-gradient(135deg, #0E9472 0%, #1BA6C4 100%)',
    },
  },
  autumn: {
    id: 'autumn',
    label: 'پاییز',
    subtitle: 'برگ‌ریزان پاییزی',
    image: autumnImg,
    fallbackGradient: 'linear-gradient(180deg, #2D1F3B 0%, #7C443B 55%, #24141D 100%)',
    icon: Leaf,
    ringStops: ['#FCD34D', '#FB923C', '#F43F5E'],
    ringTrack: 'rgba(255, 232, 204, 0.2)',
    ringFill: 'rgba(32, 18, 28, 0.46)',
    veilGradient:
      'linear-gradient(180deg, rgba(28,17,38,0.62) 0%, rgba(52,27,36,0.22) 48%, rgba(28,15,24,0.70) 100%)',
    borderClass: 'border-[#7D4A4B]/60',
    playButtonClass: 'bg-[#FFF0DF] hover:bg-white text-[#522316]',
    chipActiveClass: 'bg-[#FB923C]/30 text-[#FFEDD6] border-[#FB923C]/60',
    accentTextClass: 'text-[#FFDAB3]',
    badgeTextClass: 'text-[#FCD34D]',
    finishHoverClass: 'hover:bg-[#E87A2E]',
    uiTheme: {
      accent: '#C95D1E',
      accentHover: '#B24E14',
      onSolid: '#FFFFFF',
      inkLight: '#A84812',
      inkDark: '#FDBA74',
      softLight: 'rgba(201, 93, 30, 0.11)',
      softHoverLight: 'rgba(201, 93, 30, 0.18)',
      softDark: 'rgba(251, 146, 60, 0.16)',
      softHoverDark: 'rgba(251, 146, 60, 0.24)',
      shadowLight: 'rgba(201, 93, 30, 0.28)',
      shadowDark: 'rgba(201, 93, 30, 0.36)',
      auraLight: 'rgba(251, 146, 60, 0.14)',
      auraDark: 'rgba(201, 93, 30, 0.18)',
      surfaceLight: '#FFF9F4',
      surfaceDark: '#211619',
      subtleLight: '#FDEFE4',
      subtleDark: '#2C1E22',
      hoverLight: '#F9E1D0',
      hoverDark: '#39272C',
      borderLight: '#F2DAC9',
      borderDark: '#442E34',
      borderStrongLight: '#E5C0A7',
      borderStrongDark: '#5D3F47',
      liquidGradient: 'linear-gradient(135deg, #D96926 0%, #C94563 100%)',
    },
  },
  winter: {
    id: 'winter',
    label: 'زمستان',
    subtitle: 'بارش آرام برف',
    image: winterImg,
    fallbackGradient: 'linear-gradient(180deg, #0E1D45 0%, #1E3E6E 55%, #0D1938 100%)',
    icon: Snowflake,
    ringStops: ['#A5F3FC', '#7DA4FF', '#C4B5FD'],
    ringTrack: 'rgba(218, 238, 255, 0.2)',
    ringFill: 'rgba(11, 20, 48, 0.48)',
    veilGradient:
      'linear-gradient(180deg, rgba(9,19,46,0.48) 0%, rgba(15,32,70,0.16) 48%, rgba(9,20,46,0.54) 100%)',
    borderClass: 'border-[#3C568F]/60',
    playButtonClass: 'bg-[#E6F3FF] hover:bg-white text-[#172B59]',
    chipActiveClass: 'bg-[#7DD3FC]/28 text-[#E5F6FF] border-[#7DD3FC]/55',
    accentTextClass: 'text-[#CDEAFF]',
    badgeTextClass: 'text-[#BAE6FD]',
    finishHoverClass: 'hover:bg-[#3B82F6]',
    uiTheme: {
      accent: '#2D64CF',
      accentHover: '#2352B2',
      onSolid: '#FFFFFF',
      inkLight: '#224FA9',
      inkDark: '#93C5FD',
      softLight: 'rgba(45, 100, 207, 0.10)',
      softHoverLight: 'rgba(45, 100, 207, 0.17)',
      softDark: 'rgba(125, 211, 252, 0.15)',
      softHoverDark: 'rgba(125, 211, 252, 0.23)',
      shadowLight: 'rgba(45, 100, 207, 0.26)',
      shadowDark: 'rgba(45, 100, 207, 0.34)',
      auraLight: 'rgba(125, 164, 255, 0.14)',
      auraDark: 'rgba(59, 130, 246, 0.16)',
      surfaceLight: '#F7FAFF',
      surfaceDark: '#131C30',
      subtleLight: '#ECF3FE',
      subtleDark: '#1B2742',
      hoverLight: '#DFEAFC',
      hoverDark: '#233356',
      borderLight: '#D7E3F8',
      borderDark: '#293A5D',
      borderStrongLight: '#B8CEF2',
      borderStrongDark: '#38507F',
      liquidGradient: 'linear-gradient(135deg, #2D64CF 0%, #6379EC 100%)',
    },
  },
};

export const SEASON_ORDER: SeasonId[] = ['spring', 'summer', 'autumn', 'winter'];

export function getDefaultJalaliSeason(): SeasonId {
  const { jm } = isoToJalali(getDateISO(0));
  if (jm <= 3) return 'spring';
  if (jm <= 6) return 'summer';
  if (jm <= 9) return 'autumn';
  return 'winter';
}

interface Particle {
  x: number;
  y: number;
  size: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  opacity: number;
  color: string;
  layer: number;
}

function createParticles(season: SeasonId, width: number, height: number): Particle[] {
  const particles: Particle[] = [];

  if (season === 'winter') {
    const count = 62;
    for (let i = 0; i < count; i++) {
      const layer = i % 3;
      const size =
        layer === 0
          ? 1.2 + Math.random() * 0.8
          : layer === 1
            ? 1.9 + Math.random() * 1.1
            : 2.7 + Math.random() * 1.4;
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size,
        vx: -0.2 - Math.random() * 0.25,
        vy: (layer === 0 ? 0.4 : layer === 1 ? 0.72 : 1.1) + Math.random() * 0.42,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.016,
        swayAmp: 0.26 + Math.random() * 0.45,
        swayFreq: 0.01 + Math.random() * 0.014,
        phase: Math.random() * Math.PI * 2,
        opacity:
          layer === 0
            ? 0.34 + Math.random() * 0.18
            : layer === 1
              ? 0.5 + Math.random() * 0.18
              : 0.65 + Math.random() * 0.15,
        color: '#FFFFFF',
        layer,
      });
    }
  } else if (season === 'spring') {
    const palette = ['#FFD1E6', '#FFA8CE', '#FFEBF4', '#F99BC4', '#FFFFFF'];
    const count = 36;
    for (let i = 0; i < count; i++) {
      const layer = i % 3;
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: (layer === 0 ? 3.3 : layer === 1 ? 4.8 : 6.4) + Math.random() * 1.6,
        vx: -0.4 - Math.random() * 0.45,
        vy: 0.5 + Math.random() * 0.55,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.036,
        swayAmp: 0.52 + Math.random() * 0.7,
        swayFreq: 0.015 + Math.random() * 0.016,
        phase: Math.random() * Math.PI * 2,
        opacity: layer === 0 ? 0.42 : layer === 1 ? 0.58 : 0.72,
        color: palette[i % palette.length],
        layer,
      });
    }
  } else if (season === 'autumn') {
    const palette = ['#FF7B29', '#F97316', '#FBBF24', '#EF4444', '#F59E0B', '#EA580C'];
    const count = 32;
    for (let i = 0; i < count; i++) {
      const layer = i % 3;
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: (layer === 0 ? 4.6 : layer === 1 ? 6.4 : 8.2) + Math.random() * 2.1,
        vx: -0.5 - Math.random() * 0.52,
        vy: 0.65 + Math.random() * 0.65,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.045,
        swayAmp: 0.7 + Math.random() * 0.85,
        swayFreq: 0.016 + Math.random() * 0.018,
        phase: Math.random() * Math.PI * 2,
        opacity: layer === 0 ? 0.48 : layer === 1 ? 0.64 : 0.76,
        color: palette[i % palette.length],
        layer,
      });
    }
  } else {
    // Summer: Delicate luminous golden fireflies & warm starlight motes
    const palette = ['#FDE68A', '#FCD34D', '#A7F3D0', '#FEF08A'];
    const count = 40;
    for (let i = 0; i < count; i++) {
      const layer = i % 3;
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: (layer === 0 ? 1.3 : layer === 1 ? 1.9 : 2.6) + Math.random() * 0.9,
        vx: (Math.random() - 0.5) * 0.36,
        vy: -0.2 - Math.random() * 0.36,
        angle: Math.random() * Math.PI * 2,
        spin: 0.024 + Math.random() * 0.028,
        swayAmp: 0.4 + Math.random() * 0.55,
        swayFreq: 0.012 + Math.random() * 0.015,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.38 + Math.random() * 0.36,
        color: palette[i % palette.length],
        layer,
      });
    }
  }

  return particles;
}

function drawParticle(ctx: CanvasRenderingContext2D, p: Particle, season: SeasonId, tick: number) {
  ctx.save();
  ctx.translate(p.x, p.y);

  if (season === 'winter') {
    ctx.globalAlpha = p.opacity;
    const halo = p.size * 1.55;
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, halo);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.5, 'rgba(225,244,255,0.65)');
    grad.addColorStop(1, 'rgba(200,232,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, halo, 0, Math.PI * 2);
    ctx.fill();
  } else if (season === 'spring') {
    ctx.rotate(p.angle);
    const flutter = 0.5 + 0.5 * Math.abs(Math.sin(tick * 0.03 + p.phase));
    ctx.scale(1, flutter);
    ctx.globalAlpha = p.opacity;
    ctx.shadowColor = 'rgba(255, 190, 225, 0.35)';
    ctx.shadowBlur = 3;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.moveTo(0, -p.size);
    ctx.bezierCurveTo(p.size * 0.85, -p.size * 0.65, p.size * 0.9, p.size * 0.55, 0, p.size);
    ctx.bezierCurveTo(-p.size * 0.9, p.size * 0.55, -p.size * 0.85, -p.size * 0.65, 0, -p.size);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = p.opacity * 0.45;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(-p.size * 0.15, -p.size * 0.15, p.size * 0.28, p.size * 0.45, -0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (season === 'autumn') {
    ctx.rotate(p.angle);
    const flip = 0.42 + 0.58 * Math.abs(Math.cos(tick * 0.032 + p.phase));
    ctx.scale(1, flip);
    ctx.globalAlpha = p.opacity;
    ctx.shadowColor = 'rgba(18, 8, 12, 0.35)';
    ctx.shadowBlur = 3;
    ctx.fillStyle = p.color;
    const s = p.size;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(s * 0.9, -s * 0.25, s * 0.58, s * 0.45);
    ctx.quadraticCurveTo(s * 0.2, s * 0.85, 0, s);
    ctx.quadraticCurveTo(-s * 0.2, s * 0.85, -s * 0.58, s * 0.45);
    ctx.quadraticCurveTo(-s * 0.9, -s * 0.25, 0, -s);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,240,210,0.5)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.72);
    ctx.lineTo(0, s * 1.15);
    ctx.stroke();
  } else {
    const pulse = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(tick * p.spin + p.phase));
    ctx.globalAlpha = p.opacity * pulse;
    const haloRadius = p.size * 3.4;
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, haloRadius);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.28, p.color);
    grad.addColorStop(1, 'rgba(252, 211, 77, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, haloRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

interface SeasonalSceneProps {
  season: SeasonId;
}

/**
 * Full-box layered seasonal backdrop + 60fps Canvas 2D particle engine.
 * Preloads all 4 seasonal paintings silently for instant season switching,
 * and stays completely decoupled from 1-second timer ticks.
 */
export const SeasonalScene = memo<SeasonalSceneProps>(({ season }) => {
  const theme = SEASON_THEMES[season];
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Preload all 4 high-res seasonal paintings once so switching seasons is instant
  useEffect(() => {
    SEASON_ORDER.forEach((id) => {
      const img = new window.Image();
      img.src = SEASON_THEMES[id].image;
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = canvas.clientWidth || 380;
    let height = canvas.clientHeight || 500;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const particles = createParticles(season, width, height);

    const resize = () => {
      if (!canvas) return;
      const nextW = canvas.clientWidth || 380;
      const nextH = canvas.clientHeight || 500;
      const scaleX = width > 0 ? nextW / width : 1;
      const scaleY = height > 0 ? nextH / height : 1;
      width = nextW;
      height = nextH;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Proportionally keep particles spread across the full box on resize
      if (Math.abs(scaleX - 1) > 0.05 || Math.abs(scaleY - 1) > 0.05) {
        for (let i = 0; i < particles.length; i++) {
          particles[i].x = Math.random() * width;
          particles[i].y = Math.random() * height;
        }
      }
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    let isPageVisible = typeof document === 'undefined' ? true : !document.hidden;
    let isInViewport = true;
    let rafId = 0;
    let tick = 0;

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const loop = () => {
      if (!isPageVisible || !isInViewport) {
        rafId = 0;
        return;
      }

      tick += 1;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const sway = Math.sin(tick * p.swayFreq + p.phase) * p.swayAmp;

        p.x += p.vx + sway;
        p.y += p.vy;
        p.angle += p.spin;

        if (season === 'summer') {
          if (p.y < -18) {
            p.y = height + 14;
            p.x = Math.random() * width;
          }
          if (p.x < -18) p.x = width + 14;
          if (p.x > width + 18) p.x = -14;
        } else {
          if (p.y > height + 22) {
            p.y = -18 - Math.random() * 28;
            p.x = Math.random() * (width + 80);
          }
          if (p.x < -28) {
            p.x = width + 22;
          } else if (p.x > width + 60) {
            p.x = -18;
          }
        }

        drawParticle(ctx, p, season, tick);
      }

      rafId = window.requestAnimationFrame(loop);
    };

    const startOrPauseLoop = () => {
      if (!isPageVisible || !isInViewport) {
        stopLoop();
        return;
      }
      if (!rafId) {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    const handleVisibilityChange = () => {
      isPageVisible = !document.hidden;
      startOrPauseLoop();
    };

    const observeTarget = containerRef.current ?? canvas;
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (entry) {
                isInViewport = entry.isIntersecting;
                startOrPauseLoop();
              }
            },
            { threshold: 0 }
          )
        : null;

    io?.observe(observeTarget);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    startOrPauseLoop();

    return () => {
      stopLoop();
      ro?.disconnect();
      io?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [season]);

  return (
    <div
      ref={containerRef}
      className="pointer-events-none absolute inset-0 z-0 isolate overflow-hidden"
      style={{ background: theme.fallbackGradient }}
      aria-hidden="true"
    >
      {/* Cross-fading painted seasonal mountain landscape with gentle breathing motion */}
      <AnimatePresence mode="sync">
        <motion.div
          key={theme.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.55, ease: EASE_SMOOTH }}
          className="absolute inset-0 z-0"
        >
          <img
            src={theme.image}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-bottom select-none yar-scene-breathe"
          />
        </motion.div>
      </AnimatePresence>

      {/* Atmospheric contrast veil tuned per season so timer ring & digits stay razor-sharp */}
      <div
        className="pointer-events-none absolute inset-0 z-[1] transition-opacity duration-500"
        style={{ background: theme.veilGradient }}
      />

      {/* Full-box 60fps seasonal particles (above background image, strictly below z-10 UI) */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 z-[2] w-full h-full"
      />

      {/* Smooth bottom contrast scrim (~28% height) for crisp bottom controls & footer in all seasons */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-[28%]"
        style={{
          background:
            'linear-gradient(to top, rgba(6, 10, 24, 0.72) 0%, rgba(6, 10, 24, 0.36) 52%, rgba(6, 10, 24, 0) 100%)',
        }}
      />
    </div>
  );
});

SeasonalScene.displayName = 'SeasonalScene';
