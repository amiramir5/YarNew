import React, { useState, useEffect } from 'react';
import { useLiveTimerSeconds } from '../../lib/liveTimer';
import {
  Clock,
  Trophy,
  Users,
  Settings,
  Calendar,
  CheckCircle2,
  RefreshCw,
  Award,
  TrendingUp,
  Database,
  Radio,
  Copy,
  LogOut,
  UserPlus,
  ShieldCheck,
  AlertCircle,
  Key,
  Play,
  Pause,
  Check,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { AppSettings, Session } from '../../types';
import { faNum, fmtHM, fmtClock, fmtPercent, getWeekDays, studyDayKey, jalaliMonthKey, jalaliPartsFromIso, normalizeStudyDay } from '../../lib/jalali';
import {
  CoupleMemberState,
  getCoupleSettings,
  saveCoupleSettings,
  getStoredPartnerState,
  broadcastMyState,
  fetchRemotePartnerState,
  subscribeToPartnerRealtime,
  createPairRoom,
  joinPairRoom,
  leavePairRoom,
  fetchMyPairStatus,
} from '../../lib/coupleSync';
import { testSupabaseConnection } from '../../lib/supabase';
import { fetchPartnerSessions } from '../../lib/cloudSync';
import { getSubject } from '../../lib/constants';
import { Avatar3DBadge } from '../common/Avatar3DBadge';
import { CANONICAL_SUPABASE_SQL } from '../../lib/sqlSchema';
import { ConfirmModal } from '../common/ConfirmModal';
import { Avatar } from '../common/Avatar';
import { useAuth } from '../../hooks/useAuth';

interface CoupleViewProps {
  sessions: Session[];
  liveTimerSeconds: number;
  settings: AppSettings;
  onUpdateSettings: (settings: AppSettings) => void;
  activeTimerSubject?: string;
  isTimerRunning?: boolean;
  isTimerPaused?: boolean;
  onStartTimer?: () => void;
  onPauseTimer?: () => void;
  onResumeTimer?: () => void;
  onFinishTimer?: () => void;
}

export const CoupleView: React.FC<CoupleViewProps> = ({
  sessions,
  liveTimerSeconds: committedLiveTimerSeconds,
  settings,
  activeTimerSubject = 'bio',
  isTimerRunning = false,
  isTimerPaused = false,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onFinishTimer,
}) => {
  const storeLiveTimerSeconds = useLiveTimerSeconds();
  const liveTimerSeconds = isTimerRunning
    ? Math.max(committedLiveTimerSeconds || 0, storeLiveTimerSeconds)
    : committedLiveTimerSeconds || 0;
  const { email: authEmail, name: authName } = useAuth();
  const today = studyDayKey();
  const weekDays = getWeekDays(today);
  const coupleConfig = getCoupleSettings();

  const [activeTab, setActiveTab] = useState<'today' | 'weekly' | 'monthly' | 'settings'>('today');

  const [myRole, setMyRole] = useState<'husband' | 'wife'>(coupleConfig.myRole);
  const [myEmail, setMyEmail] = useState(coupleConfig.myEmail || '');
  const [partnerEmail, setPartnerEmail] = useState(coupleConfig.partnerEmail || '');
  const [myName, setMyName] = useState(coupleConfig.myName);
  const [partnerName, setPartnerName] = useState(coupleConfig.partnerName);
  const [pairCode, setPairCode] = useState(coupleConfig.pairCode);
  const [pairSavedSuccess, setPairSavedSuccess] = useState(false);
  const [sqlCopied, setSqlCopied] = useState(false);

  const [pairStatus, setPairStatus] = useState<any>(null);
  const [inviteInput, setInviteInput] = useState('');
  const [createdInviteCode, setCreatedInviteCode] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [pairActionError, setPairActionError] = useState<string | null>(null);
  const [isPairActionLoading, setIsPairActionLoading] = useState(false);

  const [partnerState, setPartnerState] = useState<CoupleMemberState>(() => getStoredPartnerState());
  const [partnerSessions, setPartnerSessions] = useState<Session[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [sbStatus, setSbStatus] = useState<string | null>(null);

  useEffect(() => {
    if (pairCode) {
      fetchPartnerSessions(pairCode, partnerEmail).then((res) => {
        if (res && res.length > 0) setPartnerSessions(res);
      });
    }
  }, [pairCode, partnerEmail]);

  useEffect(() => {
    fetchMyPairStatus().then((status) => {
      setPairStatus(status);
      if (status && status.inPair && status.pairCode) {
        setPairCode(status.pairCode);
        if (status.inviteCode) setCreatedInviteCode(status.inviteCode);
      }
    });
  }, []);

  useEffect(() => {
    const syncState = () => {
      const cur = getCoupleSettings();
      setMyRole(cur.myRole);
      setMyEmail(cur.myEmail || '');
      setPartnerEmail(cur.partnerEmail || '');
      setPairCode(cur.pairCode);
      setMyName(cur.myName);
      setPartnerName(cur.partnerName);
    };

    syncState();
    window.addEventListener('konkoor_profile_switched', syncState);

    const handleSyncError = (e: any) => {
      const msg = e?.detail?.message;
      if (msg) setPairActionError(msg);
    };
    window.addEventListener('ky_pair_sync_error', handleSyncError);

    return () => {
      window.removeEventListener('konkoor_profile_switched', syncState);
      window.removeEventListener('ky_pair_sync_error', handleSyncError);
    };
  }, []);

  const displayMyName = myName || authName || 'کاربر ۱';
  const genericNames = new Set(['کاربر ۱', 'کاربر ۲', 'پارتنر درسی', '']);
  const remotePartnerName = partnerState.name?.trim() || '';
  const displayPartnerName =
    !genericNames.has(remotePartnerName) && remotePartnerName !== displayMyName
      ? remotePartnerName
      : !genericNames.has(partnerName) && partnerName !== displayMyName
      ? partnerName
      : 'پارتنر درسی';

  const todaySessions = (sessions || []).filter((s) => s && !s.deleted_at && normalizeStudyDay(s.day) === today);
  const ownTodaySessionSeconds = todaySessions.reduce((sum, s) => sum + (s.seconds || 0), 0);
  const ownTodayTotalSeconds = ownTodaySessionSeconds + (liveTimerSeconds || 0);
  const ownTodayMinutes = Math.round(ownTodayTotalSeconds / 60);
  const ownTodayTests = todaySessions.reduce(
    (sum, s) => sum + (s.correct || 0) + (s.wrong || 0) + (s.blank || 0),
    0
  );

  useEffect(() => {
    let isMounted = true;
    const pollRemote = () => {
      fetchRemotePartnerState().then((remote) => {
        if (remote && isMounted) setPartnerState(remote);
      });
      if (pairCode) {
        fetchPartnerSessions(pairCode, partnerEmail).then((res) => {
          if (res && isMounted) setPartnerSessions(res);
        });
      }
    };

    pollRemote();
    const unsubscribe = subscribeToPartnerRealtime((incoming) => {
      if (isMounted) setPartnerState(incoming);
    });
    const pollInterval = pairCode ? window.setInterval(pollRemote, 15_000) : null;

    return () => {
      isMounted = false;
      unsubscribe();
      if (pollInterval) window.clearInterval(pollInterval);
    };
  }, [pairCode, myRole, partnerEmail]);

  useEffect(() => {
    const timer = setInterval(() => {
      setPartnerState((prev) => {
        if (!prev.isStudying) return prev;
        if (prev.lastHeartbeat && Date.now() - prev.lastHeartbeat > 120_000) {
          return { ...prev, isStudying: false, online: false };
        }
        return {
          ...prev,
          sessionElapsedSeconds: prev.sessionElapsedSeconds + 1,
          todaySeconds: prev.todaySeconds + 1,
        };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Broadcast live timer ticks + immediately persist when logged session totals change
  useEffect(() => {
    broadcastMyState({
      isStudying: isTimerRunning,
      online: true,
      subject: activeTimerSubject,
      subjectName: getSubject(activeTimerSubject).name,
      sessionElapsedSeconds: liveTimerSeconds,
      todaySeconds: ownTodayTotalSeconds,
      todayTests: ownTodayTests,
      studyDay: today,
    });
  }, [isTimerRunning, liveTimerSeconds, activeTimerSubject, ownTodayTotalSeconds, ownTodayTests, today]);

  useEffect(() => {
    if (!pairCode) return;
    broadcastMyState(
      {
        isStudying: isTimerRunning,
        online: true,
        subject: activeTimerSubject,
        subjectName: getSubject(activeTimerSubject).name,
        sessionElapsedSeconds: liveTimerSeconds,
        todaySeconds: ownTodayTotalSeconds,
        todayTests: ownTodayTests,
        studyDay: today,
      },
      { persistToDb: true }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownTodaySessionSeconds, ownTodayTests, pairCode]);

  const partnerTodaySessionList = (partnerSessions || []).filter((s) => s && !s.deleted_at && normalizeStudyDay(s.day) === today);
  const partnerLoggedTodaySeconds = partnerTodaySessionList.reduce((sum, s) => sum + (s.seconds || 0), 0);
  const partnerLiveTodaySeconds = Math.max(
    partnerState.studyDay===today ? partnerState.todaySeconds || 0 : 0,
    partnerLoggedTodaySeconds + (partnerState.studyDay===today && partnerState.isStudying ? partnerState.sessionElapsedSeconds || 0 : 0)
  );
  const partnerTodayMinutes = Math.round(partnerLiveTodaySeconds / 60);
  const partnerTodayTests = Math.max(
    partnerState.studyDay===today ? partnerState.todayTests || 0 : 0,
    partnerTodaySessionList.reduce((sum, s) => sum + (s.correct || 0) + (s.wrong || 0) + (s.blank || 0), 0)
  );
  const diffMinutes = ownTodayMinutes - partnerTodayMinutes;
  const isAhead = diffMinutes >= 0;

  const handleCreateRoom = async () => {
    setIsPairActionLoading(true);
    setPairActionError(null);
    const res = await createPairRoom();
    setIsPairActionLoading(false);
    if (!res.ok) {
      setPairActionError(res.error || 'خطا در ایجاد اتاق');
    } else if (res.data) {
      setPairCode(res.data.pair_code);
      setCreatedInviteCode(res.data.invite_code);
      setPairStatus({
        inPair: true,
        pairCode: res.data.pair_code,
        role: res.data.role,
        inviteCode: res.data.invite_code,
        memberCount: 1,
      });
      await broadcastMyState(
        {
          online: true,
          isStudying: isTimerRunning,
          subject: activeTimerSubject,
          subjectName: getSubject(activeTimerSubject).name,
          sessionElapsedSeconds: liveTimerSeconds,
          todaySeconds: ownTodayTotalSeconds,
          todayTests: ownTodayTests,
          studyDay: today,
        },
        { persistToDb: true }
      );
      fetchRemotePartnerState().then((remote) => {
        if (remote) setPartnerState(remote);
      });
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteInput.trim()) return;
    setIsPairActionLoading(true);
    setPairActionError(null);
    const res = await joinPairRoom(inviteInput.trim());
    setIsPairActionLoading(false);
    if (!res.ok) {
      setPairActionError(res.error || 'کد دعوت نامعتبر یا منقضی شده است.');
    } else if (res.data) {
      setPairCode(res.data.pair_code);
      setInviteInput('');
      const status = await fetchMyPairStatus();
      setPairStatus(status);
      await broadcastMyState(
        {
          online: true,
          isStudying: isTimerRunning,
          subject: activeTimerSubject,
          subjectName: getSubject(activeTimerSubject).name,
          sessionElapsedSeconds: liveTimerSeconds,
          todaySeconds: ownTodayTotalSeconds,
          todayTests: ownTodayTests,
          studyDay: today,
        },
        { persistToDb: true }
      );
      fetchRemotePartnerState().then((remote) => {
        if (remote) setPartnerState(remote);
      });
    }
  };

  const handleLeaveRoom = () => setConfirmLeaveOpen(true);

  const handleExecuteLeave = async () => {
    setConfirmLeaveOpen(false);
    setIsPairActionLoading(true);
    await leavePairRoom();
    setPairCode('');
    setCreatedInviteCode(null);
    setPairStatus({ inPair: false });
    setPartnerSessions([]);
    setIsPairActionLoading(false);
  };

  const handleSavePairSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedEmail = (authEmail || myEmail || '').trim();
    const cleanMyName = myName.trim() || authName || (myRole === 'husband' ? 'کاربر ۱' : 'کاربر ۲');
    const cleanPairCode = pairCode.trim();

    saveCoupleSettings({
      myRole,
      pairCode: cleanPairCode,
      myName: cleanMyName,
      myEmail: resolvedEmail,
    });
    setPairSavedSuccess(true);
    setTimeout(() => setPairSavedSuccess(false), 2500);

    await broadcastMyState(
      {
        online: true,
        isStudying: isTimerRunning,
        subject: activeTimerSubject,
        subjectName: getSubject(activeTimerSubject).name,
        sessionElapsedSeconds: liveTimerSeconds,
        todaySeconds: ownTodayTotalSeconds,
        todayTests: ownTodayTests,
        studyDay: today,
      },
      { persistToDb: true }
    );

    fetchRemotePartnerState().then((remote) => {
      if (remote) setPartnerState(remote);
    });
    if (cleanPairCode) {
      fetchPartnerSessions(cleanPairCode, partnerEmail).then((res) => {
        if (res) setPartnerSessions(res);
      });
    }
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    setSbStatus('در حال اتصال و همگام‌سازی…');
    const res = await testSupabaseConnection();
    const remote = await fetchRemotePartnerState();
    if (pairCode) {
      const pSessions = await fetchPartnerSessions(pairCode, partnerEmail);
      if (pSessions) setPartnerSessions(pSessions);
    }
    if (remote) {
      setPartnerState(remote);
      setSbStatus('همگام‌سازی داده‌های زنده انجام شد.');
    } else {
      setSbStatus(res.message);
    }
    setTimeout(() => setIsSyncing(false), 600);
  };

  const weeklyData = weekDays.map((wd) => {
    const daySessions = (sessions || []).filter((s) => s && !s.deleted_at && normalizeStudyDay(s.day) === wd.iso);
    const daySecs = daySessions.reduce((sum, s) => sum + (s.seconds || 0), 0);
    const isToday = wd.iso === today;
    const myMins = Math.round((daySecs + (isToday ? liveTimerSeconds : 0)) / 60);

    const pDaySessions = (partnerSessions || []).filter((s) => s && !s.deleted_at && normalizeStudyDay(s.day) === wd.iso);
    const pDaySecs = pDaySessions.reduce((sum, s) => sum + (s.seconds || 0), 0);
    const partnerMins = isToday
      ? Math.max(partnerTodayMinutes, Math.round(pDaySecs / 60))
      : Math.round(pDaySecs / 60);

    return {
      day: wd.weekdayName,
      [displayMyName]: myMins,
      [displayPartnerName]: partnerMins,
    };
  });

  const totalWeekMyMinutes = weeklyData.reduce((sum, d) => sum + (Number(d[displayMyName]) || 0), 0);
  const totalWeekPartnerMinutes = weeklyData.reduce((sum, d) => sum + (Number(d[displayPartnerName]) || 0), 0);
  const weekWinner = totalWeekMyMinutes >= totalWeekPartnerMinutes ? displayMyName : displayPartnerName;

  const curJalaliMonthKey = jalaliMonthKey(today);
  const curJalaliParts = jalaliPartsFromIso(today) || [1405, 1, 1];
  const passedDaysInMonth = Math.max(1, curJalaliParts[2]);
  const myMonthTotalMinutes = Math.round(
    ((sessions || [])
      .filter((s) => !s.deleted_at && jalaliMonthKey(normalizeStudyDay(s.day)) === curJalaliMonthKey)
      .reduce((sum, s) => sum + (s.seconds || 0), 0) +
      liveTimerSeconds) /
      60
  );
  const partnerMonthTotalMinutes =
    Math.round(
      (partnerSessions || [])
        .filter((s) => !s.deleted_at && jalaliMonthKey(normalizeStudyDay(s.day)) === curJalaliMonthKey && normalizeStudyDay(s.day) !== today)
        .reduce((sum, s) => sum + (s.seconds || 0), 0) / 60
    ) + partnerTodayMinutes;

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
      <section className="duo-pressure rounded-2xl p-4 border border-[var(--border-hairline)] relative overflow-hidden" style={{'--duo-fill':`${Math.min(100,Math.abs(diffMinutes)/360*100)}%`} as React.CSSProperties} data-behind={!isAhead}>
        <div className="duo-pressure-wave" aria-hidden="true"/>
        <div className="relative z-10 flex flex-wrap justify-between gap-3 text-xs"><strong>{Math.abs(diffMinutes)>=360 ? (isAhead?'موجِ پیشتازی تو':'موجِ پارتنرت به این‌سو رسیده') : 'رقابتِ امروز'}</strong><span>{faNum(Math.abs(diffMinutes))} دقیقه {isAhead?'جلوتر':'عقب‌تر'}</span></div><p className="relative z-10 mt-2 text-xs text-[var(--ink-secondary)]">هر روز از نو شروع می‌شود؛ یک پارت کوتاه هم فاصله را کمتر می‌کند. آمار و کنترل‌ها همیشه در دسترس‌اند.</p>
      </section>
      {/* Periwinkle-Lavender Shared Study Hero (Matching Reference Screen 7) */}
      <div className="hero-periwinkle rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="flex -space-x-3 space-x-reverse shrink-0">
            <Avatar name={displayMyName} avatarId={settings.avatarId} size="lg" className="relative z-10" />
            <Avatar name={displayPartnerName} avatarId={partnerState.avatar as AppSettings['avatarId']} variant="partner" size="lg" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black text-[var(--ink-primary)] truncate">
                فضای مطالعه اشتراکی
              </h1>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                <Radio className="w-3 h-3 animate-pulse" />
                <span>آنلاین</span>
              </span>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] mt-1">
              همراهی زنده با پارتنر درسی، مقایسه روزانه و روند هفتگی
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleManualSync}
          disabled={isSyncing}
          className="h-9 px-3.5 rounded-xl bg-white/90 dark:bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[var(--accent-ink)] ${isSyncing ? 'animate-spin' : ''}`} />
          <span>همگام‌سازی</span>
        </button>
      </div>

      {/* Segmented Tabs */}
      <div className="p-1 rounded-2xl bg-[#F0EFEA] dark:bg-[var(--bg-surface)] border border-[var(--border-hairline)] grid grid-cols-4 gap-1 text-[11px] sm:text-xs font-bold">
        {[
          { id: 'today' as const, label: 'امروز', icon: Clock },
          { id: 'weekly' as const, label: 'هفتگی', icon: Calendar },
          { id: 'monthly' as const, label: 'ماهانه', icon: TrendingUp },
          { id: 'settings' as const, label: 'اتاق', icon: Settings },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-2 px-1.5 rounded-xl transition-all flex items-center justify-center gap-1 cursor-pointer ${
                active
                  ? 'bg-white dark:bg-[#1E2942] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: TODAY LIVE */}
      {activeTab === 'today' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {!pairCode && (
            <div className="editorial-card p-4 bg-amber-500/8 border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 text-amber-800 dark:text-amber-200">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                <div>
                  <p className="font-extrabold">اتاق مطالعه اشتراکی هنوز متصل نشده است</p>
                  <p className="text-[11px] opacity-80 mt-0.5">
                    برای مشاهده زنده تایمر پارتنر درسی، یک اتاق بسازید یا با کد دعوت ملحق شوید.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="h-9 px-3.5 rounded-xl neu-btn-primary font-bold shrink-0 cursor-pointer self-start sm:self-auto"
              >
                ساخت یا پیوستن
              </button>
            </div>
          )}

          {/* Status Banner */}
          <div className="editorial-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[var(--accent)]/10 dark:bg-[#5B8AF5]/15 text-[var(--accent-ink)] flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
                  وضعیت رقابت امروز
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  {diffMinutes === 0
                    ? 'هر دو نفر در وضعیت مطالعه همگام هستید.'
                    : isAhead
                    ? `شما ${faNum(Math.abs(diffMinutes))} دقیقه جلوتر هستید.`
                    : `${displayPartnerName} ${faNum(Math.abs(diffMinutes))} دقیقه جلوتر است.`}
                </p>
              </div>
            </div>

            <span className="text-xs font-black px-3 py-1.5 rounded-full editorial-card-subtle text-[var(--accent-ink)] shrink-0 self-start sm:self-auto tabular-nums">
              اختلاف: {faNum(Math.abs(diffMinutes))} دقیقه
            </span>
          </div>

          {/* Dual Live Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* My Card */}
            <div className="editorial-card p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={displayMyName} avatarId={settings.avatarId} size="md" />
                  <div className="min-w-0">
                    <span className="font-extrabold text-sm text-[var(--ink-primary)] block truncate">
                      {displayMyName}
                    </span>
                    <span className="text-[11px] text-[var(--ink-muted)] block truncate">
                      {isTimerRunning ? 'در حال مطالعه' : 'آماده پارت'}
                    </span>
                  </div>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
                    isTimerRunning
                      ? 'bg-[var(--accent)]/12 text-[var(--accent-ink)] dark:bg-[#5B8AF5]/20 dark:text-[#93B4FF]'
                      : 'bg-[var(--bg-subtle)] text-[#767C86]'
                  }`}
                >
                  {isTimerRunning ? 'مطالعه فعال' : 'توقف'}
                </span>
              </div>

              <div className="p-4 rounded-2xl editorial-card-subtle text-center space-y-2">
                <span className="text-[11px] font-bold text-[var(--ink-muted)] block">
                  مطالعه امروز شما
                </span>
                <div className="text-3xl font-black font-mono text-[var(--accent-ink)] tabular-nums" dir="ltr">
                  {fmtHM(ownTodayMinutes)}
                </div>

                {/* Live Online Stopwatch */}
                <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2">
                  <div className="text-right">
                    <span className="text-[10px] text-[var(--ink-muted)] block">
                      {isTimerRunning ? `تایمر زنده (${getSubject(activeTimerSubject).name})` : isTimerPaused ? 'تایمر متوقف‌شده' : 'زمان‌سنج زنده'}
                    </span>
                    <span className="font-mono font-black text-sm text-[var(--ink-primary)] tabular-nums" dir="ltr">
                      {fmtClock(liveTimerSeconds)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!isTimerRunning ? (
                      <button
                        type="button"
                        onClick={() => (isTimerPaused ? onResumeTimer?.() : onStartTimer?.())}
                        className="h-8 px-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on-solid)] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>{isTimerPaused ? 'ادامه' : 'شروع زنده'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onPauseTimer?.()}
                        className="h-8 px-3 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Pause className="w-3 h-3" />
                        <span>مکث</span>
                      </button>
                    )}
                    {liveTimerSeconds > 0 && (
                      <button
                        type="button"
                        onClick={() => onFinishTimer?.()}
                        className="h-8 px-2.5 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        title="ثبت پارت"
                      >
                        <Check className="w-3 h-3" />
                        <span>ثبت</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-center">
                <div className="p-2.5 rounded-xl editorial-card-subtle">
                  <span className="text-[10.5px] text-[#767C86] block">تست‌های امروز</span>
                  <span className="text-base font-black text-[var(--ink-primary)] font-mono tabular-nums">
                    {faNum(ownTodayTests)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl editorial-card-subtle">
                  <span className="text-[10.5px] text-[#767C86] block">پارت‌ها</span>
                  <span className="text-base font-black text-[var(--ink-primary)] font-mono tabular-nums">
                    {faNum(todaySessions.length)}
                  </span>
                </div>
              </div>
            </div>

            {/* Partner Card */}
            <div className="editorial-card p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar name={displayPartnerName} avatarId={partnerState.avatar as AppSettings['avatarId']} variant="partner" size="md" />
                  <div className="min-w-0">
                    <span className="font-extrabold text-sm text-[var(--ink-primary)] block truncate">
                      {displayPartnerName}
                    </span>
                    <span className="text-[11px] text-[var(--ink-muted)] block truncate">
                      {partnerState.isStudying
                        ? partnerState.online
                          ? `در حال مطالعه ${partnerState.subjectName}`
                          : `پس‌زمینه: ${partnerState.subjectName}`
                        : 'آماده پارت'}
                    </span>
                  </div>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
                    partnerState.isStudying
                      ? 'bg-[#0F9D68]/12 text-[#0F9D68] dark:bg-[#22C58B]/15 dark:text-[#22C58B]'
                      : 'bg-[var(--bg-subtle)] text-[#767C86]'
                  }`}
                >
                  {partnerState.isStudying ? 'مطالعه زنده' : 'استراحت'}
                </span>
              </div>

              <div className="p-4 rounded-2xl editorial-card-subtle text-center space-y-2">
                <span className="text-[11px] font-bold text-[var(--ink-muted)] block">
                  مطالعه امروز {displayPartnerName}
                </span>
                <div className="text-3xl font-black font-mono text-[#0F9D68] dark:text-[#22C58B] tabular-nums" dir="ltr">
                  {fmtHM(partnerTodayMinutes)}
                </div>
                <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between text-[11px]">
                  <span className="text-[var(--ink-muted)]">
                    {partnerState.isStudying ? `در حال مطالعه ${partnerState.subjectName}` : 'زمان‌سنج پارتنر'}
                  </span>
                  <span className="font-mono font-black text-sm text-[#0F9D68] dark:text-[#22C58B] tabular-nums" dir="ltr">
                    {partnerState.isStudying ? fmtClock(partnerState.sessionElapsedSeconds) : '۰۰:۰۰:۰۰'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-center">
                <div className="p-2.5 rounded-xl editorial-card-subtle">
                  <span className="text-[10.5px] text-[#767C86] block">تست‌های امروز</span>
                  <span className="text-base font-black text-[var(--ink-primary)] font-mono tabular-nums">
                    {faNum(partnerTodayTests)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl editorial-card-subtle">
                  <span className="text-[10.5px] text-[#767C86] block">وضعیت اتصال</span>
                  <span className="text-xs font-bold text-[var(--ink-primary)]">
                    {partnerState.online ? 'متصل' : 'آفلاین'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Ratio Bar */}
          <div className="editorial-card p-4 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs font-bold gap-1">
              <span className="text-[var(--ink-secondary)]">
                نسبت امروز: {displayMyName} ({fmtPercent((ownTodayMinutes / Math.max(1, ownTodayMinutes + partnerTodayMinutes)) * 100)}) به {displayPartnerName} ({fmtPercent((partnerTodayMinutes / Math.max(1, ownTodayMinutes + partnerTodayMinutes)) * 100)})
              </span>
              <span className="text-[var(--accent-ink)] font-mono tabular-nums">
                مجموع: {fmtHM(ownTodayMinutes + partnerTodayMinutes)}
              </span>
            </div>

            <div className="w-full h-3 rounded-full bg-[var(--bg-subtle)] p-0.5 flex gap-0.5 overflow-hidden">
              <div
                className="bg-[var(--accent)] h-full rounded-full transition-all duration-300"
                style={{ width: `${(ownTodayMinutes / Math.max(1, ownTodayMinutes + partnerTodayMinutes)) * 100}%` }}
              />
              <div
                className="bg-[#0F9D68] dark:bg-[#22C58B] h-full rounded-full transition-all duration-300"
                style={{ width: `${(partnerTodayMinutes / Math.max(1, ownTodayMinutes + partnerTodayMinutes)) * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: WEEKLY */}
      {activeTab === 'weekly' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="editorial-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--accent)] text-white flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-black text-[var(--ink-primary)]">
                  برتر هفته: {weekWinner}
                </h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  شما: {fmtHM(totalWeekMyMinutes)} · پارتنر درسی: {fmtHM(totalWeekPartnerMinutes)}
                </p>
              </div>
            </div>
            <span className="text-xs font-bold px-3 py-1.5 rounded-xl editorial-card-subtle text-[var(--accent-ink)] self-start sm:self-auto">
              مجموع مشترک: {fmtHM(totalWeekMyMinutes + totalWeekPartnerMinutes)}
            </span>
          </div>

          <div className="editorial-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-[var(--border-hairline)] gap-2">
              <h3 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
                نمودار شانه به شانه هفته
              </h3>
              <div className="flex items-center gap-4 text-xs font-bold">
                <span className="flex items-center gap-1.5 text-[var(--accent-ink)]">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[var(--accent)]" />
                  <span>{displayMyName}</span>
                </span>
                <span className="flex items-center gap-1.5 text-[#0F9D68] dark:text-[#22C58B]">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#0F9D68]" />
                  <span>{displayPartnerName}</span>
                </span>
              </div>
            </div>

            <div className="w-full h-64 pt-2" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.12} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#767C86' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#767C86' }} axisLine={false} tickLine={false} tickFormatter={(val) => `${val}د`} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload as any;
                        return (
                          <div dir="rtl" className="bg-[#191B1F] text-[#F3F4F6] text-xs p-3 rounded-xl shadow-lg border border-white/10 space-y-1">
                            <span className="font-bold block text-[#93B4FF]">{data.day}</span>
                            <div className="flex justify-between gap-4">
                              <span>{displayMyName}:</span>
                              <span className="font-mono font-bold">{fmtHM(data[displayMyName])}</span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span>{displayPartnerName}:</span>
                              <span className="font-mono font-bold">{fmtHM(data[displayPartnerName])}</span>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey={displayMyName} fill="#2557D6" radius={[5, 5, 0, 0]} maxBarSize={26} />
                  <Bar dataKey={displayPartnerName} fill="#0F9D68" radius={[5, 5, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MONTHLY */}
      {activeTab === 'monthly' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 animate-in fade-in duration-150">
          <div className="editorial-card p-5 text-center space-y-1.5">
            <span className="text-xs font-bold text-[#767C86] block">میانگین روزانه من در ماه</span>
            <div className="text-2xl font-black font-mono text-[var(--accent-ink)] tabular-nums">
              {fmtHM(Math.round(myMonthTotalMinutes / passedDaysInMonth))}
            </div>
            <span className="text-[11px] text-[#767C86] block">کل ماه: {fmtHM(myMonthTotalMinutes)}</span>
          </div>

          <div className="editorial-card p-5 text-center space-y-1.5">
            <span className="text-xs font-bold text-[#767C86] block">میانگین روزانه پارتنر درسی</span>
            <div className="text-2xl font-black font-mono text-[#0F9D68] dark:text-[#22C58B] tabular-nums">
              {fmtHM(Math.round(partnerMonthTotalMinutes / passedDaysInMonth))}
            </div>
            <span className="text-[11px] text-[#767C86] block">کل ماه: {fmtHM(partnerMonthTotalMinutes)}</span>
          </div>

          <div className="editorial-card p-5 text-center space-y-1.5">
            <span className="text-xs font-bold text-[#767C86] block">تست‌های امروز دو نفر</span>
            <div className="text-2xl font-black font-mono text-[var(--ink-primary)] tabular-nums">
              {faNum(ownTodayTests + partnerState.todayTests)}
            </div>
            <span className="text-[11px] text-[#767C86] block">مجموع مشترک</span>
          </div>
        </div>
      )}

      {/* TAB 4: SETTINGS */}
      {activeTab === 'settings' && (
        <div className="space-y-4 max-w-xl animate-in fade-in duration-150">
          <div className="editorial-card p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--accent-ink)]" />
                <h2 className="text-sm font-extrabold text-[var(--ink-primary)]">
                  مدیریت اتاق دونفره
                </h2>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                  pairCode ? 'bg-[#0F9D68]/12 text-[#0F9D68]' : 'bg-amber-500/12 text-amber-600'
                }`}
              >
                {pairCode ? 'متصل' : 'غیرمتصل'}
              </span>
            </div>

            {pairActionError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold">
                {pairActionError}
              </div>
            )}

            {pairCode ? (
              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-xl editorial-card-subtle space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[#767C86] font-bold">شناسه اتاق:</span>
                    <span className="font-mono font-extrabold text-[var(--accent-ink)]">{pairCode}</span>
                  </div>

                  {(createdInviteCode || (pairStatus?.inviteCode && pairStatus?.memberCount === 1)) && (
                    <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[var(--ink-primary)]">
                          کد دعوت پارتنر درسی:
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(createdInviteCode || pairStatus?.inviteCode || '');
                            setInviteCopied(true);
                            setTimeout(() => setInviteCopied(false), 2500);
                          }}
                          className="px-2.5 py-1 rounded-lg neu-btn-primary text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{inviteCopied ? 'کپی شد!' : 'کپی'}</span>
                        </button>
                      </div>
                      <div className="font-mono text-center text-base font-black tracking-widest text-[var(--accent-ink)] py-1 select-all">
                        {createdInviteCode || pairStatus?.inviteCode}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleLeaveRoom}
                  disabled={isPairActionLoading}
                  className="h-9 px-4 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>خروج از اتاق</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-4 rounded-xl editorial-card-subtle flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 font-extrabold text-[var(--ink-primary)]">
                      <UserPlus className="w-4 h-4 text-[var(--accent-ink)]" />
                      <span>ساخت اتاق جدید</span>
                    </div>
                    <p className="text-[11px] text-[#767C86] mt-1">
                      کد دعوت را برای پارتنر درسی‌تان ارسال کنید.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCreateRoom}
                    disabled={isPairActionLoading}
                    className="w-full h-9 rounded-xl neu-btn-primary font-bold cursor-pointer disabled:opacity-50"
                  >
                    {isPairActionLoading ? 'در حال ساخت…' : 'ایجاد اتاق'}
                  </button>
                </div>

                <form onSubmit={handleJoinRoom} className="p-4 rounded-xl editorial-card-subtle flex flex-col justify-between gap-2.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-[var(--ink-primary)]">
                    <Key className="w-4 h-4 text-[var(--accent-ink)]" />
                    <span>پیوستن با کد دعوت</span>
                  </div>
                  <input
                    type="text"
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                    placeholder="INV-A1B2C3D4"
                    className="w-full h-9 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] font-mono uppercase text-center font-bold"
                    dir="ltr"
                  />
                  <button
                    type="submit"
                    disabled={isPairActionLoading || !inviteInput.trim()}
                    className="w-full h-9 rounded-xl neu-btn-primary font-bold cursor-pointer disabled:opacity-50"
                  >
                    پیوستن
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Profile Name (Partner sets their own name) */}
          <div className="editorial-card p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--ink-primary)]">
                  نام نمایشی من در اتاق
                </h3>
                <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                  نام شما به صورت خودکار برای پارتنر نمایش داده می‌شود و پارتنر هم نام خودش را انتخاب می‌کند.
                </p>
              </div>
              {authEmail && (
                <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] font-bold" dir="ltr">
                  {authEmail}
                </span>
              )}
            </div>
            <form onSubmit={handleSavePairSettings} className="space-y-3 text-xs">
              <input
                type="text"
                value={myName}
                placeholder="نام نمایشی من (مثلاً: علی یا سارا)"
                onChange={(e) => setMyName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-bold focus:outline-none focus:border-[var(--accent)]"
              />
              <div className="flex items-center gap-3">
                <button type="submit" className="h-10 px-5 rounded-xl neu-btn-primary font-bold cursor-pointer">
                  ذخیره نام من
                </button>
                {pairSavedSuccess && (
                  <span className="text-[#0F9D68] font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>ذخیره شد</span>
                  </span>
                )}
              </div>
            </form>
          </div>

          {/* Supabase SQL */}
          <div className="editorial-card p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold">
                <Database className="w-4 h-4 text-[var(--accent-ink)]" />
                <span>وضعیت پایگاه‌داده ابری</span>
              </div>
              <button type="button" onClick={handleManualSync} className="text-[var(--accent-ink)] font-bold cursor-pointer">
                تست اتصال
              </button>
            </div>
            {sbStatus && <p className="text-[11px] text-[var(--accent-ink)]">{sbStatus}</p>}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(CANONICAL_SUPABASE_SQL);
                  setSqlCopied(true);
                  setTimeout(() => setSqlCopied(false), 3000);
                }}
                className="h-9 px-3.5 rounded-xl neu-btn-primary font-bold cursor-pointer"
              >
                {sqlCopied ? 'کپی شد!' : 'کپی اسکریپت SQL'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([CANONICAL_SUPABASE_SQL], { type: 'text/plain;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'supabase_schema.sql';
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
                className="h-9 px-3.5 rounded-xl neu-btn-secondary font-bold cursor-pointer"
              >
                دانلود SQL
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmLeaveOpen}
        title="خروج از اتاق اشتراکی"
        message="آیا مطمئن هستید که می‌خواهید از اتاق مطالعه اشتراکی خارج شوید؟"
        confirmLabel="بله، خارج شو"
        cancelLabel="انصراف"
        isDestructive={true}
        onConfirm={handleExecuteLeave}
        onCancel={() => setConfirmLeaveOpen(false)}
      />
    </div>
  );
};
