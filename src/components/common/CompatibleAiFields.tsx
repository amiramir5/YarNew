import React, {useState} from 'react';
import { ChevronDown } from 'lucide-react';
import {fetchCompatibleModels} from '../../lib/compatibleAi';

export function CompatibleAiFields({base, apiKey, model, onBase, onKey, onModel}: {base:string;apiKey:string;model:string;onBase?:(v:string)=>void;onKey:(v:string)=>void;onModel:(v:string)=>void}) {
  const [models,setModels] = useState<string[]>([]);
  const [message,setMessage] = useState('');
  const [loading,setLoading] = useState(false);
  return <div className="space-y-3 rounded-2xl bg-[var(--bg-subtle)] p-4 text-xs">
    {onBase && <label className="block font-bold">آدرس پایهٔ OpenAI-compatible (مثلاً https://host/v1)<input type="url" dir="ltr" value={base} placeholder="http://127.0.0.1:18900/v1" onChange={e => {onBase(e.target.value);setModels([]);}} className="mt-2 w-full rounded-xl p-3 bg-[var(--bg-surface)] border border-[var(--border-hairline)]" /></label>}
    <label className="block font-bold">کلید API<input type="password" autoComplete="off" dir="ltr" value={apiKey} onChange={e => {onKey(e.target.value);setModels([]);}} className="mt-2 w-full rounded-xl p-3 bg-[var(--bg-surface)] border border-[var(--border-hairline)]" /></label>
    <details className="yar-details space-y-3"><summary className="py-2 font-bold min-h-10"><span className="yar-summary-main"><span>انتخاب دستی و تنظیمات پیشرفته · {model || 'بدون مدل'}</span></span><span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span></summary>
    <button type="button" disabled={loading || !apiKey.trim() || !base.trim()} onClick={async () => {setLoading(true);setMessage('');try {const found=await fetchCompatibleModels(base,apiKey);setModels(found);setMessage(found.length ? `${found.length} مدل دریافت شد؛ مدل را خودت انتخاب کن.` : 'مدلی برگردانده نشد؛ شناسه را دستی وارد کن.');}catch {setMessage('دریافت مدل‌ها ممکن نشد؛ آدرس، کلید و CORS سرویس را بررسی کن. می‌توانی شناسهٔ مدل را دستی وارد کنی.');}finally{setLoading(false);}}} className="yar-surface rounded-xl px-3 py-3 font-bold cursor-pointer disabled:opacity-50">{loading ? 'در حال دریافت…' : 'دریافت فهرست مدل‌ها'}</button>
    {models.length > 0 && <label className="block font-bold">انتخاب از مدل‌های دریافت‌شده
      <select aria-label="مدل‌های دریافت‌شده" value={models.includes(model) ? model : ''} onChange={e => {if (e.target.value) onModel(e.target.value);}} dir="ltr" className="mt-2 w-full min-w-0 min-h-12 rounded-xl p-3 bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-hairline)]">
        <option value="" disabled>مدل را انتخاب کن ({models.length})</option>
        {models.map(id => <option key={id} value={id}>{id}</option>)}
      </select>
    </label>}
    <label className="block font-bold">شناسهٔ مدل (قابل ورود دستی)<input value={model} onChange={e => onModel(e.target.value)} dir="ltr" autoComplete="off" placeholder="مدل را از فهرست انتخاب کن یا شناسه را بنویس" className="mt-2 w-full rounded-xl p-3 bg-[var(--bg-surface)] border border-[var(--border-hairline)]" /></label>
    {message && <p role="status" className="leading-6">{message}</p>}
    </details>
    <p className="text-[var(--ink-muted)] leading-6">برای خواندن عکس، مدل باید ورودی تصویر را پشتیبانی کند. قیمت و سهمیه را سرویس تعیین می‌کند. کلید فقط محلی ذخیره می‌شود و در بکاپ یا همگام‌سازی ارسال نمی‌شود.</p>
  </div>;
}
