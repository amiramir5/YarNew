import { useEffect, useState } from 'react';
import type { Result } from '../lib/studyRace';
import { fmtClock } from '../lib/jalali';
import './tug.css';

const art = import.meta.glob<string>('../assets/tug/*-*.webp', {eager:true, import:'default'});
type Props = {
  mine: number; partner: number; myName: string; partnerName: string;
  result: Result; girlOnMySide: boolean; still: boolean; caption: string;
};

export function TugOfWar({mine,partner,myName,partnerName,result,girlOnMySide,still,caption}: Props) {
  const scene = result === 'me' || result === 'partner'
    ? (result === 'me') === girlOnMySide ? 'girl' : 'boy'
    : result === 'loss' ? 'loss' : 'pull';
  const [failed,setFailed] = useState('');
  const [reduce,setReduce] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduce(motion.matches);
    motion.addEventListener?.('change',update);
    return () => motion.removeEventListener?.('change',update);
  },[]);
  const animated = !still && !reduce && result !== 'tie' && failed !== scene;
  const src = art[`../assets/tug/${scene}-${animated ? 'motion' : 'still'}.webp`];
  const offset = result === 'pull' ? Math.tanh((girlOnMySide ? partner-mine : mine-partner)/7200)*3 : 0;
  const score = (own:boolean) => <div className="tug-person" data-own={own}>
    <bdi>{own ? myName : partnerName}</bdi>
    <strong>{fmtClock(own ? mine : partner)}</strong>
  </div>;
  return <section className="tug-arena" dir="ltr" aria-label="طناب‌کشی مطالعه">
    <div className="tug-scores">
      {score(girlOnMySide)}
      <span dir="rtl" aria-live={result === 'pull' ? 'off' : 'polite'}>{caption}</span>
      {score(!girlOnMySide)}
    </div>
    <div className="tug-scene">
      <img key={scene} src={src} width="576" height="324" alt="" draggable={false}
        style={{transform:`translateX(${offset}%)`}} onError={() => setFailed(scene)} />
    </div>
  </section>;
}
