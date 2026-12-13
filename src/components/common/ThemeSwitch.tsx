import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { AppSettings } from '../../types';

export function ThemeSwitch({value,onChange}:{value:AppSettings['theme'];onChange:(theme:AppSettings['theme'])=>void}) {
  const reduce = useReducedMotion();
  return <div className="theme-switch" role="group" aria-label="پوستهٔ برنامه">
    {([{id:'system',label:'سیستم',Icon:Monitor},{id:'light',label:'روشن',Icon:Sun},{id:'dark',label:'تاریک',Icon:Moon}] as const).map(({id,label,Icon})=><button key={id} type="button" aria-label={label} aria-pressed={value===id} onClick={()=>onChange(id)}>
      {value===id&&<motion.span className="theme-switch-thumb" layoutId="theme-switch-thumb" transition={reduce?{duration:0}:{type:'spring',stiffness:420,damping:34}}/>}<Icon size={16}/>
    </button>)}
    {!reduce&&value!=='system'&&<span key={value} className={`theme-glow theme-glow-${value}`} aria-hidden="true"/>}
  </div>;
}
