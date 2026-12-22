import {getStored,getUserScopedKey,setStored} from './storage';
import type {Checkin} from './rhythm';
export const readDays=()=>getStored<Record<string,Checkin>>(getUserScopedKey('yar_rhythm_v1'),{})||{};
export const saveDay=(day:string,entry:Checkin)=>{
  const days={...readDays(),[day]:entry};
  if(!Object.values(entry).some(Boolean))delete days[day];
  return setStored(getUserScopedKey('yar_rhythm_v1'),days).ok;
};
export const shareRhythm=()=>getStored(getUserScopedKey('yar_share_rhythm'),false);
export const setShareRhythm=(v:boolean)=>setStored(getUserScopedKey('yar_share_rhythm'),v).ok;
