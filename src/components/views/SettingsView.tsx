import React, { useState } from 'react';
import {
  Settings,
  Target,
  Sparkles,
  Download,
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Volume2,
  FileSpreadsheet,
  Calendar,
  ShieldCheck,
  Database,
  Sun,
  Moon,
  Monitor,
  Activity,
} from 'lucide-react';
import { AppSettings, Exam, MistakeCard, Session } from '../../types';
import {
  exportAllDataJson,
  exportExamsCsv,
  exportMistakesCsv,
  exportSessionsCsv,
  importAllDataJson,
  getAutoBackupInfo,
  restoreAutoBackupFromSlot,
  runNightlyAutoBackup,
  AutoBackupMeta,
} from '../../lib/storage';
import {
  createLocalSnapshot,
  listLocalSnapshots,
  validateBackupPayload,
  executeSafeRestore,
  restoreFromLocalSnapshot,
  BackupMetadata,
} from '../../lib/autoBackup';
import { testAiConnection } from '../../lib/ai';
import {
  getSupabaseConfig,
  saveSupabaseConfig,
  testSupabaseConnection,
} from '../../lib/supabase';
import { pushSettingsToCloud } from '../../lib/cloudSync';
import { ConfirmModal } from '../common/ConfirmModal';
import {
  runAiFullDiagnostics,
  FullDiagnosticReport,
  VERIFIED_MODELS_CATALOG,
} from '../../lib/aiDiagnostics';

interface SettingsViewProps {
  settings: AppSettings;
  sessions: Session[];
  exams: Exam[];
  mistakes: MistakeCard[];
  onUpdateSettings: (settings: AppSettings) => void;
  onDataImported: () => void;
  onWipeCategory: (category: 'sessions' | 'exams' | 'mistakes' | 'plans') => void;
  onOpenDatePicker: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  sessions,
  exams,
  mistakes,
  onUpdateSettings,
  onDataImported,
  onWipeCategory,
  onOpenDatePicker,
}) => {
  const [examTitle, setExamTitle] = useState(settings.examTitle);
  const [goalMinutes, setGoalMinutes] = useState(settings.dailyGoalMinutes);
  const [goalTests, setGoalTests] = useState(settings.dailyGoalTests);

  // AI settings
  const [aiProvider, setAiProvider] = useState<'gemini' | 'openrouter'>(settings.ai.provider || 'gemini');
  const [geminiKey, setGeminiKey] = useState(settings.ai.geminiKey);
  const [geminiModel, setGeminiModel] = useState(settings.ai.geminiModel);
  const [openrouterKey, setOpenrouterKey] = useState(settings.ai.openrouterKey || '');
  const [openrouterModel, setOpenrouterModel] = useState(
    settings.ai.openrouterModel || 'minimax/minimax-m3.1-flash:free'
  );
  const [autoRotation, setAutoRotation] = useState(settings.ai.autoRotation !== false);
  const [showOpenrouterKey, setShowOpenrouterKey] = useState(false);
  const [proactiveEnabled, setProactiveEnabled] = useState(settings.ai.proactiveEnabled !== false);
  const [poofyMode, setPoofyMode] = useState<'dynamic' | 'quiet' | 'hidden'>(settings.ai.poofyMode || 'dynamic');
  const [poofyPosition, setPoofyPosition] = useState<'left' | 'right'>(settings.ai.poofyPosition || 'left');

  // Supabase configuration state
  const initialSb = getSupabaseConfig();
  const [supabaseUrl, setSupabaseUrl] = useState(initialSb.url);
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(initialSb.anonKey);
  const [supabaseStatus, setSupabaseStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [isTestingSb, setIsTestingSb] = useState(false);

  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Full 7-step diagnostics state
  const [diagnosticReport, setDiagnosticReport] = useState<FullDiagnosticReport | null>(null);
  const [isRunningDiag, setIsRunningDiag] = useState(false);

  // Dialog state
  const [dialogConfig, setDialogConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    isDestructive?: boolean;
    isAlertOnly?: boolean;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const [backupInfo, setBackupInfo] = useState(() => getAutoBackupInfo());
  const [localSnapshots, setLocalSnapshots] = useState<BackupMetadata[]>([]);

  const refreshSnapshots = async () => {
    try {
      const snaps = await listLocalSnapshots();
      setLocalSnapshots(snaps);
    } catch {}
  };

  React.useEffect(() => {
    refreshSnapshots();
  }, []);

  const handleCreateLocalSnapshot = async () => {
    const res = await createLocalSnapshot('manual');
    if (res) {
      await refreshSnapshots();
      setDialogConfig({
        isOpen: true,
        title: 'اسنپ‌شات امن ثبت شد',
        message: `نسخه پشتیبان محلی با شناسه ${res.id} و چک‌سام ${res.checksum} با موفقیت در IndexedDB ذخیره شد. ✅`,
        isAlertOnly: true,
        onConfirm: () => setDialogConfig((prev) => ({ ...prev, isOpen: false })),
      });
    } else {
      setDialogConfig({
        isOpen: true,
        title: 'خطا',
        message: 'ثبت اسنپ‌شات محلی با شکست مواجه شد.',
        isAlertOnly: true,
        isDestructive: true,
        onConfirm: () => setDialogConfig((prev) => ({ ...prev, isOpen: false })),
      });
    }
  };

  const handleRestoreLocalSnapshot = (snapId: string) => {
    setDialogConfig({
      isOpen: true,
      title: 'تأیید بازیابی از اسنپ‌شات محلی',
      message: 'اطلاعات از این نسخه پشتیبان بازیابی خواهد شد و یک نسخه محافظتی پیش از اجرا گرفته می‌شود. آیا مایل به ادامه هستید؟',
      confirmLabel: 'بازیابی امن',
      cancelLabel: 'انصراف',
      isDestructive: false,
      onConfirm: async () => {
        setDialogConfig((prev) => ({ ...prev, isOpen: false }));
        const res = await restoreFromLocalSnapshot(snapId);
        if (res.ok) {
          await refreshSnapshots();
          setDialogConfig({
            isOpen: true,
            title: 'بازیابی موفق',
            message: res.message,
            isAlertOnly: true,
            onConfirm: () => {
              setDialogConfig((prev) => ({ ...prev, isOpen: false }));
              onDataImported();
            },
          });
        } else {
          setDialogConfig({
            isOpen: true,
            title: 'خطا در بازیابی',
            message: res.message,
            isAlertOnly: true,
            isDestructive: true,
            onConfirm: () => setDialogConfig((prev) => ({ ...prev, isOpen: false })),
          });
        }
      },
    });
  };

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    const updatedSettings: AppSettings = {
      ...settings,
      examTitle,
      dailyGoalMinutes: goalMinutes,
      dailyGoalTests: goalTests,
      ai: {
        ...settings.ai,
        provider: aiProvider,
        geminiKey: geminiKey.trim(),
        geminiModel,
        openrouterKey: openrouterKey.trim(),
        openrouterModel,
        autoRotation,
        proactiveEnabled,
        poofyMode,
        poofyPosition,
      },
    };
    onUpdateSettings(updatedSettings);
    pushSettingsToCloud(updatedSettings);
    saveSupabaseConfig({
      url: supabaseUrl.trim(),
      anonKey: supabaseAnonKey.trim(),
      syncEnabled: true,
    });
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleTestAi = async () => {
    setIsTesting(true);
    setTestResult(null);
    const res =
      aiProvider === 'openrouter'
        ? await testAiConnection('openrouter', openrouterKey, openrouterModel)
        : await testAiConnection('gemini', geminiKey, geminiModel);
    setTestResult(res);
    setIsTesting(false);
  };

  const handleRunFullDiagnostics = async () => {
    setIsRunningDiag(true);
    setDiagnosticReport(null);
    const activeKey = aiProvider === 'openrouter' ? openrouterKey : geminiKey;
    const activeModel = aiProvider === 'openrouter' ? openrouterModel : geminiModel;
    try {
      const report = await runAiFullDiagnostics({
        provider: aiProvider,
        apiKey: activeKey,
        model: activeModel,
      });
      setDiagnosticReport(report);
    } catch (err: any) {
      setDiagnosticReport({
        timestamp: new Date().toISOString(),
        provider: aiProvider,
        model: activeModel,
        allPassed: false,
        totalDurationMs: 0,
        results: [
          {
            id: 'connectivity',
            title: 'خطای اجرای عیب‌یابی',
            description: 'عدم امکان اجرای آزمون‌های تشخیصی',
            passed: false,
            durationMs: 0,
            message: err.message || 'خطای ناشناخته',
          },
        ],
      });
    } finally {
      setIsRunningDiag(false);
    }
  };

  const handleTestSupabase = async () => {
    setIsTestingSb(true);
    setSupabaseStatus(null);
    const res = await testSupabaseConnection(supabaseUrl, supabaseAnonKey);
    setSupabaseStatus(res);
    setIsTestingSb(false);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const text = reader.result as string;

      // 1. Validate payload structure and schema
      const validation = validateBackupPayload(text);
      if (!validation.valid) {
        setDialogConfig({
          isOpen: true,
          title: 'خطای اعتبارسنجی فایل پشتیبان',
          message: 'فایل انتخابی نامعتبر است یا ساختار استانداردی ندارد:\n' + validation.errors.join(' | '),
          isAlertOnly: true,
          isDestructive: true,
          onConfirm: () => setDialogConfig((prev) => ({ ...prev, isOpen: false })),
        });
        return;
      }

      // 2. Prompt user with record count confirmation
      setDialogConfig({
        isOpen: true,
        title: 'تأیید بازیابی اطلاعات',
        message: `فایل پشتیبان معتبر است (${validation.recordCount.sessions} مطالعه، ${validation.recordCount.exams} آزمون، ${validation.recordCount.mistakes} لایتنر، ${validation.recordCount.plans} برنامه).\nیک نسخه پشتیبان محافظتی پیش از بازیابی به طور خودکار ثبت خواهد شد.\nآیا مایل به بازیابی این اطلاعات هستید؟`,
        confirmLabel: 'بله، بازیابی کن',
        cancelLabel: 'انصراف',
        isDestructive: false,
        onConfirm: async () => {
          setDialogConfig((prev) => ({ ...prev, isOpen: false }));
          const restoreRes = await executeSafeRestore(text, { createSafetySnapshot: true, pushToCloud: true });
          if (restoreRes.ok) {
            await refreshSnapshots();
            setDialogConfig({
              isOpen: true,
              title: 'بازیابی موفق',
              message: `${restoreRes.message}\n(نسخه محافظتی: ${restoreRes.safetySnapshotId || 'ثبت شد'})`,
              isAlertOnly: true,
              onConfirm: () => {
                setDialogConfig((prev) => ({ ...prev, isOpen: false }));
                onDataImported();
              },
            });
          } else {
            setDialogConfig({
              isOpen: true,
              title: 'خطا در بازیابی',
              message: restoreRes.message,
              isAlertOnly: true,
              isDestructive: true,
              onConfirm: () => setDialogConfig((prev) => ({ ...prev, isOpen: false })),
            });
          }
        },
      });
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-200">
      <div>
        <h2 className="text-lg font-black text-[#141619] dark:text-[#F3F4F6]">
          تنظیمات و مدیریت داده‌ها
        </h2>
        <p className="text-xs text-[#767C86] dark:text-[#8E95A2] mt-0.5">
          شخصی‌سازی اهداف، کلیدهای هوش مصنوعی، خروجی‌های استاندارد اکسل و پشتیبان‌گیری
        </p>
      </div>

      <form onSubmit={handleSaveGeneral} className="space-y-5 text-xs">
        {/* Visual Theme Selection (Light / Dark / System) */}
        <div className="neu-card p-5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200/60 dark:border-slate-800">
            <Sun className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
              پوسته و تم بصری برنامه
            </h3>
          </div>
          <p className="text-xs text-[#767C86] dark:text-[#8E95A2]">
            حالت روشنایی و تاریکی رابط کاربری را به دلخواه تنظیم کنید یا همگام‌سازی خودکار با سیستم‌عامل را انتخاب نمایید:
          </p>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, theme: 'light' })}
              className={`p-3 rounded-2xl border flex flex-col items-center gap-1.5 text-center transition-all cursor-pointer ${
                settings.theme === 'light'
                  ? 'bg-[#EEF2FF] border-[#2563EB] text-[#1E3A8A] dark:bg-[#1E2942] dark:border-[#60A5FA] dark:text-[#F8FAFC] ring-2 ring-[#2563EB]/20 font-black'
                  : 'border-[var(--border-hairline)] bg-[#F8FAFC] dark:bg-[#0B1120] text-[#64748B] dark:text-[#94A3B8] font-bold'
              }`}
            >
              <Sun className="w-5 h-5 text-amber-500" />
              <span className="text-xs">روشن</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, theme: 'dark' })}
              className={`p-3 rounded-2xl border flex flex-col items-center gap-1.5 text-center transition-all cursor-pointer ${
                settings.theme === 'dark'
                  ? 'bg-[#EEF2FF] border-[#2563EB] text-[#1E3A8A] dark:bg-[#1E2942] dark:border-[#60A5FA] dark:text-[#F8FAFC] ring-2 ring-[#3B82F6]/30 font-black'
                  : 'border-[var(--border-hairline)] bg-[#F8FAFC] dark:bg-[#0B1120] text-[#64748B] dark:text-[#94A3B8] font-bold'
              }`}
            >
              <Moon className="w-5 h-5 text-[#3B82F6]" />
              <span className="text-xs">تاریک</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, theme: 'system' })}
              className={`p-3 rounded-2xl border flex flex-col items-center gap-1.5 text-center transition-all cursor-pointer ${
                settings.theme === 'system'
                  ? 'bg-[#EEF2FF] border-[#2563EB] text-[#1E3A8A] dark:bg-[#1E2942] dark:border-[#60A5FA] dark:text-[#F8FAFC] ring-2 ring-[#2563EB]/20 font-black'
                  : 'border-[var(--border-hairline)] bg-[#F8FAFC] dark:bg-[#0B1120] text-[#64748B] dark:text-[#94A3B8] font-bold'
              }`}
            >
              <Monitor className="w-5 h-5 text-indigo-500" />
              <span className="text-xs">خودکار</span>
            </button>
          </div>
        </div>

        {/* Goal & Exam Target */}
        <div className="neu-card p-5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200/60 dark:border-slate-800">
            <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
              اهداف و تاریخ آزمون سراسری
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                عنوان آزمون هدف
              </label>
              <input
                type="text"
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl neu-inset font-bold text-[#141619] dark:text-[#F3F4F6]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                تاریخ برگزاری کنکور
              </label>
              <button
                type="button"
                onClick={onOpenDatePicker}
                className="w-full px-3 py-2.5 rounded-xl neu-raised-sm text-[#141619] dark:text-[#F3F4F6] text-right flex items-center justify-between cursor-pointer"
              >
                <span>{settings.examDate} (تیر ۱۴۰۶)</span>
                <Calendar className="w-4 h-4 text-blue-500" />
              </button>
            </div>

            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                هدف مطالعه روزانه (دقیقه)
              </label>
              <input
                type="number"
                min="30"
                max="1200"
                value={goalMinutes}
                onChange={(e) => setGoalMinutes(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl neu-inset text-[#141619] dark:text-[#F3F4F6] font-mono text-center font-bold"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                هدف حل تست روزانه (تعداد)
              </label>
              <input
                type="number"
                min="10"
                max="500"
                value={goalTests}
                onChange={(e) => setGoalTests(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl neu-inset text-[#141619] dark:text-[#F3F4F6] font-mono text-center font-bold"
                dir="ltr"
              />
            </div>
          </div>
        </div>

        {/* AI Engine Configuration */}
        <div className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[var(--border-hairline)] p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
                پوفی - مشاور هوشمند کنکور
              </h3>
            </div>
          </div>

          <div className="space-y-4">
            {/* Provider Switcher */}
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1.5 text-xs">
                انتخاب سرویس‌دهنده هوش مصنوعی
              </label>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setAiProvider('gemini')}
                  className={`py-2.5 rounded-xl font-bold transition-all cursor-pointer border ${
                    aiProvider === 'gemini'
                      ? 'bg-blue-50 dark:bg-blue-950/70 border-blue-500 text-blue-700 dark:text-blue-300 shadow-xs'
                      : 'border-[var(--border-hairline)] text-slate-600 dark:text-slate-400 hover:bg-slate-100'
                  }`}
                >
                  سرویس اصلی (پرسرعت)
                </button>

                <button
                  type="button"
                  onClick={() => setAiProvider('openrouter')}
                  className={`py-2.5 rounded-xl font-bold transition-all cursor-pointer border ${
                    aiProvider === 'openrouter'
                      ? 'bg-purple-50 dark:bg-purple-950/70 border-purple-500 text-purple-700 dark:text-purple-300 shadow-xs'
                      : 'border-[var(--border-hairline)] text-slate-600 dark:text-slate-400 hover:bg-slate-100'
                  }`}
                >
                  سرویس پشتیبان
                </button>
              </div>
            </div>

            {/* Provider 1: Gemini */}
            {aiProvider === 'gemini' && (
              <div className="space-y-3.5 animate-in fade-in">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1 text-xs">
                    نسخه مدل
                  </label>
                  <select
                    value={geminiModel}
                    onChange={(e) => setGeminiModel(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] font-medium text-xs font-mono"
                  >
                    <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (مدل نسل ۴ هوشمند — پیشنهادی)</option>
                    <option value="gemini-3.8-flash">gemini-3.8-flash (جدیدترین و باهوش‌ترین)</option>
                    <option value="gemini-3.5-flash">gemini-3.5-flash (پرسرعت)</option>
                    <option value="gemini-2.5-flash">gemini-2.5-flash (استاندارد فوق سریع)</option>
                    <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                    <option value="gemini-1.5-flash">gemini-1.5-flash</option>
                  </select>

                  {/* Model Transparent Tier & Pricing Card */}
                  <div className="p-3 mt-2 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/60 dark:border-blue-900/40 text-[11px] space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-blue-900 dark:text-blue-200">
                        {geminiModel === 'gemini-4-hydrogen' ? 'مدل پیشنهادی: Gemini 4 Hydrogen' : `مدل انتخابی: ${geminiModel}`}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 font-bold text-[10px]">
                        طرح ارزیابی رایگان (Free Tier)
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      سهمیه رایگان Google AI Studio: تا ۱۵ درخواست در دقیقه (RPM) و ۱۵۰۰ درخواست در روز. سامانه هرگز پرداخت خودکار انجام نمی‌دهد.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block font-bold text-slate-700 dark:text-slate-300 text-xs">
                      کلید دسترسی
                    </label>
                    <a
                      href="https://aistudio.google.com/app/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      راهنمای دریافت کلید
                    </a>
                  </div>
                  <div className="relative">
                    <input
                      type={showGeminiKey ? 'text' : 'password'}
                      value={geminiKey}
                      onChange={(e) => setGeminiKey(e.target.value)}
                      placeholder="کلید دسترسی را وارد کنید"
                      className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] font-mono text-xs pl-10 focus:outline-none focus:border-blue-500"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGeminiKey(!showGeminiKey)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      title={showGeminiKey ? 'مخفی‌سازی' : 'نمایش کلید'}
                    >
                      {showGeminiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Provider 2: OpenRouter / DeepSeek */}
            {aiProvider === 'openrouter' && (
              <div className="space-y-3.5 animate-in fade-in">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1 text-xs">
                    نسخه مدل
                  </label>
                  <select
                    value={openrouterModel}
                    onChange={(e) => setOpenrouterModel(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] font-medium text-xs font-mono"
                    dir="ltr"
                  >
                    <option value="minimax/minimax-m3.1-flash:free">minimax-m3.1-flash (رایگان و قوی — پیشنهادی)</option>
                    <option value="openrouter/free">openrouter/free (انتخاب خودکار از بهترین‌های رایگان)</option>
                    <option value="google/gemma-4-31b-it:free">google/gemma-4-31b-it (رایگان)</option>
                    <option value="nvidia/nemotron-3.5-super-vl:free">nvidia/nemotron-3.5-super-vl (رایگان)</option>
                    <option value="thinkingmachines/inkling-small:free">thinkingmachines/inkling-small (رایگان)</option>
                    <option value="deepseek/deepseek-chat">deepseek/deepseek-chat (V3 - فوق‌العاده قوی)</option>
                    <option value="deepseek/deepseek-r1">deepseek/deepseek-r1 (استدلال عمیق تستی)</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block font-bold text-slate-700 dark:text-slate-300 text-xs">
                      کلید دسترسی OpenRouter API Key
                    </label>
                    <a
                      href="https://openrouter.ai/keys"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      دریافت کلید از OpenRouter
                    </a>
                  </div>
                  <div className="relative">
                    <input
                      type={showOpenrouterKey ? 'text' : 'password'}
                      value={openrouterKey}
                      onChange={(e) => setOpenrouterKey(e.target.value)}
                      placeholder="sk-or-v1-..."
                      className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] font-mono text-xs pl-10 focus:outline-none focus:border-purple-500"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOpenrouterKey(!showOpenrouterKey)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showOpenrouterKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    با وارد کردن کلید OpenRouter، کلیه پاسخ‌ها توسط مدل‌های پیشرفته <b>DeepSeek</b> یا Gemini بدون نیاز به سرور واسط مستقیماً اجرا می‌شوند.
                  </p>
                </div>
              </div>
            )}

            {/* Automatic provider rotation (Gemini ↔ OpenRouter) */}
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328]/50">
              <div>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  چرخش خودکار بین Gemini و OpenRouter
                </p>
                <p className="text-[10px] text-slate-500 mt-0.5 leading-relaxed">
                  هر سرویسی که آخرین بار جواب داده اولویت می‌گیرد؛ اگر لحظه‌ای خطا داد، سرویس دیگر بلافاصله جواب می‌دهد (هر دو کلید لازم است).
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoRotation}
                onClick={() => setAutoRotation(!autoRotation)}
                className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
                  autoRotation ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
                    autoRotation ? 'left-[22px]' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Proactive Counselor & Poofy Settings */}
            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[#141619] dark:text-[#F3F4F6]">
                <input
                  type="checkbox"
                  checked={proactiveEnabled}
                  onChange={(e) => setProactiveEnabled(e.target.checked)}
                  className="rounded-md text-blue-600 focus:ring-blue-500"
                />
                <span>فعال‌سازی تحلیل هوشمند پیش‌فعال (تعادل دروس، مرور لایتنر و تارگت روزانه)</span>
              </label>

              {proactiveEnabled && (
                <div className="p-3.5 rounded-2xl bg-blue-50/50 dark:bg-[#0c1e38]/60 border border-blue-100 dark:border-blue-900/60 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-black text-[#141619] dark:text-[#F3F4F6] flex items-center gap-1.5">
                        <span>همراه شناور پوفی (Poofy Companion)</span>
                      </h4>
                      <p className="text-[11px] text-[#767C86] dark:text-[#8E95A2] mt-0.5">
                        حالت نمایش و نحوه تعامل پوفی در گوشه صفحه را شخصی‌سازی کنید
                      </p>
                    </div>
                  </div>

                  {/* Mode Options */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setPoofyMode('dynamic')}
                      className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                        poofyMode === 'dynamic'
                          ? 'border-blue-500 bg-white dark:bg-[#0b172a] shadow-xs text-blue-700 dark:text-blue-300 font-bold'
                          : 'border-[var(--border-hairline)] text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <span className="font-black text-xs block">🌟 پویا و فعال</span>
                      <span className="text-[10px] opacity-80 block mt-0.5">
                        عکس‌العمل به ثبت پارت و اهداف؛ بدون پاپ‌آپ مزاحم
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPoofyMode('quiet')}
                      className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                        poofyMode === 'quiet'
                          ? 'border-blue-500 bg-white dark:bg-[#0b172a] shadow-xs text-blue-700 dark:text-blue-300 font-bold'
                          : 'border-[var(--border-hairline)] text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <span className="font-black text-xs block">🧘 آرام و متمرکز</span>
                      <span className="text-[10px] opacity-80 block mt-0.5">
                        حضور آرامش‌بخش و بی‌صدا؛ باز شدن فقط با کلیک خودت
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPoofyMode('hidden')}
                      className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                        poofyMode === 'hidden'
                          ? 'border-blue-500 bg-white dark:bg-[#0b172a] shadow-xs text-blue-700 dark:text-blue-300 font-bold'
                          : 'border-[var(--border-hairline)] text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <span className="font-black text-xs block">💤 مخفی</span>
                      <span className="text-[10px] opacity-80 block mt-0.5">
                        عدم نمایش پوفی شناور در محیط برنامه
                      </span>
                    </button>
                  </div>

                  {/* Position Option */}
                  {poofyMode !== 'hidden' && (
                    <div className="flex items-center justify-between pt-1 border-t border-blue-100/60 dark:border-blue-900/40 text-xs">
                      <span className="text-slate-600 dark:text-slate-300 font-bold text-[11px]">
                        موقعیت قرارگیری در صفحه:
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPoofyPosition('left')}
                          className={`px-3 py-1 rounded-xl border cursor-pointer font-bold text-xs transition-colors ${
                            poofyPosition === 'left'
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white dark:bg-[#0b172a] border-[var(--border-hairline)] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          سمت چپ (پیش‌فرض)
                        </button>
                        <button
                          type="button"
                          onClick={() => setPoofyPosition('right')}
                          className={`px-3 py-1 rounded-xl border cursor-pointer font-bold text-xs transition-colors ${
                            poofyPosition === 'right'
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white dark:bg-[#0b172a] border-[var(--border-hairline)] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          سمت راست
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={handleTestAi}
                disabled={isTesting || isRunningDiag}
                className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900 text-blue-700 dark:text-blue-300 font-bold border border-blue-200 dark:border-blue-800 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 text-xs"
              >
                {isTesting ? 'در حال تست پینگ…' : `تست پینگ ${aiProvider === 'openrouter' ? 'OpenRouter' : 'Gemini'}`}
              </button>

              <button
                type="button"
                onClick={handleRunFullDiagnostics}
                disabled={isRunningDiag || isTesting}
                className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900 text-emerald-800 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 text-xs"
              >
                <Activity className={`w-3.5 h-3.5 ${isRunningDiag ? 'animate-spin' : ''}`} />
                <span>{isRunningDiag ? 'در حال اجرای آزمون‌های هفت‌گانه…' : 'اجرای عیب‌یابی جامع ۷ مرحله‌ای'}</span>
              </button>

              {testResult && (
                <span
                  className={`text-xs font-bold flex items-center gap-1 ${
                    testResult.ok ? 'text-blue-600 dark:text-blue-400' : 'text-rose-600'
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <AlertCircle className="w-4 h-4" />
                  )}
                  <span>{testResult.message}</span>
                </span>
              )}
            </div>

            {/* Diagnostic Report Panel */}
            {diagnosticReport && (
              <div className="mt-3 p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-slate-50/70 dark:bg-[#071120] space-y-2.5 text-xs animate-in fade-in">
                <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-2">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${diagnosticReport.allPassed ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                    <span className="font-extrabold text-slate-800 dark:text-slate-100">
                      کارنامه عیب‌یابی هوش مصنوعی ({diagnosticReport.model})
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">
                    زمان کل: {diagnosticReport.totalDurationMs}ms
                  </span>
                </div>

                <div className="space-y-1.5">
                  {diagnosticReport.results.map((r, idx) => (
                    <div
                      key={r.id}
                      className={`p-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                        r.passed
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/50 dark:border-emerald-900/30'
                          : 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200/50 dark:border-rose-900/30'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-bold">
                          {r.passed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                          )}
                          <span className="text-slate-800 dark:text-slate-100">{r.title}</span>
                          <span className="text-[10px] text-slate-400 font-mono">({r.durationMs}ms)</span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                          {r.message}
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold self-start sm:self-center shrink-0 ${
                        r.passed ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200' : 'bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-200'
                      }`}>
                        {r.passed ? 'موفق' : 'ناموفق'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Supabase Cloud Database Configuration */}
        <div className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[var(--border-hairline)] p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
                پایگاه‌داده و همگام‌سازی ابری Supabase
              </h3>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
              PostgreSQL Realtime
            </span>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                آدرس پروژه Supabase (URL)
              </label>
              <input
                type="text"
                value={supabaseUrl}
                onChange={(e) => setSupabaseUrl(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] font-mono text-xs"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                کلید عمومی دسترسی (Publishable / Anon Key)
              </label>
              <input
                type="text"
                value={supabaseAnonKey}
                onChange={(e) => setSupabaseAnonKey(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] font-mono text-xs"
                dir="ltr"
              />
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleTestSupabase}
                disabled={isTestingSb}
                className="px-4 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900 text-blue-700 dark:text-blue-300 font-bold border border-blue-200 dark:border-blue-800 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isTestingSb ? 'در حال بررسی اتصال…' : 'تست اتصال Supabase'}
              </button>

              {supabaseStatus && (
                <span
                  className={`text-xs font-bold flex items-center gap-1 ${
                    supabaseStatus.ok ? 'text-blue-600 dark:text-blue-400' : 'text-rose-600'
                  }`}
                >
                  {supabaseStatus.ok ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <AlertCircle className="w-4 h-4" />
                  )}
                  <span>{supabaseStatus.message}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition-colors cursor-pointer"
          >
            ذخیره تغییرات
          </button>
          {saveSuccess && (
            <span className="text-blue-600 dark:text-blue-400 font-bold flex items-center gap-1 text-xs">
              <CheckCircle2 className="w-4 h-4" />
              <span>تنظیمات ذخیره شد!</span>
            </span>
          )}
        </div>
      </form>

      {/* Export to Excel (CSV) */}
      <div className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[var(--border-hairline)] p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-hairline)]">
          <FileSpreadsheet className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
            خروجی استاندارد اکسل (CSV)
          </h3>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed">
          فایل‌های خروجی با استاندارد UTF-8 BOM ذخیره می‌شوند تا در نرم‌افزار Microsoft Excel بدون به‌هم‌ریختگی حروف فارسی به سادگی باز شوند.
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => exportSessionsCsv(sessions)}
            className="px-4 py-2 rounded-xl bg-[#F0EFEA] dark:bg-[#202328] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>خروجی جلسات مطالعه</span>
          </button>

          <button
            onClick={() => exportExamsCsv(exams)}
            className="px-4 py-2 rounded-xl bg-[#F0EFEA] dark:bg-[#202328] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>خروجی آزمون‌ها و درصدها</span>
          </button>

          <button
            onClick={() => exportMistakesCsv(mistakes)}
            className="px-4 py-2 rounded-xl bg-[#F0EFEA] dark:bg-[#202328] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>خروجی دفترچه اشتباهات</span>
          </button>
        </div>
      </div>

      {/* Full Backup & Restore */}
      <div className="rounded-2xl bg-white dark:bg-[#191B1F] border border-[var(--border-hairline)] p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-hairline)]">
          <Download className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
            پشتیبان‌گیری کامل و انتقال به دستگاه دیگر
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={exportAllDataJson}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/20 transition-all flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>دریافت فایل پشتیبان کامل (JSON)</span>
          </button>

          <label className="cursor-pointer px-4 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors flex items-center gap-2">
            <Upload className="w-4 h-4" />
            <span>بازیابی اطلاعات از فایل</span>
            <input
              type="file"
              accept=".json"
              onChange={handleFileImport}
              className="hidden"
            />
          </label>
        </div>

        {/* Automatic nightly backups */}
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                پشتیبان‌گیری خودکار هر شب
              </p>
              <p className="text-[11px] text-[#767C86] dark:text-[#8E95A2] mt-0.5 leading-relaxed">
                هر روز یک نسخه از اطلاعات شما خودکار ذخیره می‌شود (۷ نسخه آخر روی همین دستگاه + یک نسخه روی سرور).
              </p>
            </div>
            <button
              onClick={() => {
                runNightlyAutoBackup();
                setBackupInfo(getAutoBackupInfo());
                setDialogConfig({ isOpen: true, title: 'پشتیبان‌گیری', message: 'نسخه شبانه همین لحظه گرفته شد. ✅', isAlertOnly: true, onConfirm: () => {} });
              }}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
            >
              همین حالا پشتیبان بگیر
            </button>
          </div>

          {backupInfo.meta && (
            <p className="text-[11px] text-[#767C86] dark:text-[#8E95A2]">
              آخرین نسخه: <span className="font-bold text-emerald-700 dark:text-emerald-300">{new Date(backupInfo.meta.takenAt).toLocaleString('fa-IR')}</span>
              {' · '}
              {(backupInfo.meta.sizeBytes / 1024).toFixed(0)} کیلوبایت
              {backupInfo.meta.strippedImages ? ' · بدون عکس (صرفه‌جویی ظرفیت)' : ' · کامل'}
            </p>
          )}

          {backupInfo.slots.length > 0 && (
            <div className="space-y-1.5 max-h-40 overflow-y-auto pl-1">
              {backupInfo.slots.map((s) => (
                <div key={s.slot} className="flex items-center justify-between gap-2 bg-white dark:bg-[#191B1F] rounded-lg px-2.5 py-1.5 border border-[var(--border-hairline)]">
                  <span className="text-[11px] text-[#767C86] dark:text-[#8E95A2] truncate">
                    {s.exportedAt ? new Date(s.exportedAt).toLocaleString('fa-IR') : s.slot}
                    {' · '}
                    {(s.sizeBytes / 1024).toFixed(0)} KB
                  </span>
                  <button
                    onClick={() => {
                      if (window.confirm('نسخه فعلی اطلاعات دستگاه با این پشتیبان جایگزین می‌شود. مطمئن هستید؟')) {
                        const ok = restoreAutoBackupFromSlot(s.slot);
                        setDialogConfig({
                          isOpen: true,
                          title: ok ? 'بازیابی شد' : 'خطا',
                          message: ok ? 'اطلاعات با موفقیت از نسخه خودکار بازیابی شد.' : 'بازیابی ناموفق بود.',
                          isAlertOnly: true,
                          onConfirm: () => {},
                        });
                      }
                    }}
                    className="px-2.5 py-1 shrink-0 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/40 text-[11px] font-bold transition-colors"
                  >
                    بازیابی
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Multi-Layer IndexedDB Snapshots */}
        <div className="rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/50 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <div className="flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <p className="text-xs font-bold text-blue-800 dark:text-blue-300">
                  اسنپ‌شات‌های محلی در حافظه پایدار IndexedDB
                </p>
              </div>
              <p className="text-[11px] text-[#767C86] dark:text-[#8E95A2] mt-0.5 leading-relaxed">
                نسخه‌های محافظتی و اسنپ‌شات‌های محلی مصون از محدودیت ۵ مگابایتی LocalStorage با اعتبارسنجی هش و چک‌سام.
              </p>
            </div>
            <button
              onClick={handleCreateLocalSnapshot}
              className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>ایجاد اسنپ‌شات محلی جدید</span>
            </button>
          </div>

          {localSnapshots.length > 0 ? (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pl-1">
              {localSnapshots.map((snap) => {
                const typeLabel =
                  snap.type === 'nightly'
                    ? 'شبانه خودکار'
                    : snap.type === 'pre_restore_safety'
                    ? 'محافظتی پیش از بازیابی'
                    : 'دستی';

                return (
                  <div
                    key={snap.id}
                    className="flex items-center justify-between gap-2 bg-white dark:bg-[#191B1F] rounded-lg px-2.5 py-2 border border-[var(--border-hairline)] text-[11px]"
                  >
                    <div className="truncate space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#141619] dark:text-[#F3F4F6]">
                          {new Date(snap.createdAt).toLocaleString('fa-IR')}
                        </span>
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${
                            snap.type === 'pre_restore_safety'
                              ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                              : snap.type === 'nightly'
                              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                              : 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300'
                          }`}
                        >
                          {typeLabel}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        {snap.recordCount.sessions} جلسه · {snap.recordCount.mistakes} لایتنر · {snap.recordCount.exams} آزمون · {(snap.sizeBytes / 1024).toFixed(0)} KB · هش: {snap.checksum}
                      </p>
                    </div>

                    <button
                      onClick={() => handleRestoreLocalSnapshot(snap.id)}
                      className="px-2.5 py-1 shrink-0 rounded-lg border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/40 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      بازیابی امن
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-slate-400">هنوز هیچ اسنپ‌شاتی در IndexedDB ذخیره نشده است.</p>
          )}

          {/* Browser limitation documentation */}
          <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 text-[10.5px] text-amber-800 dark:text-amber-300 leading-relaxed">
            <span className="font-bold block mb-0.5">⚠️ محدودیت امنیتی مرورگرها در پس‌زمینه:</span>
            پشتیبان‌گیری خودکار مرورگر صرفاً هنگام باز بودن برنامه یا بازگشت به آن اجرا می‌شود و در صورت بسته بودن کامل مرورگر، اجرای پس‌زمینه از سوی سیستم‌عامل متوقف است. برای امنیت مضاعف، پیش از آزمون‌های مهم یا پاکسازی دستگاه، اسنپ‌شات محلی ثبت کنید یا فایل JSON پشتیبان را ذخیره فرمایید.
          </div>
        </div>
      </div>

      {/* Selective Data Wiping */}
      <div className="rounded-2xl bg-white dark:bg-[#191B1F] border border-rose-200/80 dark:border-rose-900/40 p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-rose-100 dark:border-rose-950">
          <Trash2 className="w-4 h-4 text-rose-600" />
          <h3 className="text-sm font-extrabold text-rose-600">
            مدیریت و پاکسازی گزینشی داده‌ها
          </h3>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed">
          در صورت نیاز به شروع مجدد یک بخش خاص، می‌توانید بدون پاک شدن سایر اطلاعات آن را صفر کنید.
        </p>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => {
              setDialogConfig({
                isOpen: true,
                title: 'پاکسازی جلسات مطالعه',
                message: 'آیا از پاک کردن تمامی جلسات مطالعه ثبت‌شده اطمینان دارید؟ این عمل غیرقابل بازگشت است.',
                isDestructive: true,
                onConfirm: () => {
                  setDialogConfig((prev) => ({ ...prev, isOpen: false }));
                  onWipeCategory('sessions');
                },
              });
            }}
            className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold cursor-pointer"
          >
            پاکسازی جلسات مطالعه
          </button>

          <button
            type="button"
            onClick={() => {
              setDialogConfig({
                isOpen: true,
                title: 'پاکسازی کارنامه‌ها',
                message: 'آیا از پاک کردن تمامی آزمون‌ها و کارنامه‌ها اطمینان دارید؟',
                isDestructive: true,
                onConfirm: () => {
                  setDialogConfig((prev) => ({ ...prev, isOpen: false }));
                  onWipeCategory('exams');
                },
              });
            }}
            className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold cursor-pointer"
          >
            پاکسازی کارنامه‌ها
          </button>

          <button
            type="button"
            onClick={() => {
              setDialogConfig({
                isOpen: true,
                title: 'پاکسازی دفترچه اشتباهات',
                message: 'آیا از پاک کردن تمامی کارت‌های دفترچه اشتباهات اطمینان دارید؟',
                isDestructive: true,
                onConfirm: () => {
                  setDialogConfig((prev) => ({ ...prev, isOpen: false }));
                  onWipeCategory('mistakes');
                },
              });
            }}
            className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold cursor-pointer"
          >
            پاکسازی دفترچه اشتباهات
          </button>

          <button
            type="button"
            onClick={() => {
              setDialogConfig({
                isOpen: true,
                title: 'پاکسازی برنامه‌های روزانه',
                message: 'آیا از پاک کردن تمامی برنامه‌های روزانه ثبت‌شده اطمینان دارید؟',
                isDestructive: true,
                onConfirm: () => {
                  setDialogConfig((prev) => ({ ...prev, isOpen: false }));
                  onWipeCategory('plans');
                },
              });
            }}
            className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold cursor-pointer"
          >
            پاکسازی برنامه‌های روزانه
          </button>
        </div>
      </div>

      <ConfirmModal
        isOpen={dialogConfig.isOpen}
        title={dialogConfig.title}
        message={dialogConfig.message}
        confirmLabel={dialogConfig.confirmLabel}
        cancelLabel={dialogConfig.cancelLabel}
        isDestructive={dialogConfig.isDestructive}
        isAlertOnly={dialogConfig.isAlertOnly}
        onConfirm={dialogConfig.onConfirm}
        onCancel={() => setDialogConfig((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
