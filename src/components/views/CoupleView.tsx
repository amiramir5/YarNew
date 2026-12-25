import React, { useState, useEffect } from 'react';
import { TugOfWar } from '../TugOfWar';
import { finishTime, studyRace, type Result } from '../../lib/studyRace';
import { addDays } from '../../lib/jalali';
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
  BookOpen,
  Play,
  Pause,
  Check,
  Crown,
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
  derivePartnerLive,
  mergePartnerSnapshot,
  broadcastMyState,
  fetchRemotePartnerState,
  subscribeToPartnerRealtime,
  createPairRoom,
  joinPairRoom,
  leavePairRoom,
  fetchMyPairStatus,
} from '../../lib/coupleSync';
import { testSupabaseConnection } from '../../lib/supabase';
import { readPartnerSessions as fetchPartnerSessions } from '../../lib/cloudSync';

// Do not move a live finish forward while the timer is paused or awaiting a save.
function useFinishTime(key: string, rows: Session[], total: number, anchor: number) {
  const logged = finishTime(rows,total,Infinity);
  const estimate = finishTime([],total,anchor);
  const [live,setLive] = useState({key,at:estimate});
  useEffect(() => {
    if (key !== live.key || Number.isFinite(estimate) !== Number.isFinite(live.at)) {
      setLive({key,at:estimate});
    }
  },[key,estimate,live]);
  if (Number.isFinite(logged)) return logged;
  return key === live.key && Number.isFinite(live.at) ? live.at : estimate;
}
import { getSubject } from '../../lib/constants';
import { Avatar3DBadge } from '../common/Avatar3DBadge';
import { CANONICAL_SUPABASE_SQL } from '../../lib/sqlSchema';
import { ConfirmModal } from '../common/ConfirmModal';
import {DentalSprite} from '../companions/DentalSprite';
import {companionCollection,companionStageAt} from '../../lib/studyCompanions';
import { useAuth } from '../../hooks/useAuth';

interface CoupleViewProps {
  sessions: Session[];
  liveTimerSeconds: number;
  timerDay: string;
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
  timerDay,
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
  const [partnerClockNow, setPartnerClockNow] = useState(() => Date.now());
  const [partnerSessions, setPartnerSessions] = useState<Session[]>([]);
  const [syncedRace,setSyncedRace] = useState('');
  const raceKey = `${pairCode}:${today}`;
  const [isSyncing, setIsSyncing] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [sbStatus, setSbStatus] = useState<string | null>(null);
  const [connectionTest,setConnectionTest]=useState('');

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
  const ownTodayTotalSeconds = ownTodaySessionSeconds + (timerDay === today ? liveTimerSeconds : 0);
  const ownTodayMinutes = Math.round(ownTodayTotalSeconds / 60);
  const ownTodayTests = todaySessions.reduce(
    (sum, s) => sum + (s.correct || 0) + (s.wrong || 0) + (s.blank || 0),
    0
  );

  useEffect(() => {
    let isMounted = true;
    const applyRemote = (remote: CoupleMemberState | null) => {
      if (!remote || !isMounted) return;
      setPartnerState((prev) => mergePartnerSnapshot(prev, remote));
    };
    const pollRemote = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchRemotePartnerState().then(applyRemote);
      if (pairCode) {
        fetchPartnerSessions(pairCode, partnerEmail).then((res) => {
          if (res && isMounted) {
            setPartnerSessions(res);
            setSyncedRace(raceKey);
          }
        });
      }
    };

    pollRemote();
    const unsubscribe = subscribeToPartnerRealtime(applyRemote);
    const pollInterval = pairCode ? window.setInterval(pollRemote, 10_000) : null;
    const onVisible = () => {
      if (!document.hidden) pollRemote();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      isMounted = false;
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
      if (pollInterval) window.clearInterval(pollInterval);
    };
  }, [pairCode, myRole, partnerEmail, raceKey]);

  // Local clock only; partner elapsed is derived from the snapshot anchor.
  // Tick once a second while studying, slower while just online/idle.
  useEffect(() => {
    if (!pairCode && !partnerState.isStudying && !partnerState.online) return;
    setPartnerClockNow(Date.now());
    const timer = setInterval(
      () => setPartnerClockNow(Date.now()),
      partnerState.isStudying ? 1000 : 5000
    );
    return () => clearInterval(timer);
  }, [partnerState.isStudying, partnerState.online, pairCode]);

  // Persist immediately when logged session totals change. Periodic live ticks
  // are owned by App's 3.5s heartbeat so two broadcasters never race each other.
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

  const partnerLive = derivePartnerLive(partnerState, partnerClockNow, today);
  const partnerTodaySessionList = (partnerSessions || []).filter((s) => s && !s.deleted_at && normalizeStudyDay(s.day) === today);
  const partnerLoggedTodaySeconds = partnerTodaySessionList.reduce((sum, s) => sum + (s.seconds || 0), 0);
  const partnerLiveTodaySeconds = Math.max(
    partnerLive.studyDay===today ? partnerLive.todaySeconds || 0 : 0,
    partnerLoggedTodaySeconds
  );
  const partnerTodayMinutes = Math.round(partnerLiveTodaySeconds / 60);
  const mine=companionCollection(settings.studyCompanionCollection);
  const character=(partner:boolean,size:number)=><span className="inline-flex shrink-0 justify-center" style={{width:size,height:size}}>
    <DentalSprite collection={partner?(partnerState.companion??(mine==='girl'?'boy':'girl')):mine} stage={companionStageAt(partner?partnerLiveTodaySeconds:ownTodayTotalSeconds).id}/>
  </span>;
  const partnerTodayTests = Math.max(
    partnerLive.studyDay===today ? partnerLive.todayTests || 0 : 0,
    partnerTodaySessionList.reduce((sum, s) => sum + (s.correct || 0) + (s.wrong || 0) + (s.blank || 0), 0)
  );
  const diffMinutes = ownTodayMinutes - partnerTodayMinutes;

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
        if (remote) setPartnerState((prev) => mergePartnerSnapshot(prev, remote));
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
        if (remote) setPartnerState((prev) => mergePartnerSnapshot(prev, remote));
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
    setPartnerState(getStoredPartnerState());
    setPartnerEmail('');
    setPartnerName('');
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
      if (remote) setPartnerState((prev) => mergePartnerSnapshot(prev, remote));
    });
    if (cleanPairCode) {
      fetchPartnerSessions(cleanPairCode, partnerEmail).then((res) => {
        if (res) setPartnerSessions(res);
      });
    }
  };

  const handleManualSync = async () => {
    if (!pairCode) {setSbStatus('برای همگام‌سازی، از تب «اتاق» یک اتاق بساز یا به آن بپیوند.');return;}
    setIsSyncing(true);
    setSbStatus('در حال اتصال و همگام‌سازی…');
    try {
      const [remote,pSessions]=await Promise.all([fetchRemotePartnerState(),fetchPartnerSessions(pairCode, partnerEmail)]);
      if(getCoupleSettings().pairCode!==pairCode)return;
      if (pSessions) setPartnerSessions(pSessions);
      if (remote) setPartnerState((prev) => mergePartnerSnapshot(prev, remote));
      setSbStatus(remote?'وضعیت زندهٔ همراه به‌روز شد.':'وضعیت زندهٔ همراه دریافت نشد. اتصال و عضویت در اتاق را بررسی کن.');
    } catch {setSbStatus('ارتباط برقرار نشد. دوباره تلاش کن.');}
    finally {setIsSyncing(false);}
  };
  useEffect(()=>setSbStatus(null),[pairCode]);
  const paired=!!pairCode && (partnerLive.online || Number(pairStatus?.memberCount)>1 || !!partnerSessions.length);
  const online=paired && partnerLive.online;
  const yesterday = addDays(today,-1);
  const end = new Date(`${addDays(today,1)}T05:00:00`).getTime();
  const now = Date.now();
  const girlOnMySide = partnerState.companion && partnerState.companion !== mine
    ? mine === 'girl' : myRole === 'wife';
  const myFinish = useFinishTime(raceKey,todaySessions,ownTodayTotalSeconds,now);
  const otherFinish = useFinishTime(raceKey,partnerTodaySessionList,partnerLiveTodaySeconds,
    partnerLive.isStudying ? partnerClockNow : partnerState.lastHeartbeat || now);
  const result = syncedRace === raceKey ? studyRace(ownTodayTotalSeconds, partnerLiveTodaySeconds,
    (end-now)/1000,myFinish,otherFinish) : 'pull';
  const previous = React.useMemo(() => {
    const rows = (list: Session[]) => list.filter(s => s && !s.deleted_at && normalizeStudyDay(s.day) === yesterday);
    const sum = (list: Session[]) => list.reduce((total,s) => total + (s.seconds || 0),0);
    const a = rows(sessions || []), b = rows(partnerSessions);
    const own = sum(a), other = sum(b);
    return {own,other,result:studyRace(own,other,0,finishTime(a,own,0),finishTime(b,other,0))};
  },[sessions,partnerSessions,yesterday]);
  const resultText = (state: Result) => state === 'loss' ? 'هر دو زیر ۸ ساعت موندید؛ هر دو باختید'
    : state === 'tie' ? 'مسابقه مساوی شد' : `برنده: ${state === 'me' ? displayMyName : displayPartnerName}`;
  const raceTotalSeconds = ownTodayTotalSeconds + partnerLiveTodaySeconds;
  const raceDiffSeconds = ownTodayTotalSeconds - partnerLiveTodaySeconds;
  const raceLeader: 'me' | 'partner' | null =
    !paired || raceTotalSeconds <= 0 || raceDiffSeconds === 0
      ? null
      : raceDiffSeconds > 0
      ? 'me'
      : 'partner';
  const raceDifferenceAmount = Math.abs(raceDiffSeconds) < 60
    ? `${faNum(Math.abs(raceDiffSeconds))} ثانیه`
    : `${faNum(Math.round(Math.abs(raceDiffSeconds) / 60))} دقیقه`;
  const raceDifferenceLabel = raceDiffSeconds === 0
    ? raceTotalSeconds > 0 ? 'برابر' : 'هنوز بدون زمان مطالعه'
    : `${raceDifferenceAmount} ${raceDiffSeconds > 0 ? 'جلوتر' : 'عقب‌تر'}`;
  const raceAccessibleSummary = raceTotalSeconds <= 0
    ? `زمان مطالعه امروز ${displayMyName} و ${displayPartnerName} هنوز ثبت نشده است.`
    : raceDiffSeconds === 0
    ? `زمان مطالعه امروز برابر است. ${displayMyName}: ${fmtClock(ownTodayTotalSeconds)}، ${displayPartnerName}: ${fmtClock(partnerLiveTodaySeconds)}.`
    : `${raceDiffSeconds > 0 ? displayMyName : displayPartnerName} با اختلاف ${raceDifferenceAmount} پیشتاز است. ${displayMyName}: ${fmtClock(ownTodayTotalSeconds)}، ${displayPartnerName}: ${fmtClock(partnerLiveTodaySeconds)}.`;

  const weeklyData = weekDays.map((wd) => {
    const daySessions = (sessions || []).filter((s) => s && !s.deleted_at && normalizeStudyDay(s.day) === wd.iso);
    const daySecs = daySessions.reduce((sum, s) => sum + (s.seconds || 0), 0);
    const isToday = wd.iso === today;
    const myMins = Math.round((daySecs + (wd.iso === timerDay ? liveTimerSeconds : 0)) / 60);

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
  const weekWinner = !paired ? 'منتظر همراه' : totalWeekMyMinutes===totalWeekPartnerMinutes
    ? totalWeekMyMinutes ? 'نتیجهٔ برابر' : 'بدون مطالعه'
    : `برتر هفته: ${totalWeekMyMinutes>totalWeekPartnerMinutes?displayMyName:displayPartnerName}`;

  const curJalaliMonthKey = jalaliMonthKey(today);
  const curJalaliParts = jalaliPartsFromIso(today) || [1405, 1, 1];
  const passedDaysInMonth = Math.max(1, curJalaliParts[2]);
  const myMonthTotalMinutes = Math.round(
    ((sessions || [])
      .filter((s) => !s.deleted_at && jalaliMonthKey(normalizeStudyDay(s.day)) === curJalaliMonthKey)
      .reduce((sum, s) => sum + (s.seconds || 0), 0) +
      (jalaliMonthKey(timerDay) === curJalaliMonthKey ? liveTimerSeconds : 0)) /
      60
  );
  const partnerMonthTotalMinutes =
    Math.round(
      (partnerSessions || [])
        .filter((s) => !s.deleted_at && jalaliMonthKey(normalizeStudyDay(s.day)) === curJalaliMonthKey && normalizeStudyDay(s.day) !== today)
        .reduce((sum, s) => sum + (s.seconds || 0), 0) / 60
    ) + partnerTodayMinutes;

  return (
    <div className="couple-view space-y-4 sm:space-y-5 animate-in fade-in duration-200">
      {/* Shared study hero */}
      <section className="couple-hero relative overflow-hidden rounded-[26px] border p-4 sm:p-5">
        <div className="relative z-[1] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="couple-avatars flex shrink-0">
              {character(false,72)}{character(true,72)}
            </div>
            <div className="min-w-0 space-y-1">
              <span className="couple-eyebrow inline-flex items-center gap-1.5 text-[11px] font-extrabold">
                <Users className="w-3.5 h-3.5" />
                همراه مطالعه
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black text-[var(--ink-primary)] leading-tight">
                  فضای مطالعه اشتراکی
                </h1>
                <span className="couple-online-pill" data-online={!!online}>
                  <Radio className="w-3 h-3" />
                  <span>{!pairCode?'غیرمتصل':!paired?'در انتظار همراه':online?'همراه آنلاین':'همراه آفلاین'}</span>
                </span>
              </div>
              <p className="text-[11.5px] font-semibold text-[var(--ink-secondary)] leading-relaxed">
                همراهی زنده با پارتنر درسی، مقایسه روزانه و روند هفتگی
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleManualSync}
            disabled={isSyncing}
            className="couple-sync-btn cursor-pointer self-start sm:self-auto shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing?'در حال دریافت…':'همگام‌سازی'}</span>
          </button>
        </div>
        {sbStatus&&<p role="status" className="couple-db-status relative mt-2 text-xs leading-6">{sbStatus}</p>}
      </section>

      {/* Segmented Tabs */}
      <div className="couple-tabs grid grid-cols-4 gap-1" role="group" aria-label="بخش‌های فضای مطالعه اشتراکی">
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
              aria-pressed={active}
              onClick={() => setActiveTab(tab.id)}
              className={`couple-tab cursor-pointer ${active ? 'is-active' : ''}`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: TODAY LIVE */}
      {activeTab === 'today' && (
        <div className="couple-tabpane space-y-4 animate-in fade-in duration-150">
          {!pairCode && (
            <div className="couple-setup-banner flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="couple-setup-icon" aria-hidden="true">
                  <AlertCircle className="w-5 h-5" />
                </span>
                <div>
                  <p className="font-extrabold text-[var(--ink-primary)]">اتاق مطالعه اشتراکی هنوز متصل نشده است</p>
                  <p className="text-[11px] font-semibold text-[var(--ink-secondary)] mt-0.5 leading-relaxed">
                    برای مشاهده زنده تایمر پارتنر درسی، یک اتاق بسازید یا با کد دعوت ملحق شوید.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="couple-setup-btn min-h-11 px-4 rounded-xl font-extrabold shrink-0 cursor-pointer self-start sm:self-auto"
              >
                ساخت یا پیوستن
              </button>
            </div>
          )}

          {/* Race wave + tug of war */}
          {paired&&<section
            className="duo-pressure couple-race rounded-2xl p-4 border relative overflow-hidden"
            style={{
              '--duo-fill': `${Math.min(100, Math.abs(raceDiffSeconds) / (360 * 60) * 100)}%`,
            } as React.CSSProperties}
            data-behind={raceLeader === 'partner'}
            data-leader={raceLeader ?? 'tie'}
          >
            <div className="duo-pressure-wave" aria-hidden="true" />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs">
              <strong className="couple-race-title">
                {result !== 'pull' ? resultText(result) : raceLeader ? `پیشتاز امروز: ${raceLeader === 'me' ? displayMyName : displayPartnerName}` : raceTotalSeconds > 0 ? 'رقابت برابر است' : 'شروع رقابت امروز'}
              </strong>
              <span className="couple-race-diff tabular-nums" data-leader={raceLeader ?? 'tie'}>
                {result === 'pull' ? raceDifferenceLabel : Math.max(ownTodayTotalSeconds,partnerLiveTodaySeconds) >= 36000 ? 'خط پایان ۱۰ ساعت' : 'اختلاف جبران‌نشدنی'}
              </span>
            </div>
            <p className="sr-only">{raceAccessibleSummary}</p>
            <TugOfWar key={today} mine={ownTodayTotalSeconds} partner={partnerLiveTodaySeconds} active={raceTotalSeconds > 0 || isTimerRunning || partnerLive.isStudying} result={result} girlOnMySide={girlOnMySide} />
            <div className="couple-tug" dir="ltr" aria-hidden="true">
              <div style={{order:girlOnMySide ? 1 : 0}} className={`couple-tug-end is-partner ${(result === 'pull' ? raceLeader : result) === 'partner' ? 'is-leading' : ''}`}>
                <span className="couple-tug-name">{displayPartnerName}</span>
                <span className="couple-tug-amount tabular-nums">{fmtClock(partnerLiveTodaySeconds)}</span>
              </div>
              <div className={`couple-tug-end is-me ${(result === 'pull' ? raceLeader : result) === 'me' ? 'is-leading' : ''}`}>
                <span className="couple-tug-name">{displayMyName}</span>
                <span className="couple-tug-amount tabular-nums">{fmtClock(ownTodayTotalSeconds)}</span>
              </div>
            </div>
            <p className="relative text-center text-xs leading-6 mt-2">اولین نفر به ۱۰ ساعت برسه، می‌بره. از ۸ ساعت به بعد، اگه تا ۵ صبح فرصت جبران نباشه، نفر جلو برنده‌ست. اگه هر دو زیر ۸ ساعت بمونید، هر دو می‌بازید.</p>
            {syncedRace === raceKey ? <details key={yesterday} className="relative text-xs mt-2">
              <summary className="cursor-pointer py-2 font-bold">نتیجهٔ دیروز · {resultText(previous.result)}</summary>
              <TugOfWar mine={previous.own} partner={previous.other} active={false} result={previous.result} girlOnMySide={girlOnMySide} />
              <p className="text-center mt-2">{displayMyName}: {fmtClock(previous.own)} · {displayPartnerName}: {fmtClock(previous.other)}</p>
            </details> : <p className="relative text-center text-xs mt-2">نتیجه بعد از دریافت زمان همراه نمایش داده می‌شه.</p>}
          </section>}

          {/* Status card */}
          <div className="editorial-card couple-status-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="couple-icon-tile" aria-hidden="true">
                <Trophy className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
                  وضعیت رقابت امروز
                </h2>
                <p className="text-[11.5px] font-semibold text-[var(--ink-muted)] mt-0.5">
                  {!paired?'مقایسه بعد از اتصال همراه شروع می‌شود.':'زمان مطالعهٔ امروز · وضعیت زنده'}
                </p>
              </div>
            </div>

          </div>

          {/* Dual Live Cards */}
          <div className="couple-live-grid grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* My Card */}
            <article className={`editorial-card couple-live-card couple-duel-card is-me ${isTimerRunning ? 'is-live' : ''} ${raceLeader === 'me' ? 'is-leading' : ''}`}>
              <div className="couple-duel-head">
                <div className="couple-duel-identity">
                  <strong className="couple-duel-name">{displayMyName}</strong>
                  <span className="couple-duel-parts">تعداد پارت {faNum(todaySessions.length)}</span>
                </div>
                <span className={'couple-state-pill shrink-0 ' + (isTimerRunning ? 'is-active' : isTimerPaused ? 'is-warn' : 'is-idle')}>
                  {isTimerRunning ? 'مطالعه فعال' : isTimerPaused ? 'در حال مکث' : 'آماده مطالعه'}
                </span>
              </div>

              <div className="couple-duel-avatar">
                {raceLeader === 'me' && (
                  <span className="couple-duel-crown" role="img" aria-label="پیشتاز امروز" title="پیشتاز امروز">
                    <Crown className="w-4 h-4" aria-hidden="true" />
                  </span>
                )}
                {character(false, 96)}
              </div>

              <div className={'couple-duel-status is-me ' + (isTimerRunning ? 'is-live' : '')}>
                <span className={'couple-live-dot ' + (isTimerRunning ? '' : 'is-idle')} aria-hidden="true" />
                <span>
                  {isTimerRunning ? 'در حال مطالعه' : isTimerPaused ? 'تایمر متوقف شده' : 'آمادهٔ شروع مطالعه'}
                </span>
              </div>

              <div className="couple-duel-totals">
                <span className="couple-duel-total-label">زمان مطالعه امروز</span>
                <div
                  className="couple-duel-total is-me tabular-nums"
                  dir="ltr"
                  aria-label={'مجموع مطالعه امروز شما ' + fmtClock(ownTodayTotalSeconds)}
                >
                  {fmtClock(ownTodayTotalSeconds)}
                </div>
                <div className={'couple-duel-current is-me ' + (isTimerRunning ? 'is-live' : '')}>
                  <span className="couple-duel-current-label">جلسه فعلی</span>
                  <span
                    className="couple-duel-current-time tabular-nums"
                    dir="ltr"
                    role="timer"
                    aria-label={'زمان جلسه فعلی شما ' + fmtClock(liveTimerSeconds)}
                  >
                    {fmtClock(liveTimerSeconds)}
                  </span>
                </div>
              </div>

              <div className="couple-duel-actions">
                {!isTimerRunning ? (
                  <button
                    type="button"
                    onClick={() => (isTimerPaused ? onResumeTimer?.() : onStartTimer?.())}
                    className="couple-mini-btn is-play cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{isTimerPaused ? 'ادامه مطالعه' : 'شروع مطالعه'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onPauseTimer?.()}
                    className="couple-mini-btn is-pause cursor-pointer"
                  >
                    <Pause className="w-3 h-3" />
                    <span>مکث</span>
                  </button>
                )}
                {liveTimerSeconds > 0 && (
                  <button
                    type="button"
                    onClick={() => onFinishTimer?.()}
                    className="couple-mini-btn is-finish cursor-pointer"
                    title="ثبت پارت"
                  >
                    <Check className="w-3 h-3" />
                    <span>ثبت پارت</span>
                  </button>
                )}
              </div>

              <div className="couple-duel-info">
                <div className="couple-duel-box is-subject">
                  <span className="couple-duel-box-icon" aria-hidden="true">
                    <BookOpen className="w-4 h-4" />
                  </span>
                  <div className="couple-duel-box-copy">
                    <span className="couple-duel-box-label">درس فعلی</span>
                    <strong className="couple-duel-box-value truncate" title={getSubject(activeTimerSubject).name}>
                      {getSubject(activeTimerSubject).name}
                    </strong>
                  </div>
                </div>
                <div className="couple-duel-box is-tests">
                  <span className="couple-duel-box-icon" aria-hidden="true">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <div className="couple-duel-box-copy">
                    <span className="couple-duel-box-label">تعداد تست</span>
                    <strong className="couple-duel-box-value tabular-nums">{faNum(ownTodayTests)}</strong>
                  </div>
                </div>
              </div>
            </article>

            {/* Partner Card */}
            <article className={`editorial-card couple-live-card couple-duel-card is-partner ${partnerLive.isStudying ? 'is-live' : ''} ${raceLeader === 'partner' ? 'is-leading' : ''}`}>
              <div className="couple-duel-head">
                <div className="couple-duel-identity">
                  <strong className="couple-duel-name">{displayPartnerName}</strong>
                  <span className="couple-duel-parts">تعداد پارت {faNum(partnerTodaySessionList.length)}</span>
                </div>
                <span className={'couple-state-pill shrink-0 ' + (partnerLive.isStudying ? 'is-partner-active' : 'is-idle')}>
                  {!paired ? '—' : partnerLive.isStudying ? 'مطالعه زنده' : online ? 'استراحت' : 'آفلاین'}
                </span>
              </div>

              <div className="couple-duel-avatar">
                {raceLeader === 'partner' && (
                  <span className="couple-duel-crown" role="img" aria-label="پیشتاز امروز" title="پیشتاز امروز">
                    <Crown className="w-4 h-4" aria-hidden="true" />
                  </span>
                )}
                {character(true, 96)}
              </div>

              <div
                className={
                  'couple-duel-status is-partner ' +
                  (partnerLive.isStudying ? 'is-live' : online ? 'is-online' : '')
                }
              >
                <span
                  className={
                    'couple-live-dot ' +
                    (partnerLive.isStudying ? '' : online ? 'is-online' : 'is-idle')
                  }
                  aria-hidden="true"
                />
                <span>
                  {!paired
                    ? 'هنوز متصل نشده'
                    : partnerLive.isStudying
                    ? partnerLive.online
                      ? 'در حال مطالعه'
                      : 'در حال مطالعه (پس‌زمینه)'
                    : online
                    ? 'آنلاین · آماده مطالعه'
                    : 'آفلاین'}
                </span>
              </div>

              <div className="couple-duel-totals">
                <span className="couple-duel-total-label">زمان مطالعه امروز</span>
                <div
                  className="couple-duel-total is-partner tabular-nums"
                  dir="ltr"
                  aria-label={'مجموع مطالعه امروز ' + displayPartnerName + ' ' + fmtClock(partnerLiveTodaySeconds)}
                >
                  {fmtClock(partnerLiveTodaySeconds)}
                </div>
                <div className={'couple-duel-current is-partner ' + (partnerLive.isStudying ? 'is-live' : '')}>
                  <span className="couple-duel-current-label">جلسه فعلی</span>
                  <span
                    className="couple-duel-current-time tabular-nums"
                    dir="ltr"
                    role="timer"
                    aria-label={
                      'زمان جلسه فعلی ' +
                      displayPartnerName +
                      ' ' +
                      (partnerLive.isStudying ? fmtClock(partnerLive.sessionElapsedSeconds) : '۰۰:۰۰:۰۰')
                    }
                  >
                    {partnerLive.isStudying ? fmtClock(partnerLive.sessionElapsedSeconds) : '۰۰:۰۰:۰۰'}
                  </span>
                </div>
              </div>

              <div className="couple-duel-actions is-partner-note">
                <span className="couple-duel-sync">{partnerLive.online ? 'همگام‌سازی زنده' : 'آخرین وضعیت ثبت‌شده'}</span>
              </div>

              <div className="couple-duel-info">
                <div className="couple-duel-box is-subject">
                  <span className="couple-duel-box-icon" aria-hidden="true">
                    <BookOpen className="w-4 h-4" />
                  </span>
                  <div className="couple-duel-box-copy">
                    <span className="couple-duel-box-label">درس فعلی</span>
                    <strong
                      className="couple-duel-box-value truncate"
                      title={paired ? partnerLive.subjectName : '—'}
                    >
                      {paired ? partnerLive.subjectName : '—'}
                    </strong>
                  </div>
                </div>
                <div className="couple-duel-box is-tests">
                  <span className="couple-duel-box-icon" aria-hidden="true">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <div className="couple-duel-box-copy">
                    <span className="couple-duel-box-label">تعداد تست</span>
                    <strong className="couple-duel-box-value tabular-nums">{faNum(partnerTodayTests)}</strong>
                  </div>
                </div>
              </div>
            </article>
          </div>

          {/* Ratio Bar */}
          <div className="editorial-card couple-ratio-card p-4 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs font-bold gap-1">
              <span className="text-[var(--ink-secondary)] leading-relaxed">
                نسبت امروز: {displayMyName} ({fmtPercent((ownTodayMinutes / Math.max(1, ownTodayMinutes + partnerTodayMinutes)) * 100)}) به {displayPartnerName} ({fmtPercent((partnerTodayMinutes / Math.max(1, ownTodayMinutes + partnerTodayMinutes)) * 100)})
              </span>
              <span className="couple-ratio-total tabular-nums shrink-0">
                مجموع: {fmtHM(ownTodayMinutes + partnerTodayMinutes)}
              </span>
            </div>

            <div className="couple-ratio-track flex gap-0.5 overflow-hidden" aria-hidden="true">
              <div
                className="couple-ratio-seg is-me"
                style={{ width: `${(ownTodayMinutes / Math.max(1, ownTodayMinutes + partnerTodayMinutes)) * 100}%` }}
              />
              <div
                className="couple-ratio-seg is-partner"
                style={{ width: `${(partnerTodayMinutes / Math.max(1, ownTodayMinutes + partnerTodayMinutes)) * 100}%` }}
              />
            </div>
            <div className="couple-ratio-legend flex items-center justify-between gap-2 text-[10.5px] font-bold">
              <span className="couple-ratio-key is-me"><span aria-hidden="true" />{displayMyName} · <span className="tabular-nums">{fmtHM(ownTodayMinutes)}</span></span>
              <span className="couple-ratio-key is-partner"><span aria-hidden="true" />{displayPartnerName} · <span className="tabular-nums">{fmtHM(partnerTodayMinutes)}</span></span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: WEEKLY */}
      {activeTab === 'weekly' && (
        <div className="couple-tabpane space-y-4 animate-in fade-in duration-150">
          <div className="editorial-card couple-winner-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="couple-winner-icon" aria-hidden="true">
                <Award className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-black text-[var(--ink-primary)]">
                  {weekWinner}
                </h2>
                <p className="text-[11.5px] font-semibold text-[var(--ink-muted)] mt-0.5 tabular-nums">
                  شما: {fmtHM(totalWeekMyMinutes)} · پارتنر درسی: {fmtHM(totalWeekPartnerMinutes)}
                </p>
              </div>
            </div>
            <span className="couple-diff-chip tabular-nums shrink-0 self-start sm:self-auto">
              مجموع مشترک: {fmtHM(totalWeekMyMinutes + totalWeekPartnerMinutes)}
            </span>
          </div>

          <div className="editorial-card couple-chart-card p-4 sm:p-5 space-y-4">
            <div className="couple-chart-head flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[var(--border-hairline)] gap-2">
              <h3 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
                نمودار شانه به شانه هفته
              </h3>
              <div className="couple-chart-legend flex items-center gap-4 text-xs font-bold">
                <span className="flex items-center gap-1.5 couple-my-ink">
                  <span className="couple-legend-dot is-me" aria-hidden="true" />
                  <span>{displayMyName}</span>
                </span>
                <span className="flex items-center gap-1.5 couple-partner-ink">
                  <span className="couple-legend-dot is-partner" aria-hidden="true" />
                  <span>{displayPartnerName}</span>
                </span>
              </div>
            </div>

            <div className="couple-chart-wrap w-full h-64 pt-2" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.12} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#767C86' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: 'var(--ink-secondary)' }} axisLine={false} tickLine={false} tickFormatter={(val) => `${faNum(val)}د`} />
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
        <div className="couple-month-grid grid grid-cols-1 sm:grid-cols-3 gap-3 animate-in fade-in duration-150">
          <div className="editorial-card couple-month-card is-me">
            <span className="couple-month-icon" aria-hidden="true"><Clock className="w-4 h-4" /></span>
            <span className="couple-month-label">میانگین روزانه من در ماه</span>
            <div className="couple-month-value is-me tabular-nums" dir="ltr">
              {fmtHM(Math.round(myMonthTotalMinutes / passedDaysInMonth))}
            </div>
            <span className="couple-month-sub tabular-nums">کل ماه: {fmtHM(myMonthTotalMinutes)}</span>
          </div>

          <div className="editorial-card couple-month-card is-partner">
            <span className="couple-month-icon" aria-hidden="true"><TrendingUp className="w-4 h-4" /></span>
            <span className="couple-month-label">میانگین روزانه پارتنر درسی</span>
            <div className="couple-month-value is-partner tabular-nums" dir="ltr">
              {fmtHM(Math.round(partnerMonthTotalMinutes / passedDaysInMonth))}
            </div>
            <span className="couple-month-sub tabular-nums">کل ماه: {fmtHM(partnerMonthTotalMinutes)}</span>
          </div>

          <div className="editorial-card couple-month-card is-tests">
            <span className="couple-month-icon" aria-hidden="true"><CheckCircle2 className="w-4 h-4" /></span>
            <span className="couple-month-label">تست‌های امروز دو نفر</span>
            <div className="couple-month-value tabular-nums">
              {faNum(ownTodayTests + partnerLive.todayTests)}
            </div>
            <span className="couple-month-sub">مجموع مشترک</span>
          </div>
        </div>
      )}

      {/* TAB 4: SETTINGS */}
      {activeTab === 'settings' && (
        <div className="couple-settings space-y-4 max-w-xl mx-auto animate-in fade-in duration-150">
          <div className="editorial-card couple-room-card p-4 sm:p-5 space-y-4">
            <div className="couple-room-head flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="couple-section-icon" aria-hidden="true"><ShieldCheck className="w-4 h-4" /></span>
                <h2 className="text-sm font-extrabold text-[var(--ink-primary)] truncate">
                  مدیریت اتاق دونفره
                </h2>
              </div>
              <span className={`couple-state-pill shrink-0 ${pairCode ? 'is-partner-active' : 'is-warn'}`}>
                {pairCode ? 'متصل' : 'غیرمتصل'}
              </span>
            </div>

            {pairActionError && (
              <div className="couple-error-banner" role="alert">
                {pairActionError}
              </div>
            )}

            {pairCode ? (
              <div className="space-y-3 text-xs">
                <div className="couple-room-id space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[var(--ink-muted)]">شناسه اتاق:</span>
                    <span className="font-mono font-extrabold text-[var(--accent-ink)]" dir="ltr">{pairCode}</span>
                  </div>

                  {(createdInviteCode || (pairStatus?.inviteCode && pairStatus?.memberCount === 1)) && (
                    <div className="couple-invite-box space-y-2">
                      <div className="flex items-center justify-between gap-2">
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
                          className="couple-copy-btn cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{inviteCopied ? 'کپی شد!' : 'کپی'}</span>
                        </button>
                      </div>
                      <div className="couple-invite-code select-all" dir="ltr">
                        {createdInviteCode || pairStatus?.inviteCode}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleLeaveRoom}
                  disabled={isPairActionLoading}
                  className="couple-leave-btn cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>خروج از اتاق</span>
                </button>
              </div>
            ) : (
              <div className="couple-join-grid grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="couple-join-card flex flex-col justify-between gap-3">
                  <div>
                    <div className="couple-join-title">
                      <span className="couple-join-icon" aria-hidden="true"><UserPlus className="w-4 h-4" /></span>
                      <span>ساخت اتاق جدید</span>
                    </div>
                    <p className="couple-join-desc">
                      کد دعوت را برای پارتنر درسی‌تان ارسال کنید.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCreateRoom}
                    disabled={isPairActionLoading}
                    className="couple-join-submit cursor-pointer disabled:opacity-50"
                  >
                    {isPairActionLoading ? 'در حال ساخت…' : 'ایجاد اتاق'}
                  </button>
                </div>

                <form onSubmit={handleJoinRoom} className="couple-join-card flex flex-col justify-between gap-2.5">
                  <div className="couple-join-title">
                    <span className="couple-join-icon" aria-hidden="true"><Key className="w-4 h-4" /></span>
                    <span>پیوستن با کد دعوت</span>
                  </div>
                  <input
                    type="text"
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                    placeholder="INV-A1B2C3D4"
                    className="yar-input couple-invite-input"
                    dir="ltr"
                  />
                  <button
                    type="submit"
                    disabled={isPairActionLoading || !inviteInput.trim()}
                    className="couple-join-submit cursor-pointer disabled:opacity-50"
                  >
                    پیوستن
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Profile Name (Partner sets their own name) */}
          <div className="editorial-card couple-name-card p-4 sm:p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--ink-primary)]">
                  نام نمایشی من در اتاق
                </h3>
                <p className="text-[11px] font-semibold text-[var(--ink-muted)] mt-1 leading-relaxed">
                  نام شما به صورت خودکار برای پارتنر نمایش داده می‌شود و پارتنر هم نام خودش را انتخاب می‌کند.
                </p>
              </div>
              {authEmail && (
                <span className="couple-email-chip" dir="ltr">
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
                className="yar-input couple-name-input"
              />
              <div className="flex items-center gap-3 flex-wrap">
                <button type="submit" className="couple-save-btn cursor-pointer">
                  ذخیره نام من
                </button>
                {pairSavedSuccess && (
                  <span className="couple-saved-note">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>ذخیره شد</span>
                  </span>
                )}
              </div>
            </form>
          </div>

          {/* Supabase SQL */}
          <details className="editorial-card couple-db-card p-4 space-y-3 text-xs">
            <summary className="cursor-pointer font-bold">تنظیمات پیشرفتهٔ اتصال</summary>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-[var(--ink-primary)]">
                <span className="couple-section-icon" aria-hidden="true"><Database className="w-4 h-4" /></span>
                <span>وضعیت پایگاه‌داده ابری</span>
              </div>
              <button type="button" onClick={async()=>{
                setConnectionTest('در حال بررسی…');
                try {setConnectionTest((await testSupabaseConnection()).message);}
                catch {setConnectionTest('اتصال برقرار نشد.');}
              }} className="couple-db-test cursor-pointer">
                تست اتصال
              </button>
            </div>
            {connectionTest&&<p className="couple-db-status" role="status">{connectionTest}</p>}
            <div className="flex items-center gap-2 pt-1 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(CANONICAL_SUPABASE_SQL);
                  setSqlCopied(true);
                  setTimeout(() => setSqlCopied(false), 3000);
                }}
                className="couple-db-btn is-primary cursor-pointer"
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
                className="couple-db-btn cursor-pointer"
              >
                دانلود SQL
              </button>
            </div>
          </details>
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
