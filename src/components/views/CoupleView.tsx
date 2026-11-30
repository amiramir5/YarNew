import React, { useState, useEffect } from 'react';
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
import { faNum, fmtHM, fmtPercent, getWeekDays, studyDayKey, jalaliMonthKey, jalaliPartsFromIso } from '../../lib/jalali';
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
import sharedStudyImg from '../../assets/illustrations/shared-study.jpg';

interface CoupleViewProps {
  sessions: Session[];
  liveTimerSeconds: number;
  settings: AppSettings;
  onUpdateSettings: (settings: AppSettings) => void;
  activeTimerSubject?: string;
  isTimerRunning?: boolean;
}

export const CoupleView: React.FC<CoupleViewProps> = ({
  sessions,
  liveTimerSeconds,
  activeTimerSubject = 'bio',
  isTimerRunning = false,
}) => {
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

  const displayMyName = myName || 'کاربر ۱';
  const displayPartnerName =
    partnerName && partnerName !== displayMyName ? partnerName : 'پارتنر درسی';

  const todaySessions = (sessions || []).filter((s) => s && !s.deleted_at && s.day === today);
  const ownTodaySessionSeconds = todaySessions.reduce((sum, s) => sum + (s.seconds || 0), 0);
  const ownTodayTotalSeconds = ownTodaySessionSeconds + (liveTimerSeconds || 0);
  const ownTodayMinutes = Math.round(ownTodayTotalSeconds / 60);
  const ownTodayTests = todaySessions.reduce(
    (sum, s) => sum + (s.correct || 0) + (s.wrong || 0) + (s.blank || 0),
    0
  );

  useEffect(() => {
    let isMounted = true;
    fetchRemotePartnerState().then((remote) => {
      if (remote && isMounted) setPartnerState(remote);
    });
    const unsubscribe = subscribeToPartnerRealtime((incoming) => {
      if (isMounted) setPartnerState(incoming);
    });
    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [pairCode, myRole]);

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

  useEffect(() => {
    broadcastMyState({
      isStudying: isTimerRunning,
      subject: activeTimerSubject,
      subjectName: getSubject(activeTimerSubject).name,
      sessionElapsedSeconds: liveTimerSeconds,
      todaySeconds: ownTodayTotalSeconds,
      todayTests: ownTodayTests,
    });
  }, [isTimerRunning, liveTimerSeconds, activeTimerSubject, ownTodayTotalSeconds, ownTodayTests]);

  const partnerTodayMinutes = Math.round(partnerState.todaySeconds / 60);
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

  const handleSavePairSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMyEmail = myEmail.trim();
    const cleanPartnerEmail = partnerEmail.trim();
    const cleanMyName = myName.trim() || (myRole === 'husband' ? 'کاربر ۱' : 'کاربر ۲');
    const cleanPartnerName = partnerName.trim() || (myRole === 'husband' ? 'کاربر ۲' : 'کاربر ۱');
    const cleanPairCode = pairCode.trim();

    saveCoupleSettings({
      myRole,
      pairCode: cleanPairCode,
      myName: cleanMyName,
      partnerName: cleanPartnerName,
      myEmail: cleanMyEmail,
      partnerEmail: cleanPartnerEmail,
    });
    setPairSavedSuccess(true);
    setTimeout(() => setPairSavedSuccess(false), 2500);

    fetchRemotePartnerState().then((remote) => {
      if (remote) setPartnerState(remote);
    });
    if (cleanPairCode) {
      fetchPartnerSessions(cleanPairCode, cleanPartnerEmail).then((res) => {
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
    const daySessions = (sessions || []).filter((s) => s && !s.deleted_at && s.day === wd.iso);
    const daySecs = daySessions.reduce((sum, s) => sum + (s.seconds || 0), 0);
    const isToday = wd.iso === today;
    const myMins = Math.round((daySecs + (isToday ? liveTimerSeconds : 0)) / 60);

    const pDaySessions = (partnerSessions || []).filter((s) => s && !s.deleted_at && s.day === wd.iso);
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
      .filter((s) => !s.deleted_at && jalaliMonthKey(s.day) === curJalaliMonthKey)
      .reduce((sum, s) => sum + (s.seconds || 0), 0) +
      liveTimerSeconds) /
      60
  );
  const partnerMonthTotalMinutes =
    Math.round(
      (partnerSessions || [])
        .filter((s) => !s.deleted_at && jalaliMonthKey(s.day) === curJalaliMonthKey && s.day !== today)
        .reduce((sum, s) => sum + (s.seconds || 0), 0) / 60
    ) + partnerTodayMinutes;

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
      {/* Periwinkle-Lavender Shared Study Hero (Matching Reference Screen 7) */}
      <div className="hero-periwinkle rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-[#2563EB]/20 bg-white/80 dark:bg-[#131C31]/80 shrink-0 shadow-xs">
            <img
              src={sharedStudyImg}
              alt="فضای مطالعه اشتراکی"
              className="w-full h-full object-cover dark:brightness-95"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black text-[#0F172A] dark:text-[#F8FAFC] truncate">
                فضای مطالعه اشتراکی
              </h1>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                <Radio className="w-3 h-3 animate-pulse" />
                <span>آنلاین</span>
              </span>
            </div>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-1">
              همراهی زنده با پارتنر درسی، مقایسه روزانه و روند هفتگی
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleManualSync}
          disabled={isSyncing}
          className="h-9 px-3.5 rounded-xl bg-white/90 dark:bg-[#131C31] border border-[var(--border-hairline)] text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA] ${isSyncing ? 'animate-spin' : ''}`} />
          <span>همگام‌سازی</span>
        </button>
      </div>

      {/* Segmented Tabs */}
      <div className="p-1 rounded-2xl bg-[#F0EFEA] dark:bg-[#131C31] border border-[var(--border-hairline)] grid grid-cols-4 gap-1 text-[11px] sm:text-xs font-bold">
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
                  ? 'bg-white dark:bg-[#1E2942] text-[#0F172A] dark:text-[#F8FAFC] shadow-xs'
                  : 'text-[#64748B] dark:text-[#94A3B8]'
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
              <div className="w-10 h-10 rounded-xl bg-[#2557D6]/10 dark:bg-[#5B8AF5]/15 text-[#2557D6] dark:text-[#5B8AF5] flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
                  وضعیت رقابت امروز
                </h2>
                <p className="text-xs text-[#767C86] dark:text-[#8E95A2] mt-0.5">
                  {diffMinutes === 0
                    ? 'هر دو نفر در وضعیت مطالعه همگام هستید.'
                    : isAhead
                    ? `شما ${faNum(Math.abs(diffMinutes))} دقیقه جلوتر هستید.`
                    : `${displayPartnerName} ${faNum(Math.abs(diffMinutes))} دقیقه جلوتر است.`}
                </p>
              </div>
            </div>

            <span className="text-xs font-black px-3 py-1.5 rounded-full editorial-card-subtle text-[#2557D6] dark:text-[#5B8AF5] shrink-0 self-start sm:self-auto tabular-nums">
              اختلاف: {faNum(Math.abs(diffMinutes))} دقیقه
            </span>
          </div>

          {/* Dual Live Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* My Card */}
            <div className="editorial-card p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar3DBadge role={myRole} size="md" isStudying={isTimerRunning} />
                  <div className="min-w-0">
                    <span className="font-extrabold text-sm text-[#141619] dark:text-[#F3F4F6] block truncate">
                      {displayMyName}
                    </span>
                    <span className="text-[11px] text-[#767C86] dark:text-[#8E95A2] block truncate">
                      {isTimerRunning ? 'در حال مطالعه' : 'آماده پارت'}
                    </span>
                  </div>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
                    isTimerRunning
                      ? 'bg-[#2557D6]/12 text-[#2557D6] dark:bg-[#5B8AF5]/20 dark:text-[#93B4FF]'
                      : 'bg-[#F0EFEA] dark:bg-[#202328] text-[#767C86]'
                  }`}
                >
                  {isTimerRunning ? 'مطالعه فعال' : 'توقف'}
                </span>
              </div>

              <div className="p-4 rounded-2xl editorial-card-subtle text-center space-y-1">
                <span className="text-[11px] font-bold text-[#767C86] dark:text-[#8E95A2] block">
                  مطالعه امروز شما
                </span>
                <div className="text-3xl font-black font-mono text-[#2557D6] dark:text-[#5B8AF5] tabular-nums" dir="ltr">
                  {fmtHM(ownTodayMinutes)}
                </div>
                {isTimerRunning && (
                  <span className="text-[11px] font-bold text-[#4B515A] dark:text-[#B4BAC4] block">
                    {getSubject(activeTimerSubject).name} ({faNum(Math.floor(liveTimerSeconds / 60))} دقیقه)
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-center">
                <div className="p-2.5 rounded-xl editorial-card-subtle">
                  <span className="text-[10.5px] text-[#767C86] block">تست‌های امروز</span>
                  <span className="text-base font-black text-[#141619] dark:text-[#F3F4F6] font-mono tabular-nums">
                    {faNum(ownTodayTests)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl editorial-card-subtle">
                  <span className="text-[10.5px] text-[#767C86] block">پارت‌ها</span>
                  <span className="text-base font-black text-[#141619] dark:text-[#F3F4F6] font-mono tabular-nums">
                    {faNum(todaySessions.length)}
                  </span>
                </div>
              </div>
            </div>

            {/* Partner Card */}
            <div className="editorial-card p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar3DBadge
                    role={myRole === 'husband' ? 'wife' : 'husband'}
                    size="md"
                    isStudying={partnerState.isStudying}
                  />
                  <div className="min-w-0">
                    <span className="font-extrabold text-sm text-[#141619] dark:text-[#F3F4F6] block truncate">
                      {displayPartnerName}
                    </span>
                    <span className="text-[11px] text-[#767C86] dark:text-[#8E95A2] block truncate">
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
                      : 'bg-[#F0EFEA] dark:bg-[#202328] text-[#767C86]'
                  }`}
                >
                  {partnerState.isStudying ? 'مطالعه زنده' : 'استراحت'}
                </span>
              </div>

              <div className="p-4 rounded-2xl editorial-card-subtle text-center space-y-1">
                <span className="text-[11px] font-bold text-[#767C86] dark:text-[#8E95A2] block">
                  مطالعه امروز پارتنر درسی
                </span>
                <div className="text-3xl font-black font-mono text-[#0F9D68] dark:text-[#22C58B] tabular-nums" dir="ltr">
                  {fmtHM(partnerTodayMinutes)}
                </div>
                {partnerState.isStudying && (
                  <span className="text-[11px] font-bold text-[#4B515A] dark:text-[#B4BAC4] block">
                    {partnerState.subjectName} ({faNum(Math.floor(partnerState.sessionElapsedSeconds / 60))} دقیقه)
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-center">
                <div className="p-2.5 rounded-xl editorial-card-subtle">
                  <span className="text-[10.5px] text-[#767C86] block">تست‌های امروز</span>
                  <span className="text-base font-black text-[#141619] dark:text-[#F3F4F6] font-mono tabular-nums">
                    {faNum(partnerState.todayTests)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl editorial-card-subtle">
                  <span className="text-[10.5px] text-[#767C86] block">وضعیت اتصال</span>
                  <span className="text-xs font-bold text-[#141619] dark:text-[#F3F4F6]">
                    {partnerState.online ? 'متصل' : 'آفلاین'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Ratio Bar */}
          <div className="editorial-card p-4 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs font-bold gap-1">
              <span className="text-[#4B515A] dark:text-[#B4BAC4]">
                نسبت امروز: {displayMyName} ({fmtPercent((ownTodayMinutes / Math.max(1, ownTodayMinutes + partnerTodayMinutes)) * 100)}) به {displayPartnerName} ({fmtPercent((partnerTodayMinutes / Math.max(1, ownTodayMinutes + partnerTodayMinutes)) * 100)})
              </span>
              <span className="text-[#2557D6] dark:text-[#5B8AF5] font-mono tabular-nums">
                مجموع: {fmtHM(ownTodayMinutes + partnerTodayMinutes)}
              </span>
            </div>

            <div className="w-full h-3 rounded-full bg-[#F0EFEA] dark:bg-[#202328] p-0.5 flex gap-0.5 overflow-hidden">
              <div
                className="bg-[#2557D6] dark:bg-[#4B7BF5] h-full rounded-full transition-all duration-300"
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
              <div className="w-10 h-10 rounded-xl bg-[#2557D6] text-white flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-black text-[#141619] dark:text-[#F3F4F6]">
                  برتر هفته: {weekWinner}
                </h2>
                <p className="text-xs text-[#767C86] dark:text-[#8E95A2] mt-0.5">
                  شما: {fmtHM(totalWeekMyMinutes)} · پارتنر درسی: {fmtHM(totalWeekPartnerMinutes)}
                </p>
              </div>
            </div>
            <span className="text-xs font-bold px-3 py-1.5 rounded-xl editorial-card-subtle text-[#2557D6] dark:text-[#5B8AF5] self-start sm:self-auto">
              مجموع مشترک: {fmtHM(totalWeekMyMinutes + totalWeekPartnerMinutes)}
            </span>
          </div>

          <div className="editorial-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-[var(--border-hairline)] gap-2">
              <h3 className="text-xs sm:text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
                نمودار شانه به شانه هفته
              </h3>
              <div className="flex items-center gap-4 text-xs font-bold">
                <span className="flex items-center gap-1.5 text-[#2557D6] dark:text-[#5B8AF5]">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#2557D6]" />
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
            <div className="text-2xl font-black font-mono text-[#2557D6] dark:text-[#5B8AF5] tabular-nums">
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
            <div className="text-2xl font-black font-mono text-[#141619] dark:text-[#F3F4F6] tabular-nums">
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
                <ShieldCheck className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
                <h2 className="text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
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
                    <span className="font-mono font-extrabold text-[#2557D6] dark:text-[#5B8AF5]">{pairCode}</span>
                  </div>

                  {(createdInviteCode || (pairStatus?.inviteCode && pairStatus?.memberCount === 1)) && (
                    <div className="p-3 rounded-xl bg-white dark:bg-[#191B1F] border border-[var(--border-hairline)] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#141619] dark:text-[#F3F4F6]">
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
                      <div className="font-mono text-center text-base font-black tracking-widest text-[#2557D6] dark:text-[#5B8AF5] py-1 select-all">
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
                    <div className="flex items-center gap-1.5 font-extrabold text-[#141619] dark:text-[#F3F4F6]">
                      <UserPlus className="w-4 h-4 text-[#2557D6]" />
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
                  <div className="flex items-center gap-1.5 font-extrabold text-[#141619] dark:text-[#F3F4F6]">
                    <Key className="w-4 h-4 text-[#2557D6]" />
                    <span>پیوستن با کد دعوت</span>
                  </div>
                  <input
                    type="text"
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                    placeholder="INV-A1B2C3D4"
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#191B1F] border border-[var(--border-hairline)] font-mono uppercase text-center font-bold"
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

          {/* Profile Names */}
          <div className="editorial-card p-4 sm:p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
              پروفایل و نام‌ها
            </h3>
            <form onSubmit={handleSavePairSettings} className="space-y-3 text-xs">
              <input
                type="email"
                value={myEmail}
                placeholder="ایمیل من"
                onChange={(e) => setMyEmail(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328]"
                dir="ltr"
              />
              <input
                type="text"
                value={myName}
                placeholder="نام نمایشی من"
                onChange={(e) => setMyName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] font-bold"
              />
              <input
                type="email"
                value={partnerEmail}
                placeholder="ایمیل پارتنر درسی"
                onChange={(e) => setPartnerEmail(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328]"
                dir="ltr"
              />
              <input
                type="text"
                value={partnerName}
                placeholder="نام نمایشی پارتنر درسی"
                onChange={(e) => setPartnerName(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] font-bold"
              />
              <div className="flex items-center gap-3">
                <button type="submit" className="h-10 px-5 rounded-xl neu-btn-primary font-bold cursor-pointer">
                  ذخیره اطلاعات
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
                <Database className="w-4 h-4 text-[#2557D6]" />
                <span>وضعیت پایگاه‌داده ابری</span>
              </div>
              <button type="button" onClick={handleManualSync} className="text-[#2557D6] font-bold cursor-pointer">
                تست اتصال
              </button>
            </div>
            {sbStatus && <p className="text-[11px] text-[#2557D6]">{sbStatus}</p>}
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
