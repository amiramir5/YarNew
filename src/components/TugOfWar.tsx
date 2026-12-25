import { useEffect, useRef, useState } from 'react';
import pull from '../assets/tug/pull.mp4';
import boy from '../assets/tug/boy.mp4';
import girl from '../assets/tug/girl.mp4';
import loss from '../assets/tug/loss.mp4';
import start from '../assets/tug/pull.webp';
import boyEnd from '../assets/tug/boy.webp';
import girlEnd from '../assets/tug/girl.webp';
import lossEnd from '../assets/tug/loss.webp';
import type { Result } from '../lib/studyRace';
import './tug.css';

const clips = { pull: [pull,start], boy: [boy,boyEnd], girl: [girl,girlEnd], loss: [loss,lossEnd] };
type Props = { mine: number; partner: number; active: boolean; result?: Result; girlOnMySide?: boolean };

export function TugOfWar({ mine, partner, active, result='pull', girlOnMySide=false }: Props) {
  const scene = result === 'me' || result === 'partner'
    ? (result === 'me') === girlOnMySide ? 'girl' : 'boy'
    : result === 'tie' ? 'pull' : result;
  const lead = (girlOnMySide ? partner-mine : mine-partner) / 3600;
  const offset = result === 'pull' ? Math.tanh(lead / 2) * 3.5 : 0;
  const [paused,setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [finished,setFinished] = useState(false);
  const [replay,setReplay] = useState(0);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setPaused(motion.matches);
    motion.addEventListener?.('change',change);
    return () => motion.removeEventListener?.('change',change);
  },[]);
  useEffect(() => setFinished(false),[scene]);
  const moving = result === 'pull' ? active : result !== 'tie';
  return <div className="study-tug" dir="ltr">
    <div style={{transform: `translateX(${offset}%) scale(${1 + Math.abs(offset)/50})`}}>
      <Clip key={scene+replay} scene={scene} play={moving && !paused} onEnd={() => setFinished(true)} />
    </div>
    {moving && <button type="button" onClick={() => {
      if (finished) { setReplay(n => n+1); setFinished(false); setPaused(false); }
      else setPaused(!paused);
    }} aria-label={finished ? 'پخش دوباره' : paused ? 'پخش حرکت طناب‌کشی' : 'توقف حرکت طناب‌کشی'}>{finished ? '↻' : paused ? '▶' : 'Ⅱ'}</button>}
  </div>;
}

function Clip({ scene, play, onEnd }: { scene: keyof typeof clips; play: boolean; onEnd: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [src,poster] = clips[scene];
  useEffect(() => {
    const video = ref.current!;
    let visible = !('IntersectionObserver' in window);
    let disposed = false;
    const update = () => {
      if (disposed) return;
      if (!play || !visible || document.hidden || video.ended) {
        video.pause();
        return;
      }
      if (!video.hasAttribute('src')) video.src = src;
      video.play().catch(() => { if (!disposed && video.paused) video.style.visibility = 'hidden'; });
    };
    const observer = visible ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer?.observe(video);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      disposed = true;
      observer?.disconnect();
      document.removeEventListener('visibilitychange',update);
      video.pause();
    };
  }, [src,play]);
  return <div style={{backgroundImage:`url(${poster})`,backgroundSize:'cover'}}>
    <video ref={ref} muted playsInline loop={scene === 'pull'} preload="none" aria-hidden="true" onEnded={onEnd}
      onPlaying={e => e.currentTarget.style.visibility='visible'}
      onError={e => e.currentTarget.style.visibility='hidden'} />
  </div>;
}
