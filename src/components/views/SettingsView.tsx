import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import {PrintableStudyReport} from '../common/PrintableStudyReport';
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
  Coffee,
  Plus,
  X,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { AppSettings, Exam, MistakeCard, Session } from '../../types';
import { ACCENT_THEME_LIST } from '../../tokens/accentThemes';
import { AvatarPickerGrid } from '../common/Avatar';
import {
  exportAllDataJson,
  exportExamsCsv,
  exportMistakesCsv,
  exportSessionsCsv,
  importAllDataJson,
  getAutoBackupInfo,
  restoreAutoBackupFromSlot,
  buildBackupPayload,
  AutoBackupMeta,
  DEFAULT_REST_REASONS,
  sanitizeRestReasons,
} from '../../lib/storage';
import {
  createLocalSnapshot,
  listLocalSnapshots,
  listGuestSnapshots,
  isBackupEmpty,
  adoptGuestBackup,
  validateBackupPayload,
  executeSafeRestore,
  restoreFromLocalSnapshot,
  listCloudBackups,
  restoreFromCloudBackup,
  BackupMetadata,
  CloudBackupVersionMeta,
} from '../../lib/autoBackup';
import { callCompatibleAi } from '../../lib/compatibleAi';
import { CompatibleAiFields } from '../common/CompatibleAiFields';
import { ModelLab } from '../common/ModelLab';
import { modelCandidates, probeModel } from '../../lib/modelRouting';
import {
  getSupabaseConfig,
  saveSupabaseConfig,
  testSupabaseConnection,
  getSupabaseClient,
} from '../../lib/supabase';
import { ConfirmModal } from '../common/ConfirmModal';
import { APP_VERSION, getBuildTime } from '../../lib/appMeta';
import { useModalA11y } from '../../hooks/useModalA11y';
import { pushAutoBackupToCloud } from '../../lib/cloudSync';
import {
  runAiFullDiagnostics,
  FullDiagnosticReport,
} from '../../lib/aiDiagnostics';

interface SettingsViewProps {
  storageHelpOpen:boolean;
  onStorage:()=>void;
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
  storageHelpOpen,
  onStorage,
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
  const restReasons = sanitizeRestReasons(settings.restReasons);
  const [newRestReason, setNewRestReason] = useState('');
  const [customHexDraft, setCustomHexDraft] = useState(settings.customAccent || '#2563eb');
  useEffect(() => {
    setCustomHexDraft(settings.customAccent || '#2563eb');
  }, [settings.customAccent]);
  const applyCustomAccent = (raw: string) => {
    const trimmed = raw.trim();
    const hex = (trimmed.startsWith('#') ? trimmed : `#${trimmed}`).toLowerCase();
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
    setCustomHexDraft(hex);
    onUpdateSettings({ ...settings, customAccent: hex });
  };
  const customHexTrimmed = customHexDraft.trim();
  const customHexNormalized = (customHexTrimmed.startsWith('#') ? customHexTrimmed : `#${customHexTrimmed}`).toLowerCase();
  const customHexIsValid = /^#[0-9a-f]{6}$/i.test(customHexNormalized);
  const activePreset = ACCENT_THEME_LIST.find((p) => p.id === (settings.accentTheme ?? 'royal-blue')) ?? ACCENT_THEME_LIST[0];
  const previewAccent = settings.customAccent || (customHexIsValid ? customHexNormalized : activePreset.swatchHex);
  const previewAccentEnd = settings.customAccent ? previewAccent : activePreset.swatchSecondaryHex;
  const previewInk = (() => {
    const raw = previewAccent.replace('#', '');
    if (raw.length !== 6) return '#ffffff';
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(raw.slice(i, i + 2), 16));
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return lum > 0.72 ? '#111827' : '#ffffff';
  })();
  const customQuickColors = ['#2563eb', '#0ea5e9', '#06b6d4', '#14b8a6', '#22c55e', '#84cc16', '#eab308', '#f97316', '#ef4444', '#ec4899', '#a855f7', '#6366f1'];

  const updateRestReasons = (next: string[]) => {
    onUpdateSettings({ ...settings, restReasons: sanitizeRestReasons(next) });
  };
  const addRestReason = () => {
    const label = newRestReason.replace(/\s+/g, ' ').trim();
    if (!label) return;
    const next = sanitizeRestReasons([...restReasons, label]);
    if (next.length === restReasons.length && restReasons.some((r) => r.toLocaleLowerCase() === label.toLocaleLowerCase())) {
      setNewRestReason('');
      return;
    }
    updateRestReasons(next);
    setNewRestReason('');
  };
  const removeRestReason = (reason: string) => {
    if (restReasons.length <= 1) return;
    updateRestReasons(restReasons.filter((item) => item !== reason));
  };

  // AI settings
  const [aiProvider, setAiProvider] = useState<NonNullable<AppSettings['ai']['provider']>>(settings.ai.provider || 'gemini');
  const [groqKey, setGroqKey] = useState(settings.ai.groqKey || '');
  const [groqModel, setGroqModel] = useState(settings.ai.groqModel || '');
  const [customKey, setCustomKey] = useState(settings.ai.customKey || '');
  const [customBaseUrl, setCustomBaseUrl] = useState(settings.ai.customBaseUrl || '');
  const [customModel, setCustomModel] = useState(settings.ai.customModel || '');
  const [geminiKey, setGeminiKey] = useState(settings.ai.geminiKey);
  const [geminiModel, setGeminiModel] = useState(settings.ai.geminiModel);
  const [openrouterKey, setOpenrouterKey] = useState(settings.ai.openrouterKey || '');
  const [openrouterModel, setOpenrouterModel] = useState(
    settings.ai.openrouterModel || 'minimax/minimax-m3.1-flash:free'
  );
  const [globalAuto, setGlobalAuto] = useState(settings.ai.globalAuto === true);
  const [showOpenrouterKey, setShowOpenrouterKey] = useState(false);
  const [proactiveEnabled, setProactiveEnabled] = useState(settings.ai.proactiveEnabled !== false);
  const [studyHints, setStudyHints] = useState(settings.ai.studyHints === true);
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

  // Password-protected wipe state
  const [wipeTarget, setWipeTarget] = useState<'sessions' | 'exams' | 'mistakes' | 'plans' | null>(null);
  const [wipePassword, setWipePassword] = useState('');
  const [wipeError, setWipeError] = useState('');
  const [isVerifyingWipe, setIsVerifyingWipe] = useState(false);
  const wipePanelRef = useModalA11y<HTMLFormElement>(Boolean(wipeTarget), () => {
    setWipeTarget(null);
    setWipePassword('');
    setWipeError('');
  });

  const handleConfirmPasswordWipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wipeTarget) return;
    const pwd = wipePassword;
    if (!pwd.trim()) {
      setWipeError('لطفاً رمز عبور حساب را وارد کن.');
      return;
    }

    setIsVerifyingWipe(true);
    setWipeError('');
    try {
      const client = getSupabaseClient();
      const { data: userData } = client ? await client.auth.getUser() : { data: null };
      const email = userData?.user?.email;

      if (email && client) {
        const { error } = await client.auth.signInWithPassword({ email, password: pwd });
        if (error) {
          setWipeError('رمز عبور نادرست است. پاکسازی انجام نشد.');
          setIsVerifyingWipe(false);
          return;
        }
      } else {
        setWipeError('برای پاکسازی باید آنلاین و وارد حساب باشی؛ تأیید رمز حساب الزامی است.');
        setIsVerifyingWipe(false);
        return;
      }

      onWipeCategory(wipeTarget);
      setWipeTarget(null);
      setWipePassword('');
    } catch (err: any) {
      setWipeError(err?.message || 'خطا در تایید رمز عبور');
    } finally {
      setIsVerifyingWipe(false);
    }
  };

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

  const backupInfo = React.useMemo(() => getAutoBackupInfo(),[storageHelpOpen]);
  const [operation, setOperation] = useState('');
  const lock = React.useRef(false);
  const closeDialog = () => setDialogConfig(prev => ({...prev, isOpen:false}));
  const runOperation = async (label:string, action:()=>void | Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setOperation(label);
    try { await action(); }
    catch (error) {
      setDialogConfig({isOpen:true, title:'عملیات کامل نشد', isDestructive:true, isAlertOnly:true,
        message:error instanceof Error ? error.message : 'امکان دسترسی به حافظه وجود ندارد.', onConfirm:closeDialog});
    } finally { lock.current=false; setOperation(''); }
  };
  const [localSnapshots, setLocalSnapshots] = useState<BackupMetadata[]>([]);
  const [guestSnapshots, setGuestSnapshots] = useState<BackupMetadata[]>([]);
  const [cloudBackups, setCloudBackups] = useState<CloudBackupVersionMeta[]>([]);
  const [cloudBackupsLoading, setCloudBackupsLoading] = useState(false);
  const [cloudGuest,setCloudGuest]=useState(false);
  const [cloudBackupBusy, setCloudBackupBusy] = useState(false);
  const [snapshotError, setSnapshotError] = useState(false);
  const [cloudListError, setCloudListError] = useState(false);

  const refreshSnapshots = async () => {
    try {
      const [snaps, guests] = await Promise.all([
        listLocalSnapshots(),
        listGuestSnapshots(),
      ]);
      setLocalSnapshots(snaps);
      setGuestSnapshots(guests);
      setSnapshotError(false);
    } catch { setSnapshotError(true); }
  };

  const refreshCloudBackups = async () => {
    setCloudBackupsLoading(true);
    try {
      const session=await getSupabaseClient()?.auth.getSession();
      if(!session||session.error)throw new Error('session unavailable');
      setCloudGuest(!session.data.session);
      if(!session.data.session){setCloudBackups([]);setCloudListError(false);return;}
      const list = await listCloudBackups();
      setCloudBackups(Array.isArray(list) ? list : []);
      setCloudListError(false);
    } catch {
      setCloudListError(true);
    } finally {
      setCloudBackupsLoading(false);
    }
  };

  const handlePushCloudBackup = async () => {
    setCloudBackupBusy(true);
    try {
      const payload = buildBackupPayload(true, false);
      if (!payload || isBackupEmpty(payload)) {
        setDialogConfig({
          isOpen: true,
          title: 'پشتیبان‌گیری ابری',
          message: 'داده‌ای برای ارسال به نسخه پشتیبان ابری پیدا نشد.',
          isAlertOnly: true,
          isDestructive: true,
          onConfirm: () => setDialogConfig((prev) => ({ ...prev, isOpen: false })),
        });
        return;
      }
      const ok = await pushAutoBackupToCloud({
        data: payload,
        deviceId: payload?.data?.settings?.deviceId,
        takenAt: Date.now(),
        backupType: 'manual',
      });
      await refreshCloudBackups();
      setDialogConfig({
        isOpen: true,
        title: ok ? 'پشتیبان ابری تأیید شد' : 'ذخیرهٔ ابری تأیید نشد',
        message: ok
          ? 'نسخه پشتیبان جدید با موفقیت در حساب شما ذخیره شد. توجه: نسخه پشتیبان ابری شامل تصاویر نیست.'
          : 'اتصال اینترنت و ورود به حساب را بررسی کن. تا تأیید نسخهٔ ابری یک خروجی محلی بگیر.',
        isAlertOnly: true,
        isDestructive: !ok,
        onConfirm: () => setDialogConfig((prev) => ({ ...prev, isOpen: false })),
      });
    } finally {
      setCloudBackupBusy(false);
    }
  };

  const handleRestoreCloudBackup = (version: CloudBackupVersionMeta) => {
    setDialogConfig({
      isOpen: true,
      title: 'تأیید بازیابی از نسخه پشتیبان ابری',
      message:
        `این نسخه مربوط به ${new Date(version.createdAt).toLocaleString('fa-IR')} است. ` +
        'اطلاعات فعلی دستگاه با این نسخه جایگزین می‌شود و پیش از بازیابی یک نسخه محافظتی محلی ساخته خواهد شد. ' +
        'توجه: نسخه پشتیبان ابری شامل تصاویر نیست. آیا ادامه می‌دهید؟',
      confirmLabel: 'بازیابی از ابر',
      cancelLabel: 'انصراف',
      isDestructive: true,
      onConfirm: async () => {
        setDialogConfig((prev) => ({ ...prev, isOpen: false }));
        const res = await restoreFromCloudBackup(version.id);
        if (res.ok) {
          await refreshSnapshots();
          await refreshCloudBackups();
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

  React.useEffect(() => {
    refreshSnapshots();
    refreshCloudBackups();
  }, []);

  const handleCreateLocalSnapshot = () => runOperation('در حال ذخیره روی دستگاه…', async () => {
    const res = await createLocalSnapshot('manual');
    if (res) {
      await refreshSnapshots();
      setDialogConfig({
        isOpen: true,
        title: 'نسخهٔ محلی ذخیره شد',
        message: `${new Date(res.createdAt).toLocaleString('fa-IR')}\n${res.recordCount.sessions.toLocaleString('fa-IR')} جلسه و ${res.recordCount.mistakes.toLocaleString('fa-IR')} کارت`,
        isAlertOnly: true,
        onConfirm: () => setDialogConfig((prev) => ({ ...prev, isOpen: false })),
      });
    } else {
      setDialogConfig({
        isOpen: true,
        title: 'خطا',
        message: 'نسخهٔ کامل ذخیره نشد. فضای خالی و دسترسی مرورگر به حافظه را بررسی کن و دوباره تلاش کن.',
        isAlertOnly: true,
        isDestructive: true,
        onConfirm: () => setDialogConfig((prev) => ({ ...prev, isOpen: false })),
      });
    }
  });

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

  const handleAdoptGuestSnapshot = (snap: BackupMetadata) => {
    setDialogConfig({
      isOpen: true,
      title: 'انتقال بکاپ مهمان به حساب فعلی',
      message: `این بکاپ مربوط به حالت مهمان است (${new Date(snap.createdAt).toLocaleString('fa-IR')}).\nبا تأیید شما فقط مالکیت همین بکاپ به حساب فعلی منتقل می‌شود؛ محتوای بکاپ تغییر نمی‌کند و بکاپ‌های مهمان دیگر به‌صورت خودکار منتقل نمی‌شوند.\nآیا انتقال این بکاپ را تأیید می‌کنید؟`,
      confirmLabel: 'انتقال مالکیت',
      cancelLabel: 'انصراف',
      isDestructive: false,
      onConfirm: async () => {
        setDialogConfig((prev) => ({ ...prev, isOpen: false }));
        const res = await adoptGuestBackup(snap.id);
        await refreshSnapshots();
        setDialogConfig({
          isOpen: true,
          title: res.ok ? 'انتقال موفق' : 'خطا در انتقال بکاپ',
          message: res.message,
          isAlertOnly: true,
          isDestructive: !res.ok,
          onConfirm: () => setDialogConfig((prev) => ({ ...prev, isOpen: false })),
        });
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
      restReasons: sanitizeRestReasons(settings.restReasons),
      ai: {
        ...settings.ai,
        provider: aiProvider,
        groqKey: groqKey.trim(), groqModel: groqModel.trim(),
        customKey: customKey.trim(), customBaseUrl: customBaseUrl.trim(), customModel: customModel.trim(),
        geminiKey: geminiKey.trim(),
        geminiModel,
        openrouterKey: openrouterKey.trim(),
        openrouterModel,
        globalAuto,
        proactiveEnabled,
        studyHints,
        poofyMode,
        poofyPosition,
      },
    };
    onUpdateSettings(updatedSettings);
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
    const ai = {...settings.ai, geminiKey, geminiModel, openrouterKey, openrouterModel, groqKey, groqModel, customKey, customModel, customBaseUrl};
    const selected = aiProvider === 'gemini' ? geminiModel : aiProvider === 'openrouter' ? openrouterModel : aiProvider === 'groq' ? groqModel : customModel;
    const candidates = globalAuto || selected === 'auto' ? modelCandidates(ai,false,globalAuto ? undefined : aiProvider) : [{provider:aiProvider,model:selected}];
    try {
      for (const candidate of candidates) {
        const key = candidate.provider === 'gemini' ? geminiKey : candidate.provider === 'openrouter' ? openrouterKey : candidate.provider === 'groq' ? groqKey : customKey;
        try {
          await probeModel(candidate.provider,customBaseUrl,key,candidate.model);
          setTestResult({ok:true,message:`متصل · ${candidate.provider} · ${candidate.model}`});
          return;
        } catch { /* Try the same next candidate used by automatic routing. */ }
      }
      setTestResult({ok:false,message:'مدلی پاسخ نداد؛ کلید، آدرس و سهمیه را بررسی کن.'});
    } finally {setIsTesting(false);}
  };

  const handleRunFullDiagnostics = async () => {
    if (aiProvider === 'groq' || aiProvider === 'custom') { await handleTestAi(); return; }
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
    <div className="settings-view space-y-4 sm:space-y-5 pb-12 animate-in fade-in duration-200">
      <section className="settings-hero relative overflow-hidden rounded-[26px] border p-4 sm:p-5">
        <div className="relative z-[1] space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <span className="settings-eyebrow inline-flex items-center gap-1.5 text-[11px] font-extrabold">
                <Settings className="w-3.5 h-3.5" />
                شخصی‌سازی و مدیریت
              </span>
              <h1 className="font-black text-[var(--ink-primary)] leading-tight">
                تنظیمات و مدیریت داده‌ها
              </h1>
            </div>
            <span className="settings-hero-icon shrink-0" aria-hidden="true">
              <SlidersHorizontal className="w-5 h-5" />
            </span>
          </div>

          <nav aria-label="دسترسی سریع تنظیمات" className="settings-jump flex flex-wrap gap-1.5">
            {['ظاهر','هدف‌ها','هوش مصنوعی','همگام‌سازی','خروجی','پشتیبان‌گیری'].map((name,index) => (
              <button type="button" key={name} className="settings-jump-chip cursor-pointer"
                onClick={()=>{
                  const heading = document.getElementById(`setting-${index}`);
                  const details = heading?.closest('details');
                  if (details) details.open = true;
                  heading?.focus({preventScroll:true});
                  heading?.scrollIntoView({block:'start'});
                }}>{name}</button>
            ))}
          </nav>
        </div>
      </section>

<form onSubmit={handleSaveGeneral} className="space-y-5 text-xs">
        {/* Visual Theme Selection (Light / Dark / System) */}
        <div className="neu-card settings-theme-card p-5 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-hairline)]">
            <span className="settings-section-icon" aria-hidden="true"><Sun className="w-4 h-4" /></span>
            <h3 id="setting-0" tabIndex={-1} className="scroll-mt-28 text-base font-extrabold">
              پوسته و تم بصری برنامه
            </h3>
          </div>
          <div className="settings-theme-grid grid grid-cols-3 gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, theme: 'light' })}
              aria-pressed={settings.theme === 'light'}
              className="settings-theme-btn cursor-pointer"
            >
              <span className="settings-theme-icon is-light" aria-hidden="true"><Sun className="w-5 h-5" /></span>
              <span className="text-xs">روشن</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, theme: 'dark' })}
              aria-pressed={settings.theme === 'dark'}
              className="settings-theme-btn cursor-pointer"
            >
              <span className="settings-theme-icon is-dark" aria-hidden="true"><Moon className="w-5 h-5" /></span>
              <span className="text-xs">تاریک</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, theme: 'system' })}
              aria-pressed={settings.theme === 'system'}
              className="settings-theme-btn cursor-pointer"
            >
              <span className="settings-theme-icon is-system" aria-hidden="true"><Monitor className="w-5 h-5" /></span>
              <span className="text-xs">خودکار</span>
            </button>
          </div>

          {/* Accent Theme Picker (from AI Studio Design System) */}
          <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-[var(--ink-primary)]">
                تم رنگی اصلی
                <span className="mr-1 text-[10px] font-semibold text-[var(--ink-muted)]">Accent Theme</span>
              </div>
              {settings.customAccent && (
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, customAccent: undefined })}
                  className="settings-accent-reset inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>حذف رنگ دلخواه</span>
                </button>
              )}
            </div>

            <div className="settings-accent-grid grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {ACCENT_THEME_LIST.map((preset) => {
                const isSelected = !settings.customAccent && (settings.accentTheme ?? 'royal-blue') === preset.id;
                return (
                  <button
                    key={preset.id}
                    aria-pressed={isSelected}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, accentTheme: preset.id, customAccent: undefined })}
                    className={`settings-accent-preset cursor-pointer ${isSelected ? 'is-selected' : ''}`}
                  >
                    <span
                      className="settings-accent-swatch"
                      style={{ background: `linear-gradient(135deg, ${preset.swatchHex}, ${preset.swatchSecondaryHex})` }}
                      aria-hidden="true"
                    >
                      {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                    </span>
                    <span className="min-w-0 text-right">
                      <span className="block text-xs font-extrabold text-[var(--ink-primary)] truncate">{preset.label}</span>
                      <span className="block text-[10px] font-semibold text-[var(--ink-muted)] truncate">{preset.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Custom accent color studio */}
            <div className={`settings-color-studio ${settings.customAccent ? 'is-active' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="settings-color-dot"
                    style={{ background: `linear-gradient(135deg, ${previewAccent}, ${previewAccentEnd})` }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-extrabold text-[var(--ink-primary)]">رنگ دلخواه خودت را بساز</div>
                    <div className="text-[10px] font-semibold text-[var(--ink-muted)]">
                      {settings.customAccent ? 'رنگ دلخواه روی کل برنامه اعمال شده است.' : 'یک رنگ انتخاب کن تا کل برنامه هم‌رنگش شود.'}
                    </div>
                  </div>
                </div>
                <bdi dir="ltr" className="settings-color-code shrink-0">{settings.customAccent ? settings.customAccent.toUpperCase() : 'CUSTOM'}</bdi>
              </div>

              <div className="settings-color-body">
                {/* Live preview */}
                <div className="settings-color-preview" style={{ ['--preview-accent' as string]: previewAccent, ['--preview-accent-end' as string]: previewAccentEnd, ['--preview-ink' as string]: previewInk }}>
                  <div className="settings-color-preview-top">
                    <span className="settings-color-preview-avatar" />
                    <span className="settings-color-preview-lines">
                      <i />
                      <i />
                    </span>
                    <span className="settings-color-preview-pill">فعال</span>
                  </div>
                  <div className="settings-color-preview-bar"><i /></div>
                  <div className="settings-color-preview-actions">
                    <span className="settings-color-preview-btn">شروع مطالعه</span>
                    <span className="settings-color-preview-chip">۱۲ روز</span>
                  </div>
                </div>

                {/* Controls */}
                <div className="settings-color-controls">
                  <div className="flex items-center gap-2">
                    <label className="settings-color-wheel cursor-pointer" title="انتخاب از رنگ‌ساز">
                      <input
                        type="color"
                        aria-label="انتخاب رنگ دلخواه"
                        value={settings.customAccent || (customHexIsValid ? customHexNormalized : '#2563eb')}
                        onChange={(e) => {
                          const value = e.target.value.toLowerCase();
                          setCustomHexDraft(value);
                          onUpdateSettings({ ...settings, customAccent: value });
                        }}
                        className="absolute inset-0 size-full opacity-0 cursor-pointer"
                      />
                      <span
                        className="settings-color-wheel-core"
                        style={{ background: `linear-gradient(135deg, ${previewAccent}, ${previewAccentEnd})` }}
                        aria-hidden="true"
                      >
                        <Plus className="w-4 h-4" />
                      </span>
                    </label>
                    <div className="min-w-0 flex-1">
                      <div className="text-[10.5px] font-bold text-[var(--ink-secondary)] mb-1">انتخاب از رنگ‌ساز</div>
                      <div className="flex items-center gap-1.5">
                        <div className={`settings-color-hex-wrap ${customHexIsValid ? '' : 'is-invalid'}`}>
                          <bdi dir="ltr" className="settings-color-hash">#</bdi>
                          <input
                            type="text"
                            aria-label="کد رنگ دلخواه"
                            dir="ltr"
                            value={customHexDraft.replace(/^#/, '')}
                            onChange={(e) => setCustomHexDraft(`#${e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6)}`)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                applyCustomAccent(customHexDraft);
                              }
                            }}
                            onBlur={() => {
                              if (customHexIsValid && customHexNormalized !== (settings.customAccent || '')) {
                                applyCustomAccent(customHexDraft);
                              }
                            }}
                            maxLength={6}
                            placeholder="2563EB"
                            className="settings-color-hex"
                            spellCheck={false}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!customHexIsValid}
                          onClick={() => applyCustomAccent(customHexDraft)}
                          className="settings-color-apply cursor-pointer disabled:opacity-45"
                        >
                          اعمال
                        </button>
                      </div>
                      {!customHexIsValid && (
                        <div className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 mt-1">کد شش‌رقمی مثل 2563EB وارد کن.</div>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10.5px] font-bold text-[var(--ink-secondary)] mb-1.5">رنگ‌های پیشنهادی سریع</div>
                    <div className="settings-color-quick">
                      {customQuickColors.map((hex) => {
                        const isActive = settings.customAccent?.toLowerCase() === hex;
                        return (
                          <button
                            key={hex}
                            type="button"
                            aria-label={`رنگ ${hex}`}
                            aria-pressed={isActive}
                            title={hex}
                            onClick={() => {
                              setCustomHexDraft(hex);
                              onUpdateSettings({ ...settings, customAccent: hex });
                            }}
                            className={`settings-color-quick-btn cursor-pointer ${isActive ? 'is-selected' : ''}`}
                            style={{ background: hex }}
                          >
                            {isActive && <CheckCircle2 className="w-3.5 h-3.5" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Avatar Picker */}
          <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2.5">
            <div className="text-xs font-extrabold text-[var(--ink-primary)]">
              آواتار پروفایل
            </div>
            <AvatarPickerGrid
              value={settings.avatarId}
              onChange={(avatarId) => onUpdateSettings({ ...settings, avatarId })}
            />
          </div>
        </div>

        {/* Goal & Exam Target */}
        <details className="yar-details neu-card p-5 space-y-4">
          <summary className="text-sm font-bold py-1">
            <span className="yar-summary-main"><Target className="w-4 h-4 text-[var(--accent-ink)] shrink-0" /><span className="truncate">{settings.examTitle} · {settings.examDate} · ویرایش هدف</span></span>
            <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
          </summary>
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200/60 dark:border-slate-800">
            <Target className="w-4 h-4 text-[var(--accent-ink)]" />
            <h3 id="setting-1" tabIndex={-1} className="scroll-mt-28 text-base font-extrabold">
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
                className="w-full px-3 py-2.5 rounded-xl neu-inset font-bold text-[var(--ink-primary)]"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                تاریخ برگزاری کنکور
              </label>
              <button
                type="button"
                onClick={onOpenDatePicker}
                className="w-full px-3 py-2.5 rounded-xl neu-raised-sm text-[var(--ink-primary)] text-right flex items-center justify-between cursor-pointer"
              >
                <span>{settings.examDate}</span>
                <Calendar className="w-4 h-4 text-[var(--accent-ink)]" />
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
                className="w-full px-3 py-2.5 rounded-xl neu-inset text-[var(--ink-primary)] font-mono text-center font-bold"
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
                className="w-full px-3 py-2.5 rounded-xl neu-inset text-[var(--ink-primary)] font-mono text-center font-bold"
                dir="ltr"
              />
            </div>
          </div>
        </details>

        {/* Rest stop reasons */}
        <div className="editorial-card settings-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <Coffee className="w-4 h-4 text-[var(--accent-ink)]" />
              <h3 className="text-base font-extrabold">دلیل‌های توقف مطالعه</h3>
            </div>
            <button
              type="button"
              onClick={() => updateRestReasons([...DEFAULT_REST_REASONS])}
              className="settings-reset-btn inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
            >
              <RotateCcw className="size-3" />
              بازگشت به پیش‌فرض
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
            وقتی بعد از استراحت‌های ۵ دقیقه یا بیشتر مطالعه را ادامه می‌دهی، این گزینه‌ها به عنوان دلیل توقف نمایش داده می‌شوند.
          </p>
          <div className="flex flex-wrap gap-2">
            {restReasons.map((reason) => (
              <span
                key={reason}
                className="inline-flex items-center overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-bold text-[var(--ink-primary)]"
              >
                <span className="px-3 py-1.5">{reason}</span>
                <button
                  type="button"
                  onClick={() => removeRestReason(reason)}
                  disabled={restReasons.length <= 1}
                  aria-label={`حذف دلیل ${reason}`}
                  title={restReasons.length <= 1 ? 'حداقل یک دلیل باید بماند' : 'حذف این دلیل'}
                  className="grid size-8 place-items-center border-r border-[var(--border-hairline)] text-[var(--ink-muted)] transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-35 dark:hover:bg-rose-950/30"
                >
                  <X className="size-3.5" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newRestReason}
              onChange={(e) => setNewRestReason(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addRestReason();
                }
              }}
              maxLength={30}
              placeholder="افزودن دلیل جدید…"
              aria-label="افزودن دلیل توقف"
              className="min-w-0 flex-1 px-3 py-2.5 rounded-xl neu-inset font-bold text-[var(--ink-primary)]"
            />
            <button
              type="button"
              onClick={addRestReason}
              disabled={!newRestReason.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2.5 text-xs font-extrabold text-[var(--accent-on-solid)] transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="size-3.5" />
              افزودن
            </button>
          </div>
          <p className="text-[11px] text-[var(--ink-muted)]">
            حداقل یک گزینه باید باقی بماند. تغییرات همین‌جا ذخیره و همگام‌سازی می‌شوند.
          </p>
        </div>

        {/* AI Engine Configuration */}
        <div className="editorial-card settings-card p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent-ink)]" />
              <h3 id="setting-2" tabIndex={-1} className="scroll-mt-28 text-base font-extrabold">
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
              <select aria-label="سرویس هوش مصنوعی" value={globalAuto ? 'auto' : aiProvider} onChange={e=>{if(e.target.value==='auto')setGlobalAuto(true);else {setGlobalAuto(false);setAiProvider(e.target.value as typeof aiProvider);}}} className="yar-select yar-input w-full yar-surface rounded-xl p-3 text-sm font-bold">
                <option value="auto">✦ خودکار · بین همهٔ سرویس‌های متصل</option>
                <option value="gemini">Google Gemini</option><option value="openrouter">OpenRouter</option><option value="groq">Groq</option><option value="custom">سرویس دلخواه · OpenAI Compatible</option>
              </select>
              <p className="mt-2 text-xs leading-6">ممکن است Gemini یا OpenRouter در ایران بدون VPN در دسترس نباشد. برای گیت‌وی محلی Our Free Model روی همین سیستم، «سرویس دلخواه» را انتخاب کن: آدرس http://127.0.0.1:18900/v1 و یکی از مدل‌های deepseek-v4.1-flash-free یا combo:recommended-free. کلیدها فقط در مرورگر همین دستگاه ذخیره می‌شوند.</p>
              {globalAuto && <div className="mt-3 flex flex-wrap gap-2">{(['gemini','openrouter','groq','custom'] as const).map(p=><button type="button" key={p} onClick={()=>setAiProvider(p)} className={`px-3 py-2 rounded-lg text-xs ${aiProvider===p?'bg-[var(--accent-soft)] text-[var(--accent-ink)]':'yar-surface'}`}>{p === 'gemini' ? 'Gemini' : p === 'openrouter' ? 'OpenRouter' : p === 'groq' ? 'Groq' : 'سرویس دلخواه'}</button>)}</div>}
            </div>
            <ModelLab provider={aiProvider} base={aiProvider === 'custom' ? customBaseUrl : ''} apiKey={aiProvider === 'groq' ? groqKey : aiProvider === 'custom' ? customKey : aiProvider === 'openrouter' ? openrouterKey : geminiKey} model={aiProvider === 'groq' ? groqModel : aiProvider === 'custom' ? customModel : aiProvider === 'openrouter' ? openrouterModel : geminiModel} onModel={aiProvider === 'groq' ? setGroqModel : aiProvider === 'custom' ? setCustomModel : aiProvider === 'openrouter' ? setOpenrouterModel : setGeminiModel} />
            {aiProvider === 'groq' && <CompatibleAiFields key="groq" base="https://api.groq.com/openai/v1" apiKey={groqKey} model={groqModel} onKey={setGroqKey} onModel={setGroqModel} />}
            {aiProvider === 'custom' && <CompatibleAiFields key="custom" base={customBaseUrl} apiKey={customKey} model={customModel} onBase={setCustomBaseUrl} onKey={setCustomKey} onModel={setCustomModel} />}

            {/* Provider 1: Gemini */}
            {aiProvider === 'gemini' && (
              <div className="space-y-3.5 animate-in fade-in">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1 text-xs">
                    نسخه مدل
                  </label>
                  <input
                    value={geminiModel}
                    onChange={(e) => setGeminiModel(e.target.value)}
                    placeholder="gemini-3.5-flash-lite"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-medium text-xs font-mono"
                    dir="ltr"
                    aria-label="شناسهٔ مدل Gemini"
                  />

                  {/* Model Transparent Tier & Pricing Card */}
                  <div className="p-3 mt-2 rounded-xl bg-[var(--accent-soft)]/70 border border-[var(--border-strong)] text-[11px] space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-[var(--accent-ink)]">
                        مدل انتخابی: {geminiModel || 'شناسهٔ مدل را وارد کن'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--accent-ink)] border border-[var(--border-hairline)] font-bold text-[10px]">
                        نیازمند کلید و دسترسی مدل
                      </span>
                    </div>
                    <p className="text-[var(--ink-secondary)] leading-relaxed">
                      شناسهٔ مدل را مطابق مدلی که کلید و حساب تو پشتیبانی می‌کند وارد کن؛ پیش‌فرض روی مدلی است که برای این برنامه گزارش شده. دسترسی، سهمیه و هزینه را از پنل ارائه‌دهنده بررسی کن.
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
                      className="settings-key-help text-[11px] font-bold text-[var(--accent-ink)] hover:underline flex items-center gap-1 cursor-pointer"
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
                      className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-mono text-xs pl-10 focus:outline-none focus:border-[var(--accent)]"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGeminiKey(!showGeminiKey)}
                      aria-label={showGeminiKey ? 'پنهان کردن کلید Gemini' : 'نمایش کلید Gemini'}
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
                    className="yar-select yar-input w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-medium text-xs font-mono"
                    dir="ltr"
                  >
                    <option value="auto">خودکار · مدل‌های تست‌شده</option>
                    {openrouterModel && !['auto','openrouter/free'].includes(openrouterModel) && <option value={openrouterModel}>{openrouterModel}</option>}
                    <option value="openrouter/free">openrouter/free · مسیریاب مدل‌های رایگان</option>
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
                      className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-mono text-xs pl-10 focus:outline-none focus:border-purple-500"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOpenrouterKey(!showOpenrouterKey)}
                      aria-label={showOpenrouterKey ? 'پنهان کردن کلید OpenRouter' : 'نمایش کلید OpenRouter'}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showOpenrouterKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    فهرست زندهٔ مدل‌های رایگان را با «دریافت مدل‌ها» ببین؛ موجودی مدل، سهمیه و دسترسی تصویری ممکن است تغییر کند.
                  </p>
                </div>
              </div>
            )}


            {/* Proactive Counselor & Poofy Settings */}
            <label className="flex items-center gap-2 text-xs leading-6">
              <input type="checkbox" checked={studyHints} onChange={e=>setStudyHints(e.target.checked)} />
              پیشنهاد هوشمند پایان فصل (ارسال متن پارت، نام مسیر، درس و یادداشت مبهم به سرویس هوش مصنوعی انتخابی)
            </label>
            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[var(--ink-primary)]">
                <input
                  type="checkbox"
                  checked={proactiveEnabled}
                  onChange={(e) => setProactiveEnabled(e.target.checked)}
                  className="rounded-md accent-[var(--accent)]"
                />
                <span>فعال‌سازی تحلیل هوشمند پیش‌فعال (تعادل دروس، مرور لایتنر و تارگت روزانه)</span>
              </label>

              {proactiveEnabled && (
                <div className="p-3.5 rounded-2xl bg-[var(--accent-soft)]/45 border border-[var(--border-strong)] space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-black text-[var(--ink-primary)] flex items-center gap-1.5">
                        <span>همراه شناور پوفی (Poofy Companion)</span>
                      </h4>
                      <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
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
                          ? 'border-[var(--accent)] bg-[var(--bg-surface)] shadow-xs text-[var(--accent-ink)] font-bold'
                          : 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]/70'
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
                          ? 'border-[var(--accent)] bg-[var(--bg-surface)] shadow-xs text-[var(--accent-ink)] font-bold'
                          : 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]/70'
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
                          ? 'border-[var(--accent)] bg-[var(--bg-surface)] shadow-xs text-[var(--accent-ink)] font-bold'
                          : 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]/70'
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
                    <div className="flex items-center justify-between pt-1 border-t border-[var(--border-hairline)] text-xs">
                      <span className="text-[var(--ink-secondary)] font-bold text-[11px]">
                        موقعیت قرارگیری در صفحه:
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPoofyPosition('left')}
                          className={`px-3 py-1 rounded-xl border cursor-pointer font-bold text-xs transition-colors ${
                            poofyPosition === 'left'
                              ? 'bg-[var(--accent)] text-[var(--accent-on-solid)] border-[var(--accent)]'
                              : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--ink-secondary)]'
                          }`}
                        >
                          سمت چپ (پیش‌فرض)
                        </button>
                        <button
                          type="button"
                          onClick={() => setPoofyPosition('right')}
                          className={`px-3 py-1 rounded-xl border cursor-pointer font-bold text-xs transition-colors ${
                            poofyPosition === 'right'
                              ? 'bg-[var(--accent)] text-[var(--accent-on-solid)] border-[var(--accent)]'
                              : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--ink-secondary)]'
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
                className="settings-test-btn px-3.5 py-2 rounded-xl bg-[var(--accent-soft)] hover:bg-[var(--accent-soft-hover)] text-[var(--accent-ink)] font-bold border border-[var(--border-strong)] transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 text-xs"
              >
                {isTesting ? 'در حال تست اتصال…' : `تست اتصال ${aiProvider}`}
              </button>

              {(aiProvider === 'gemini' || aiProvider === 'openrouter') && (
                <button
                  type="button"
                  onClick={handleRunFullDiagnostics}
                  disabled={isRunningDiag || isTesting}
                  className="settings-test-btn px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900 text-emerald-800 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 text-xs"
                >
                  <Activity className={`w-3.5 h-3.5 ${isRunningDiag ? 'animate-spin' : ''}`} />
                  <span>بررسی کامل مسیر پاسخ‌گویی</span>
                </button>
              )}

              {testResult && (
                <span
                  className={`text-xs font-bold flex items-center gap-1 ${
                    testResult.ok ? 'text-[var(--accent-ink)]' : 'text-rose-600'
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
        <details className="yar-details editorial-card settings-card p-5 space-y-4">
          <summary className="text-xs font-bold text-[var(--ink-muted)] py-1">
            <span className="yar-summary-main"><Database className="w-4 h-4 text-[var(--accent-ink)] shrink-0" /><span>تنظیمات فنی اتصال ابری (پیشرفته)</span></span>
            <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
          </summary>
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[var(--accent-ink)]" />
              <h3 id="setting-3" tabIndex={-1} className="scroll-mt-28 text-base font-extrabold">
                پایگاه‌داده و همگام‌سازی ابری Supabase
              </h3>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent-ink)]">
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
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-mono text-xs"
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
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-mono text-xs"
                dir="ltr"
              />
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleTestSupabase}
                disabled={isTestingSb}
                className="settings-test-btn px-4 py-2 rounded-xl bg-[var(--accent-soft)] hover:bg-[var(--accent-soft-hover)] text-[var(--accent-ink)] font-bold border border-[var(--border-strong)] transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isTestingSb ? 'در حال بررسی اتصال…' : 'تست اتصال Supabase'}
              </button>

              {supabaseStatus && (
                <span
                  className={`text-xs font-bold flex items-center gap-1 ${
                    supabaseStatus.ok ? 'text-[var(--accent-ink)]' : 'text-rose-600'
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
        </details>

        {/* Save Button */}
        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="settings-save-btn px-6 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on-solid)] font-bold transition-colors cursor-pointer"
          >
            ذخیره تغییرات
          </button>
          {saveSuccess && (
            <span className="text-[var(--accent-ink)] font-bold flex items-center gap-1 text-xs">
              <CheckCircle2 className="w-4 h-4" />
              <span>تنظیمات ذخیره شد!</span>
            </span>
          )}
        </div>
      </form>

      {/* Export to Excel (CSV) */}
      <PrintableStudyReport sessions={sessions} exams={exams}/>
      <div className="editorial-card settings-card p-5 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-hairline)]">
          <FileSpreadsheet className="w-4 h-4 text-[var(--accent-ink)]" />
          <h3 id="setting-4" tabIndex={-1} className="scroll-mt-28 text-base font-extrabold">
            خروجی استاندارد اکسل (CSV)
          </h3>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed">
          فایل‌های خروجی با استاندارد UTF-8 BOM ذخیره می‌شوند تا در نرم‌افزار Microsoft Excel بدون به‌هم‌ریختگی حروف فارسی به سادگی باز شوند.
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => exportSessionsCsv(sessions)}
            className="px-4 py-2 rounded-xl bg-[var(--bg-subtle)] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>خروجی جلسات مطالعه</span>
          </button>

          <button
            onClick={() => exportExamsCsv(exams)}
            className="px-4 py-2 rounded-xl bg-[var(--bg-subtle)] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>خروجی آزمون‌ها و درصدها</span>
          </button>

          <button
            onClick={() => exportMistakesCsv(mistakes)}
            className="px-4 py-2 rounded-xl bg-[var(--bg-subtle)] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>خروجی دفترچه اشتباهات</span>
          </button>
        </div>
      </div>

      {/* Full Backup & Restore */}
      <div className="editorial-card settings-card p-5 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-hairline)]">
          <Download className="w-4 h-4 text-[var(--accent-ink)]" />
          <h3 id="setting-5" tabIndex={-1} className="scroll-mt-28 text-base font-extrabold">
            پشتیبان‌گیری کامل و انتقال به دستگاه دیگر
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={exportAllDataJson}
            className="px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on-solid)] text-xs font-bold shadow-md shadow-blue-500/20 transition-all flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>دریافت فایل پشتیبان کامل (JSON)</span>
          </button>
          <button type="button" className="study-action" onClick={onStorage}>مدیریت فضا و وضعیت ابر</button>

          <label className="cursor-pointer px-4 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors flex items-center gap-2">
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
                پشتیبان‌گیری خودکار و دستی
              </p>
              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 leading-relaxed">
                نسخهٔ شبانه سبک است و ممکن است عکس‌ها را نداشته باشد. با دکمهٔ زیر نسخهٔ کامل روی همین دستگاه ذخیره می‌شود.
              </p>
            </div>
            <button
              disabled={!!operation || cloudBackupBusy}
              onClick={handleCreateLocalSnapshot}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
            >
              {operation || 'همین حالا پشتیبان بگیر'}
            </button>
          </div>

          {snapshotError && <p role="alert">فهرست نسخه‌های محلی به‌روز نشد. <button className="study-action" onClick={refreshSnapshots}>تلاش دوباره</button></p>}
          {backupInfo.meta && (
            <p className="text-[11px] text-[var(--ink-muted)]">
              آخرین نسخهٔ خودکار: <span className="font-bold text-emerald-700 dark:text-emerald-300">{new Date(backupInfo.meta.takenAt).toLocaleString('fa-IR')}</span>
              {' · '}
              {Math.round(backupInfo.meta.sizeBytes / 1024).toLocaleString('fa-IR')} کیلوبایت
              {backupInfo.meta.strippedImages ? ' · بدون عکس (صرفه‌جویی ظرفیت)' : ' · کامل'}
            </p>
          )}

          {backupInfo.slots.length > 0 && (
            <div className="space-y-1.5 max-h-40 overflow-y-auto pl-1">
              {backupInfo.slots.map((s) => (
                <div key={s.slot} className="flex items-center justify-between gap-2 bg-[var(--bg-surface)] rounded-lg px-2.5 py-1.5 border border-[var(--border-hairline)]">
                  <span className="text-[11px] text-[var(--ink-muted)] truncate">
                    {s.exportedAt ? new Date(s.exportedAt).toLocaleString('fa-IR') : s.slot}
                    {' · '}
                    {Math.round(s.sizeBytes / 1024).toLocaleString('fa-IR')} کیلوبایت
                  </span>
                  <button
                    disabled={!!operation || cloudBackupBusy}
                    onClick={() => setDialogConfig({isOpen:true, title:'بازیابی نسخهٔ سبک',
                      message:'نسخهٔ خودکار ممکن است عکس‌ها و تاریخچه را نداشته باشد. پیش از جایگزینی، نسخهٔ محافظتی کامل می‌سازیم. ادامه می‌دهی؟',
                      confirmLabel:'بازیابی', isDestructive:true, onConfirm:async () => {
                        closeDialog();
                        if (!await createLocalSnapshot('pre_restore_safety')) throw new Error('نسخهٔ محافظتی ثبت نشد. بازیابی متوقف شد.');
                        const result = await restoreAutoBackupFromSlot(s.slot);
                        if (result.ok) onDataImported();
                        setDialogConfig({
                          isOpen: true,
                          title: result.ok ? 'بازیابی شد' : 'خطا',
                          message: result.ok
                            ? 'اطلاعات با موفقیت از نسخه خودکار بازیابی شد.'
                            : result.errors[0] || 'بازیابی ناموفق بود.',
                          isAlertOnly: true,
                          isDestructive: !result.ok,
                          onConfirm: closeDialog,
                        });
                      }
                    })}
                    className="settings-restore-btn px-2.5 py-1 shrink-0 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/40 text-[11px] font-bold transition-colors"
                  >
                    بازیابی
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Multi-Layer IndexedDB Snapshots */}
        <div className="rounded-xl bg-[var(--accent-soft)]/50 border border-[var(--border-strong)] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <div className="flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                <p className="text-xs font-bold text-[var(--accent-ink)]">
                  نسخه‌های محلی این دستگاه
                </p>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 leading-relaxed">
                پیش از بازیابی، یکپارچگی نسخه بررسی می‌شود. با پاک کردن داده‌های مرورگر، این نسخه‌ها هم پاک می‌شوند.
              </p>
            </div>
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
                    className="flex items-center justify-between gap-2 bg-[var(--bg-surface)] rounded-lg px-2.5 py-2 border border-[var(--border-hairline)] text-[11px]"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[var(--ink-primary)]">
                          {new Date(snap.createdAt).toLocaleString('fa-IR')}
                        </span>
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${
                            snap.type === 'pre_restore_safety'
                              ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                              : snap.type === 'nightly'
                              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                              : 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                          }`}
                        >
                          {typeLabel}
                        </span>
                      </div>
                      <p className="text-[10px] text-[var(--ink-muted)]">
                        {snap.recordCount.sessions} جلسه · {snap.recordCount.mistakes} لایتنر · {snap.recordCount.exams} آزمون · {(snap.sizeBytes / 1024).toFixed(0)} KB · هش: {snap.checksum}
                      </p>
                    </div>

                    <button
                      onClick={() => handleRestoreLocalSnapshot(snap.id)}
                      disabled={!!operation || cloudBackupBusy}
                      className="settings-restore-btn px-2.5 py-1 shrink-0 rounded-lg border border-[var(--border-strong)] text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      بازیابی امن
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            !snapshotError && <p className="text-xs text-[var(--ink-secondary)]">فهرست نسخه‌های محلی جدا از پشتیبان خودکار بالاست و فعلاً خالی است.</p>
          )}

          {guestSnapshots.length > 0 && (
            <div className="rounded-lg border border-amber-200/80 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 p-2.5 space-y-2">
              <div className="flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400">
                  بکاپ‌های حالت مهمان (قابل انتقال به حساب فعلی)
                </p>
              </div>
              <p className="text-[10px] leading-relaxed text-[var(--ink-muted)]">
                این بکاپ‌ها پیش از ورود شما به حساب ساخته شده‌اند و به‌صورت خودکار به هیچ حسابی منتقل نمی‌شوند. برای دیدن هر بکاپ در فهرست حساب فعلی، مالکیت همان بکاپ را جداگانه تأیید کنید.
              </p>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pl-1">
                {guestSnapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="flex items-center justify-between gap-2 bg-[var(--bg-surface)] rounded-lg px-2.5 py-2 border border-[var(--border-hairline)] text-[11px]"
                  >
                    <div className="truncate space-y-0.5">
                      <span className="font-bold text-[var(--ink-primary)]">
                        {new Date(snap.createdAt).toLocaleString('fa-IR')}
                      </span>
                      <p className="text-[10px] text-[var(--ink-muted)]">
                        {snap.recordCount.sessions} جلسه · {snap.recordCount.mistakes} لایتنر · {snap.recordCount.exams} آزمون · {(snap.sizeBytes / 1024).toFixed(0)} KB
                      </p>
                    </div>
                    <button
                      onClick={() => handleAdoptGuestSnapshot(snap)}
                      className="settings-restore-btn px-2.5 py-1 shrink-0 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-950/40 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      انتقال به حساب من
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        {/* Versioned Cloud Backups */}
        <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <p className="text-xs font-bold text-[var(--ink-primary)]">نسخه‌های پشتیبان ابری</p>
              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 leading-relaxed">
                نسخه‌های قابل بازیابی همراه با تاریخ ثبت و تعداد رکوردهای هر نسخه
                نسخه پشتیبان ابری شامل تصاویر نیست.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={refreshCloudBackups}
                disabled={cloudBackupsLoading}
                className="px-3 py-2 rounded-xl border border-[var(--border-strong)] text-[var(--ink-secondary)] hover:bg-[var(--accent-soft)] text-[11px] font-bold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {cloudBackupsLoading ? 'در حال دریافت…' : 'بازخوانی فهرست'}
              </button>
              <button
                type="button"
                onClick={handlePushCloudBackup}
                disabled={cloudBackupBusy || !!operation}
                className="px-3 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on-solid)] text-[11px] font-bold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {cloudBackupBusy ? 'در حال ارسال…' : 'ثبت نسخه پشتیبان ابری'}
              </button>
            </div>
          </div>

          {cloudListError && <p role="alert">فهرست نسخه‌های ابری به‌روز نشد. <button className="study-action" onClick={refreshCloudBackups}>تلاش دوباره</button></p>}
          {cloudBackups.length > 0 ? (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pl-1">
              {cloudBackups.map((version) => (
                <div
                  key={version.id}
                  className="flex items-center justify-between gap-2 bg-[var(--bg-canvas)] rounded-lg px-2.5 py-2 border border-[var(--border-hairline)] text-[11px]"
                >
                  <div className="truncate space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[var(--ink-primary)]">
                        {version.createdAt ? new Date(version.createdAt).toLocaleString('fa-IR') : version.id}
                      </span>
                      {version.source === 'legacy' && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-bold">
                          نسخه قدیمی
                        </span>
                      )}
                      {version.backupType === 'manual' && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent-ink)] font-bold">
                          دستی
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-[var(--ink-muted)]">
                      {version.recordCounts
                        ? `${version.recordCounts.sessions ?? 0} جلسه · ${version.recordCounts.mistakes ?? 0} لایتنر · ${version.recordCounts.exams ?? 0} آزمون · `
                        : ''}
                      {version.sizeBytes ? `${(version.sizeBytes / 1024).toFixed(0)} KB · ` : ''}
                      {version.checksum ? `چک‌سام: ${version.checksum}` : 'بدون چک‌سام ذخیره‌شده'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreCloudBackup(version)}
                    disabled={!!operation || cloudBackupBusy}
                    className="settings-restore-btn px-2.5 py-1 shrink-0 rounded-lg border border-[var(--border-strong)] text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    بازیابی امن
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-slate-400">
              {!cloudListError && (cloudBackupsLoading
                ? 'در حال دریافت فهرست نسخه‌های ابری…'
                : cloudGuest?'برای دیدن پشتیبان‌های ابری وارد حسابت شو.':'پشتیبان ابری برای این حساب پیدا نشد.')}
            </p>
          )}
        </div>

      </div>

      {/* Selective Data Wiping */}
      <details className="yar-details editorial-card settings-card p-5 space-y-4">
        <summary className="font-bold text-sm py-1">
          <span className="yar-summary-main"><ShieldCheck size={18} className="text-rose-500 shrink-0" /><span>حریم خصوصی و امنیت داده‌ها</span></span>
          <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
        </summary>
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
              setWipeTarget('sessions');
              setWipePassword('');
              setWipeError('');
            }}
            className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold cursor-pointer"
          >
            پاکسازی جلسات مطالعه
          </button>

          <button
            type="button"
            onClick={() => {
              setWipeTarget('exams');
              setWipePassword('');
              setWipeError('');
            }}
            className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold cursor-pointer"
          >
            پاکسازی کارنامه‌ها
          </button>

          <button
            type="button"
            onClick={() => {
              setWipeTarget('mistakes');
              setWipePassword('');
              setWipeError('');
            }}
            className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold cursor-pointer"
          >
            پاکسازی دفترچه اشتباهات
          </button>

          <button
            type="button"
            onClick={() => {
              setWipeTarget('plans');
              setWipePassword('');
              setWipeError('');
            }}
            className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold cursor-pointer"
          >
            پاکسازی برنامه‌های روزانه
          </button>
        </div>
      </details>

      {/* Password Verification Modal for Data Wipe */}
      {wipeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wipe-confirm-title"
          className="rn-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
        >
          <form
            ref={wipePanelRef}
            tabIndex={-1}
            onSubmit={handleConfirmPasswordWipe}
            className="rn-modal-panel w-full max-w-sm rounded-3xl yar-surface p-5 space-y-4 shadow-2xl border border-rose-500/30 text-right outline-none"
          >
            <div className="flex items-center gap-2 text-rose-600">
              <ShieldCheck className="w-5 h-5 shrink-0" />
              <h4 id="wipe-confirm-title" className="text-sm font-black">تایید رمز عبور برای پاکسازی</h4>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              برای پاکسازی بخش انتخاب‌شده، رمز عبور حساب کاربری خود را وارد کنید. اتصال به حساب برای تأیید الزامی است.
            </p>
            <input
              type="password"
              value={wipePassword}
              onChange={(e) => setWipePassword(e.target.value)}
              placeholder="رمز عبور حساب یا عبارت تایید..."
              autoFocus
              className="w-full h-10 px-3 rounded-xl yar-input text-xs font-mono"
            />
            {wipeError && (
              <p className="text-[11px] font-bold text-rose-600">{wipeError}</p>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setWipeTarget(null);
                  setWipePassword('');
                  setWipeError('');
                }}
                className="px-4 py-2 rounded-xl yar-inset text-xs font-bold text-[var(--ink-primary)] cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={isVerifyingWipe}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {isVerifyingWipe ? 'در حال بررسی...' : 'تایید و پاکسازی'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="text-[10px] text-[var(--ink-muted)] text-center tabular-nums space-y-1">
        <p>یادآوری‌ها هنگام اجرای برنامه فعال‌اند. ارسال مطمئن اعلان پس از بستن کامل برنامه به سرور پوش نیاز دارد.</p>
        <p>
          YarNew نسخه {APP_VERSION}
          <button type="button" className="p-3" onClick={() => window.dispatchEvent(new Event('yar-check-update'))}>بررسی نسخهٔ تازه</button>
          {getBuildTime() ? ` · زمان ساخت: ${new Date(getBuildTime()).toLocaleString('fa-IR')}` : ''}
        </p>
      </div>

      {operation && <div role="status" aria-busy="true" className="pointer-events-none sticky bottom-24 yar-surface p-3 rounded-xl text-sm">{operation}</div>}
      <ConfirmModal
        isOpen={dialogConfig.isOpen}
        title={dialogConfig.title}
        message={dialogConfig.message}
        confirmLabel={dialogConfig.confirmLabel}
        cancelLabel={dialogConfig.cancelLabel}
        isDestructive={dialogConfig.isDestructive}
        isAlertOnly={dialogConfig.isAlertOnly}
        onConfirm={dialogConfig.isAlertOnly ? dialogConfig.onConfirm : () => runOperation('در حال پردازش…',dialogConfig.onConfirm)}
        onCancel={dialogConfig.isAlertOnly ? dialogConfig.onConfirm : closeDialog}
      />
    </div>
  );
};
