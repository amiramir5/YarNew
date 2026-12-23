import React, { Component, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { RefreshCw } from 'lucide-react';
import '@fontsource/vazirmatn/300.css';
import '@fontsource/vazirmatn/400.css';
import '@fontsource/vazirmatn/500.css';
import '@fontsource/vazirmatn/600.css';
import '@fontsource/vazirmatn/700.css';
import '@fontsource/vazirmatn/800.css';
import '@fontsource/vazirmatn/900.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/jetbrains-mono/800.css';
import './index.css';
import './styles/redesign-v3.css';
import './styles/motion-v3.css';
import './styles/views-v3.css';
import App from './App.tsx';
import { prepareCardImages } from './lib/storage';
import { initAuthListener } from './lib/auth';

interface Props {
  children: ReactNode;
}
interface State {
  hasError: boolean;
  error?: Error;
}

class RootErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error('Unhandled app error caught:', error, errorInfo);
  }

  handleReset = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#f8fafc] text-slate-900 flex items-center justify-center p-6 text-right font-sans"
        >
          <div className="max-w-md w-full bg-white border border-blue-200 rounded-3xl p-6 sm:p-8 shadow-xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-black text-xl shadow-md">
              KY
            </div>
            <h1 className="text-xl font-black text-slate-900">
              کنکوریار ۲.۰ — بازیابی خودکار
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              اطلاعات و رکوردهای شما در حافظه دستگاه محفوظ است. برای راه‌اندازی تمیز و شروع مجدد روی دکمه زیر کلیک کنید.
            </p>
            <div className="pt-2 flex flex-col gap-2">
              <button
                onClick={this.handleReset}
                className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-colors cursor-pointer"
              >
                شروع مجدد برنامه
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Initialize Supabase Auth listener
initAuthListener();

// Offline shell: register the service worker once in production builds so the app
// keeps working with no internet — writes stay in the outbox until back online.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  let accepting=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(accepting) location.reload()});
  window.addEventListener('vite:preloadError',()=>{
    if(window.confirm('بارگیری صفحه ممکن نشد. برنامه دوباره باز شود؟')) location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL || './'}sw.js`)
      .then((reg) => {
        void navigator.serviceWorker.ready.then(ready=>ready.active?.postMessage('cache-artwork'));
        const announce = () => {
          if(!navigator.serviceWorker.controller || !reg.active || !reg.waiting || document.querySelector('#yar-update')) return;
          const notice = document.createElement('aside');
          notice.id = 'yar-update';
          notice.dir = 'rtl';
          notice.setAttribute('aria-labelledby', 'update-title');
          document.body.prepend(notice);
          const syncHeader = () => {
            const offset = Math.max(0, notice.getBoundingClientRect().bottom);
            document.body.style.setProperty('--update-offset', `${offset}px`);
          };
          const size = new ResizeObserver(syncHeader);
          size.observe(notice);
          window.addEventListener('scroll', syncHeader, {passive:true});
          const root = createRoot(notice);
          const dismiss = () => {
            size.disconnect();
            window.removeEventListener('scroll', syncHeader);
            document.body.style.removeProperty('--update-offset');
            root.unmount();
            notice.remove();
          };
          const apply = () => {
            if (!reg.waiting) return dismiss();
            if (accepting) return;
            accepting = true;
            renderNotice();
            reg.waiting.postMessage('activate-update');
          };
          const renderNotice = () => root.render(
            <div className="update-panel yar-surface" aria-busy={accepting} onKeyDown={e => { if (e.key === 'Escape' && !accepting) dismiss(); }}>
              <RefreshCw aria-hidden="true" className="size-9 p-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)]" />
              <div role="status">
                <strong id="update-title" className="block text-sm">نسخهٔ تازه آماده است</strong>
                <p className="text-xs text-[var(--ink-secondary)]">با نصب، برنامه دوباره باز می‌شود.</p>
              </div>
              <div className="update-actions">
                <button type="button" disabled={accepting} onClick={apply}>{accepting ? 'در حال نصب…' : 'به‌روزرسانی'}</button>
                <button type="button" disabled={accepting} onClick={dismiss}>بعداً</button>
              </div>
            </div>
          );
          renderNotice();
        };
        const track=()=>reg.installing?.addEventListener('statechange',announce);
        track(); announce(); reg.addEventListener('updatefound',track);
        const notify=(detail:string)=>window.dispatchEvent(new CustomEvent('yar-update-message',{detail}));
        window.addEventListener('yar-check-update',()=>reg.update().then(()=>{
          if(reg.waiting) announce();
          else notify(reg.installing?'نسخهٔ تازه در حال دریافت است.':'نسخهٔ تازه‌ای پیدا نشد.');
        }).catch(()=>notify('بررسی نسخه ممکن نشد.')));
      })
      .catch((err) => {
        console.warn('Service worker registration skipped:', err);
      });
  });
}

void prepareCardImages().catch(() => console.warn('خواندن تصاویر ممکن نشد')).finally(() => createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>
));

