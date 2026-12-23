import React,{useEffect,useState} from 'react';
import {Cloud,Download,X} from 'lucide-react';
import {useModalA11y} from '../../hooks/useModalA11y';
import {faNum} from '../../lib/jalali';
import {getSupabaseClient} from '../../lib/supabase';
import {getActiveUserEmail,exportAllDataJson,olderNightlyCopies,removeOlderNightlyCopies,localStorageBytes} from '../../lib/storage';
import {flushOutboxQueue,getSyncStatus,subscribeToSyncStatus,loadDeadLetter,loadOutbox} from '../../lib/cloudSync';

function accountState(owner:string){
  try {
    const items=[...loadOutbox(owner),...loadDeadLetter(owner)];
    const backups=items.filter(item=>item.type==='backup').length;
    return {backups,changes:items.length-backups,copies:olderNightlyCopies(owner),bytes:localStorageBytes()};
  } catch {return null;}
}

export function StorageHelp({onClose,onSignIn,onRefresh}:{onClose:()=>void;onSignIn:()=>void;onRefresh:()=>void}) {
  const ref=useModalA11y<HTMLDivElement>(true,onClose);
  const [owner]=useState(getActiveUserEmail);
  const [state,setState]=useState(()=>accountState(owner));
  const [sync,setSync]=useState(getSyncStatus);
  const [connection,setConnection]=useState<'checking'|'offline'|'login'|'setup'|'ready'|'error'>('checking');
  const [exported,setExported]=useState(false);
  const [checked,setChecked]=useState(false);
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [revision,refresh]=useState(0);
  const [estimate,setEstimate]=useState<StorageEstimate>();
  useEffect(()=>{
    let active=true;
    navigator.storage?.estimate?.().then(result=>{if(active)setEstimate(result)}).catch(()=>{});
    return ()=>{active=false};
  },[state]);
  const mb=(bytes:number)=>faNum((bytes/1048576).toFixed(1));
  useEffect(()=>{
    let mounted=true;
    const check=async()=>{
      const client=getSupabaseClient();
      if(!navigator.onLine)return setConnection('offline');
      if(!client)return setConnection('setup');
      try {
        const {data,error}=await client.auth.getSession();
        if(mounted)setConnection(error?'error':owner&&data.session?.user.email?.toLowerCase()===owner?'ready':'login');
      }catch{if(mounted)setConnection('error')}
    };
    void check();
    const update=()=>refresh(n=>n+1);
    window.addEventListener('online',update);
    window.addEventListener('offline',update);
    const unsubscribe=subscribeToSyncStatus(s=>{setSync(s);setState(accountState(owner))});
    return ()=>{mounted=false;unsubscribe();window.removeEventListener('online',update);window.removeEventListener('offline',update)};
  },[owner,revision]);
  const pending=state && state.changes+state.backups;
  const status={checking:'در حال بررسی اتصال…',offline:'این دستگاه آفلاین است. اینترنت را وصل کن و دوباره بفرست.',login:'برای ارسال، با همان حسابی که اطلاعاتت را در آن ثبت کردی وارد شو.',setup:'اتصال ابری تنظیم نشده است. در تنظیمات، بخش همگام‌سازی را بررسی کن.',error:'ورود به حساب قابل بررسی نبود. اینترنت را بررسی کن.',
    ready:sync==='syncing'?'در حال همگام‌سازی…':sync==='error'?'آخرین همگام‌سازی خطا داشت.':pending?'ارسال این موارد هنوز تأیید نشده است.':'صف ارسال این دستگاه خالی است. این به‌تنهایی پشتیبان ابری را تأیید نمی‌کند.'}[connection];
  const retry=async()=>{
    if(owner!==getActiveUserEmail())return onClose();
    setBusy(true);setMessage('');
    try {
      if(connection==='ready'&&pending)await flushOutboxQueue();
      if(connection==='ready'&&!pending&&sync==='error')onRefresh();
      const next=accountState(owner);
      setState(next);
      if(connection==='ready'&&next&&(next.changes||next.backups))setMessage('ارسال کامل نشد. فایل پشتیبان را نگه دار و بعداً دوباره امتحان کن.');
    }catch{setMessage('ارسال تأیید نشد. دوباره امتحان کن.')}finally{refresh(n=>n+1);setBusy(false)}
  };
  const copies=state?.copies||[];
  return <div className="rn-modal-overlay fixed inset-0 z-[120] grid place-items-center p-4">
    <div className="rn-modal-backdrop absolute inset-0 bg-black/50" onClick={onClose}/>
    <div className="rn-modal-panel data-help" role="dialog" aria-modal="true" aria-labelledby="storage-help-title" tabIndex={-1} ref={ref}>
      <header><Cloud size={21}/><h2 id="storage-help-title">ذخیره و همگام‌سازی</h2><button type="button" aria-label="بستن" onClick={onClose}><X size={20}/></button></header>
      <section>
        <p role="status">{status}</p>
        {state?<strong>{faNum(state.changes)} تغییر و {faNum(state.backups)} پشتیبان در صف</strong>:<p>دسترسی به فضای مرورگر ممکن نیست.</p>}
        {connection==='login'?<button onClick={onSignIn}>ورود به حساب</button>:(!!pending||sync==='error')&&<button disabled={busy||sync==='syncing'||connection==='checking'} onClick={retry}>{busy?'در حال بررسی…':connection==='ready'&&pending?'ارسال دوباره':'بررسی دوبارهٔ اتصال'}</button>}
      </section>
      <h3>اول یک فایل بگیر</h3>
      <p>فایل اطلاعات درسی را در دانلودها پیدا کن و یک کپی جای امن نگه دار. ثبت‌های خواب و هدف‌های جداگانهٔ هر درس در این فایل نیستند.</p>
      <button className="download-copy" onClick={()=>{
        if(owner!==getActiveUserEmail())return onClose();
        try{if(exportAllDataJson()){setExported(true);setMessage('فایل konkooryar-backup را در دانلودها بررسی کن.');return}}catch{}
        setMessage('فایل آماده نشد. هیچ چیزی پاک نکن و دوباره تلاش کن.');
      }}><Download size={18}/>دریافت پشتیبان (JSON)</button>
      <h3>فضای مرورگر</h3>
      {state?.bytes!=null&&<p>حافظهٔ متنی سایت (localStorage): حدود {faNum((state.bytes/1024).toFixed(1))} کیلوبایت</p>}
      {estimate?.usage!=null&&estimate.quota!=null&&<p>برآورد مرورگر برای سایت: {mb(estimate.usage)} مگابایت مصرف و حدود {mb(Math.max(0,estimate.quota-estimate.usage))} مگابایت باقی‌مانده. حافظهٔ متنی سقف جداگانه دارد.</p>}
      {!!copies.length?<>
        <p>می‌توانی {faNum(copies.length)} پشتیبان شبانهٔ قدیمی این حساب را از مرورگر برداری. آخرین نسخه، رکوردهای مطالعه و صف ارسال باقی می‌مانند.</p>
        {exported&&<><label><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>فایل را در دانلودها دیدم و می‌خواهم نسخه‌های قدیمی حذف شوند.</label>
        <button disabled={!checked||busy} onClick={()=>{
          try{const count=removeOlderNightlyCopies(owner,copies);setState(accountState(owner));setChecked(false);setMessage(`${faNum(count)} نسخهٔ قدیمی حذف شد. تغییر ذخیره‌نشده را دوباره ثبت کن.`)}catch{setMessage('آزادسازی فضا کامل نشد.')}
        }}>حذف پشتیبان‌های شبانهٔ قدیمی</button></>}
      </>:state&&<p>نسخهٔ شبانهٔ اضافه‌ای برای حذف نیست. اگر چیزی در صف است، ارسالش می‌تواند فضا آزاد کند.</p>}
      <p>داده‌های سایت را پاک نکن. اگر هشدار ادامه داشت، از همین پنجره عکس بفرست.</p>
      {message&&<strong role="status">{message}</strong>}
    </div>
  </div>;
}
