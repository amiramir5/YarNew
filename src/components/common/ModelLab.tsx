import React, {useEffect,useRef,useState} from 'react';
import {discoverModels,ModelProvider,ModelTrial,probeModel,savedModelTrials,saveModelTrials} from '../../lib/modelRouting';

export function ModelLab({provider,base='',apiKey,model,onModel}:{provider:ModelProvider;base?:string;apiKey:string;model:string;onModel:(id:string)=>void}) {
  const [models,setModels] = useState<string[]>([]);
  const [trials,setTrials] = useState<ModelTrial[]>(() => savedModelTrials(provider,base));
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState('');
  const [vision,setVision] = useState(false);
  const generation = useRef(0);
  useEffect(() => { generation.current++;setModels([]);setTrials(savedModelTrials(provider,base));setBusy(false);setStatus('');return () => {generation.current++;}; },[provider,base,apiKey]);
  const discover = async () => {const gen=++generation.current;setBusy(true);try {const ids=await discoverModels(provider,apiKey,base);if(gen===generation.current) {setModels(ids);setStatus(`${ids.length} مدل پیدا شد. تست اختیاری است و سهمیه مصرف می‌کند.`);}} catch {if(gen===generation.current)setStatus('فهرست در دسترس نیست؛ کلید، شبکه و CORS را بررسی کن.');}finally {if(gen===generation.current)setBusy(false);}};
  const test = async () => {
    const gen=++generation.current;setBusy(true);const results:ModelTrial[]=[];
    const canvas=document.createElement('canvas');canvas.width=8;canvas.height=8;const ctx=canvas.getContext('2d')!;ctx.fillStyle='#ff0000';ctx.fillRect(0,0,8,8);
    const image=vision ? {mimeType:'image/png',data:canvas.toDataURL().split(',')[1]} : undefined;
    for(const [index,id] of models.entries()) {
      if(gen!==generation.current)break;
      setStatus(`آزمون ${index+1} از ${models.length} · ${id}`);
      const start=performance.now();let ok=false;
      try {const reply=await probeModel(provider,base,apiKey,id,image);ok=image ? /red|قرمز/i.test(reply) : /OK/i.test(reply);}catch { /* Failed candidates remain visible and are excluded from auto routing. */ }
      if(gen!==generation.current)break;
      results.push({id,ms:Math.round(performance.now()-start),ok,vision:!!image&&ok,testedAt:Date.now()});
      setTrials([...results].sort((a,b)=>Number(b.ok)-Number(a.ok)||a.ms-b.ms));
      saveModelTrials(provider,base,results);
    }
    if(gen===generation.current) {setBusy(false);setStatus('تست تمام شد؛ زمان پاسخ کوتاه است، نه پینگ شبکه یا تضمین کیفیت.');}
  };
  return <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h4 className="text-sm font-black">انتخاب هوشمند مدل</h4><p className="text-xs leading-6 text-[var(--ink-muted)]">سرعت واقعی پاسخ · ذخیرهٔ نتیجه تا ۷ روز</p></div><button type="button" onClick={()=>onModel('auto')} className={`rounded-xl px-4 py-3 text-xs font-bold ${model==='auto'?'neu-btn-primary':'yar-surface'}`}>خودکار · اول سرعت</button></div>
    <p className="text-xs leading-6">خودکار بین مدل‌های موفقِ تست‌شده انتخاب می‌کند و با خطا سراغ بعدی می‌رود. تست رنگ فقط پذیرش تصویر را می‌سنجد؛ دقت خواندن دست‌خط نیاز به بازبینی تو دارد.</p>
    <div className="flex flex-wrap gap-2"><button type="button" disabled={busy||!apiKey.trim()} onClick={discover} className="yar-surface px-4 py-3 rounded-xl text-xs">۱ · دریافت مدل‌ها</button><button type="button" disabled={busy||!models.length} onClick={()=>{if(window.confirm(`برای ${models.length} مدل درخواست آزمایشی ارسال می‌شود و سهمیه مصرف می‌کند. ادامه می‌دهی؟`)) void test();}} className="neu-btn-primary px-4 py-3 rounded-xl text-xs disabled:opacity-50">۲ · تست {models.length || 'همهٔ'} مدل‌ها</button>{busy&&<button type="button" onClick={()=>{generation.current++;setBusy(false);setStatus('متوقف شد؛ درخواست در حال اجرا ممکن است سهمیه مصرف کند.');}} className="yar-surface px-4 py-3 rounded-xl text-xs">توقف</button>}</div>
    <label className="flex gap-2 text-xs leading-6"><input type="checkbox" checked={vision} disabled={busy} onChange={e=>setVision(e.target.checked)}/>تست تصویری برای خواندن عکس برنامه (به‌جای تست متن)</label>
    {status&&<p role="status" className="text-xs leading-6 break-words">{status}</p>}
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-80 overflow-y-auto">{(trials.length?trials:models.map(id=>({id,ok:false,ms:0,vision:false,testedAt:0} as ModelTrial))).map(t=><div key={t.id} className={`min-w-0 rounded-xl border p-3 space-y-2 ${model===t.id?'border-[var(--accent)] bg-[var(--accent-soft)]':'border-[var(--border-hairline)]'}`}><button type="button" onClick={()=>onModel(t.id)} className="w-full text-right"><span dir="ltr" className="block text-xs font-bold break-all">{t.id}</span><span className="block text-xs text-[var(--ink-muted)] mt-2">{t.testedAt ? t.ok ? `${t.ms} ms · ${t.vision?'تصویر':'متن'}` : 'ناموفق / خارج از سهمیه / ناسازگار' : 'تست نشده'}</span></button>{t.ok&&<button type="button" className="text-xs py-2 text-[var(--accent-ink)]" onClick={()=>{const next=trials.map(trial=>({...trial,fallback:trial.id===t.id&&!t.fallback}));setTrials(next);saveModelTrials(provider,base,next);}}>{t.fallback?'✓ پشتیبان دقیق‌تر منتخب من':'تعیین به‌عنوان پشتیبان دقیق‌تر'}</button>}</div>)}</div>
    <p className="text-xs text-[var(--ink-muted)] leading-6">اگر مدلی را دقیق‌تر می‌دانی، پشتیبانش کن تا بعد از شکست سریع‌ترین مدل امتحان شود. برنامه از تست سرعت، قدرت علمی مدل را حدس نمی‌زند. پاسخِ اشتباه با ساختار معتبر هم ممکن است قابل تشخیص نباشد.</p>
    {provider==='groq'&&<p className="text-xs leading-6 text-[var(--ink-muted)]">برای سهمیهٔ رایگان Groq، حساب Free را در خود Groq نگه دار. API مدل‌ها قیمت و باقی‌ماندهٔ سهمیه را اعلام نمی‌کند؛ این برنامه اعتبار پولی خریداری نمی‌کند.</p>}
  </section>;
}
