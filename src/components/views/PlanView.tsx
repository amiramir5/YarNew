import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowUpToLine,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Pencil,
  Play,
  Plus,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Target,
  X,
} from 'lucide-react';
import { copySchedule } from '../../lib/rhythm';
import {
  DailyPlan,
  ImportedPlanDay,
  PlanItem,
  PlanPriority,
  PlanTaskStatus,
  ProgressEntry,
  QuickNote,
  Session,
  StudyPath,
  TimerPlanContext,
} from '../../types';
import {
  calcKonkoorPercent,
  faNum,
  fmtHM,
  fmtPercent,
  formatPersianDate,
  getWeekDays,
  normalizeStudyDay,
  studyDayKey,
  toInt,
} from '../../lib/jalali';
import {
  FINAL_SUBJECTS,
  getChaptersForSubjectAndBook,
  getSubject,
  KONKOOR_SUBJECTS,
  SUBJECT_BOOK_OPTIONS,
} from '../../lib/constants';
import { extractGrade, findChapterIndex, looksLikeChapterPosition } from '../../lib/chapterPosition';
import { uid } from '../../lib/storage';
import { playSound } from '../../lib/audio';
import { AnimatedDeleteButton } from '../AnimatedDeleteButton';
import { Subject3DIcon } from '../common/Subject3DIcon';
import { PersianCalendar } from '../planner/PersianCalendar';
import { PlanImportModal } from '../common/PlanImportModal';
import { VoiceMicButton } from '../common/VoiceMicButton';
import { latestSubjectProgress } from '../../lib/studyWorkflow';
import {
  countPlanStatuses,
  groupPlansByDay,
  mergePlansForDay,
  movePlanItem,
  nextPlanItemStatus,
  planItemStatus,
  summarizePlanProgress,
  withPlanItemStatus,
} from '../../lib/planMerge';
import {
  activeStudyPaths,
  archivedStudyPaths,
  createStudyPath,
  findStudyPath,
  setStudyPathArchived,
  updateStudyPath,
  upsertStudyPath,
} from '../../lib/studyPaths';
import { PLAN_PRIORITY_LABELS, planMinutesText, planTimestampDate, planVolumeText } from '../../lib/planFormat';
import { WeeklyPlanSheet } from '../planner/WeeklyPlanSheet';
import { ChapterSuggestions } from '../planner/ChapterSuggestions';
import { inferTask } from '../../lib/smartStudy';
import { ChapterCoverage } from '../planner/ChapterCoverage';
import { PlanStatusButton } from '../planner/PlanStatusButton';
import { PlanTaskEditor, type PlanMoveIntent } from '../planner/PlanTaskEditor';

function defaultBookFor(subject: string): string {
  const options = (SUBJECT_BOOK_OPTIONS[subject] || []).filter((option) => option.id !== 'all');
  return options.find((option) => option.id === 'دوازدهم')?.id || options[0]?.id || 'all';
}

type PlanSection = 'today' | 'paths' | 'week';

interface PlanViewProps {
  reviewFlags?: Record<string,boolean>;
  toggleReview?: (key:string)=>void;
  plans: DailyPlan[];
  progressList: ProgressEntry[];
  notes: QuickNote[];
  sessions: Session[];
  studyPaths?: StudyPath[];
  daysOff?: string[];
  skippedChapters?: string[];
  onSavePlan: (plan: DailyPlan) => void;
  onTask?: (context: TimerPlanContext) => void;
  onSavePlans?: (plans: DailyPlan[]) => void;
  onSaveStudyPaths?: (paths: StudyPath[]) => void;
  onToggleDayOff?: (day: string) => void;
  onToggleSkippedChapter?: (chapter: string) => void;
  onAddProgress: (entry: ProgressEntry) => void;
  onDeleteProgress: (id: string) => void;
  onAddNote: (note: QuickNote) => void;
  onDeleteNote: (id: string) => void;
  onOpenTimeWheelModal: (currentTime: string, day: string) => void;
  onAiSuggestPlan: () => void;
  soundEnabled?: boolean;
}

function PlanTaskMeta({ item, paths }: { item: PlanItem; paths: StudyPath[] }) {
  const path = findStudyPath(paths, item.pathId);
  const subjectId = path?.subject || item.subject;
  const subject = subjectId ? getSubject(subjectId) : null;
  const volume = planVolumeText(item);
  const minutes = planMinutesText(item.plannedMinutes);
  if (!subject && !path && !volume && !minutes && !item.priority) return null;
  return (
    <span className="plan-task-meta">
      {subject && (
        <span className="plan-meta-item plan-meta-subject">
          <Subject3DIcon subject={subject} size="xs" />
          <span>{subject.name}</span>
        </span>
      )}
      {path && <span className="plan-meta-item plan-meta-path">{path.name}</span>}
      {volume && <span className="plan-meta-item plan-meta-volume">{volume}</span>}
      {minutes && <span className="plan-meta-item plan-meta-minutes">{minutes}</span>}
      {item.priority && (
        <span className={`plan-meta-item plan-priority is-${item.priority}`}>
          {PLAN_PRIORITY_LABELS[item.priority]}
        </span>
      )}
    </span>
  );
}

export const PlanView: React.FC<PlanViewProps> = ({
  reviewFlags, toggleReview,
  plans,
  progressList,
  notes,
  sessions,
  studyPaths = [],
  daysOff = [],
  skippedChapters = [],
  onSavePlan,
  onSavePlans,
  onTask,
  onSaveStudyPaths,
  onToggleDayOff,
  onToggleSkippedChapter,
  onAddProgress,
  onDeleteProgress,
  onAddNote,
  onDeleteNote,
  onOpenTimeWheelModal,
  onAiSuggestPlan,
  soundEnabled = true,
}) => {
  const playTap = () => playSound('tap', soundEnabled);
  const today = studyDayKey();
  const [selectedDay, setSelectedDay] = useState<string>(today);
  const [section, setSection] = useState<PlanSection>('today');
  const [importOpen, setImportOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [chapterOpen, setChapterOpen] = useState(false);
  const [extraOpen, setExtraOpen] = useState(false);
  const [newTaskText, setNewTaskText] = useState('');
  const [addDetailsOpen, setAddDetailsOpen] = useState(false);
  const [addSubject, setAddSubject] = useState('');
  const [addPathId, setAddPathId] = useState('');
  const [addAmount, setAddAmount] = useState('');
  const [addUnit, setAddUnit] = useState('تست');
  const [addMinutes, setAddMinutes] = useState('');
  const [addPriority, setAddPriority] = useState<PlanPriority | ''>('');
  const [editor, setEditor] = useState<{ index: number; item: PlanItem } | null>(null);
  const [copyMode, setCopyMode] = useState('next');
  const [toolsOpen, setToolsOpen] = useState(false);
  const [pathSubject, setPathSubject] = useState('bio');
  const [pathName, setPathName] = useState('');
  const [pathPosition, setPathPosition] = useState('');
  const [pathMinutes, setPathMinutes] = useState('');
  const [pathError, setPathError] = useState('');
  const [editingPathId, setEditingPathId] = useState<string | null>(null);
  const [pathEditName, setPathEditName] = useState('');
  const [pathEditSubject, setPathEditSubject] = useState('bio');
  const [pathEditPosition, setPathEditPosition] = useState('');
  const [pathEditMinutes, setPathEditMinutes] = useState('');
  const [openPathSubjects, setOpenPathSubjects] = useState<Record<string, boolean>>({});
  const [progSubject, setProgSubject] = useState('bio');
  const [progBook, setProgBook] = useState(() => defaultBookFor('bio'));
  const [progChapter, setProgChapter] = useState('');
  const [progNote, setProgNote] = useState('');
  const [newNoteText, setNewNoteText] = useState('');

  const normalizedDaysOff = useMemo(() => daysOff.map((d) => normalizeStudyDay(d)).filter(Boolean), [daysOff]);
  const isSelectedDayOff = normalizedDaysOff.includes(selectedDay);
  const subjectPreviews = useMemo(
    () => latestSubjectProgress(progressList, sessions, selectedDay),
    [progressList, sessions, selectedDay]
  );

  const plansByDay = useMemo(() => groupPlansByDay(plans), [plans]);
  const dayStatusMap = useMemo(() => {
    const map: Record<string, { total: number; completed: number; activity?: boolean }> = {};
    for (const day of plansByDay.keys()) {
      const daySummary = summarizePlanProgress(flattenItemsFor(plansByDay.get(day) || []));
      map[day] = { total: daySummary.total, completed: daySummary.full };
    }
    for (const list of [sessions, progressList, notes]) {
      for (const item of list) {
        if (item.deleted_at) continue;
        const day = normalizeStudyDay(item.day);
        const entry = (map[day] ??= { total: 0, completed: 0 });
        entry.activity = true;
      }
    }
    return map;
  }, [plansByDay, sessions, progressList, notes]);

  const todayPlan = useMemo(
    () =>
      mergePlansForDay(plansByDay, selectedDay) || {
        id: uid(),
        day: selectedDay,
        wake_time: '',
        items: [],
        created_at: Date.now(),
        updated_at: Date.now(),
        device_id: 'client',
        deleted_at: null,
      },
    [plansByDay, selectedDay]
  );

  const summary = useMemo(() => summarizePlanProgress(todayPlan.items), [todayPlan.items]);
  const weekDays = useMemo(() => getWeekDays(selectedDay), [selectedDay]);
  const preview = toolsOpen ? copySchedule(todayPlan, plans, normalizedDaysOff, copyMode) : [];
  const progBookOptions = SUBJECT_BOOK_OPTIONS[progSubject] || [{ id: 'all', title: 'همه مباحث' }];
  const progChapterOptions = getChaptersForSubjectAndBook(progSubject, progBook);
  const activePaths = useMemo(() => activeStudyPaths(studyPaths), [studyPaths]);
  const archived = useMemo(() => archivedStudyPaths(studyPaths), [studyPaths]);
  const addPaths = useMemo(() => activeStudyPaths(studyPaths, addSubject || undefined), [studyPaths, addSubject]);

  const groups = useMemo(
    () =>
      [...KONKOOR_SUBJECTS, ...FINAL_SUBJECTS]
        .map((subject) => ({
          subject,
          paths: activePaths.filter((path) => path.subject === subject.id),
        }))
        .filter((group) => group.paths.length > 0),
    [activePaths]
  );

  const editorMoveDays = useMemo(
    () => getWeekDays(selectedDay).map((date) => ({ iso: date.iso, label: formatPersianDate(date.iso, 'weekday') })),
    [selectedDay]
  );

  function flattenItemsFor(dayPlans: DailyPlan[]): PlanItem[] {
    return dayPlans
      .slice()
      .sort((a, b) => (b.updated_at || b.created_at || 0) - (a.updated_at || a.created_at || 0))
      .flatMap((plan) => plan.items || []);
  }

  const savePlanItems = (items: PlanItem[]) => {
    onSavePlan({ ...todayPlan, items, updated_at: Date.now() });
  };

  const handleCycleItem = (index: number) => {
    playTap();
    const item = todayPlan.items[index];
    if (!item) return;
    savePlanItems(
      todayPlan.items.map((current, i) =>
        i === index ? withPlanItemStatus(current, nextPlanItemStatus(planItemStatus(current))) : current
      )
    );
  };

  const handleAddItem = (event: React.FormEvent) => {
    event.preventDefault();
    const text = newTaskText.trim();
    if (!text) return;
    playTap();
    const selectedPath = addDetailsOpen ? findStudyPath(studyPaths, addPathId) : undefined;
    const subject = addDetailsOpen ? selectedPath?.subject || addSubject || undefined : undefined;
    const target = addDetailsOpen ? toInt(addAmount, 0) : 0;
    const minutes = addDetailsOpen ? toInt(addMinutes, 0) : 0;
    const item: PlanItem = {
      ...inferTask(text,studyPaths,subject),
      id: uid(),
      text,
      done: false,
      status: 'unread',
      ...(subject ? { subject } : {}),
      ...(selectedPath ? { pathId: selectedPath.id } : {}),
      ...(target > 0 ? { targetAmount: target, targetUnit: (addUnit || 'عدد').trim() } : {}),
      ...(minutes > 0 ? { plannedMinutes: Math.min(720, minutes) } : {}),
      ...(addDetailsOpen && addPriority ? { priority: addPriority } : {}),
      ...(isSelectedDayOff ? { holidayStudy: true } : {}),
    };
    savePlanItems([...todayPlan.items, item]);
    setNewTaskText('');
    setAddAmount('');
  };

  const applyMovedPlans = (basePlans: DailyPlan[], updated: PlanItem, move: PlanMoveIntent) => {
    if (!editor) return;
    const nextItems = todayPlan.items.map((item, index) => (index === editor.index ? updated : item));
    const activeDayPlan: DailyPlan = { ...todayPlan, items: nextItems, updated_at: Date.now() };
    const hasCanonical = basePlans.some((plan) => plan.id === activeDayPlan.id);
    const mergedBase = hasCanonical
      ? basePlans.map((plan) => (plan.id === activeDayPlan.id ? activeDayPlan : plan))
      : [...basePlans, activeDayPlan];
    const moved = movePlanItem(
      mergedBase,
      {
        itemId: updated.id || '',
        fromDay: selectedDay,
        fromIndex: editor.index,
        toDay: move.toDay,
        toIndex: move.toIndex,
      },
      {
        idFactory: uid,
        isHolidayDay: (day) => normalizedDaysOff.includes(normalizeStudyDay(day)),
      }
    );
    if (!moved.length) return;
    if (onSavePlans) onSavePlans(moved);
    else moved.forEach((plan) => onSavePlan(plan));
    if (normalizeStudyDay(move.toDay) !== selectedDay) setSelectedDay(normalizeStudyDay(move.toDay));
  };

  const handleSaveEditedItem = (updated: PlanItem, move?: PlanMoveIntent) => {
    if (!editor) return;
    playTap();
    if (!updated.id) updated = { ...updated, id: uid() };
    if (move) applyMovedPlans(plans, updated, move);
    else {
      savePlanItems(todayPlan.items.map((item, index) => (index === editor.index ? updated : item)));
    }
    setEditor(null);
  };

  const handleDeleteEditedItem = () => {
    if (!editor) return;
    playTap();
    savePlanItems(todayPlan.items.filter((_, index) => index !== editor.index));
    setEditor(null);
  };

  const handleStartItem = (item: PlanItem, index: number) => {
    if (!onTask) return;
    const path = findStudyPath(studyPaths, item.pathId);
    const subject = path?.subject || item.subject || undefined;
    playTap();
    onTask({
      planDay: selectedDay,
      itemId: item.id,
      text: item.text,
      subject,
      pathId: path?.id || item.pathId,
      pathName: path?.name,
      targetAmount: item.targetAmount,
      targetUnit: item.targetUnit,
      plannedMinutes: item.plannedMinutes || path?.defaultMinutes,
      priority: item.priority,
    });
  };

  const handleStartPath = (path: StudyPath) => {
    if (!onTask) return;
    playTap();
    onTask({
      subject: path.subject,
      pathId: path.id,
      pathName: path.name,
      text: `ادامه ${path.name}`,
      plannedMinutes: path.defaultMinutes,
    });
  };

  const handleCreatePath = (event: React.FormEvent) => {
    event.preventDefault();
    const name = pathName.trim();
    if (!name) {
      setPathError('اسم مسیر را بنویس؛ مثلاً «آی‌کیو پایه» یا «کلاس فراهانی».');
      return;
    }
    playTap();
    const path = createStudyPath({
      subject: pathSubject,
      name,
      lastPosition: pathPosition,
      defaultMinutes: toInt(pathMinutes, 0),
    });
    onSaveStudyPaths?.(upsertStudyPath(studyPaths, path));
    setPathName('');
    setPathPosition('');
    setPathMinutes('');
    setPathError('');
    setOpenPathSubjects((prev) => ({ ...prev, [pathSubject]: true }));
  };

  const beginEditPath = (path: StudyPath) => {
    playTap();
    setEditingPathId(path.id);
    setPathEditName(path.name);
    setPathEditSubject(path.subject);
    setPathEditPosition(path.lastPosition);
    setPathEditMinutes(path.defaultMinutes ? String(path.defaultMinutes) : '');
  };

  const handleSavePathEdit = (event: React.FormEvent, id: string) => {
    event.preventDefault();
    if (!pathEditName.trim()) return;
    playTap();
    onSaveStudyPaths?.(
      updateStudyPath(studyPaths, id, {
        name: pathEditName,
        subject: pathEditSubject,
        lastPosition: pathEditPosition,
        defaultMinutes: toInt(pathEditMinutes, 0),
      })
    );
    setEditingPathId(null);
  };

  const handleArchivePath = (id: string, archivedFlag: boolean) => {
    playTap();
    onSaveStudyPaths?.(setStudyPathArchived(studyPaths, id, archivedFlag));
    if (editingPathId === id) setEditingPathId(null);
  };

  const handleImportPlan = (days: ImportedPlanDay[], copying=false) => {
    if (!days.length) return;
    const now = Date.now();
    const planMap = new Map<string, DailyPlan>();
    const freshItem = (text:string):PlanItem => {
      const source=copying ? todayPlan.items.find(i=>i.text.trim()===text && planItemStatus(i)!=='full') : undefined;
      const {reviewKeys,completedDay,progressAmount,startedAt,holidayStudy,...details}=source || inferTask(text,studyPaths);
      return {...details,id:uid(),text,done:false,status:'unread'};
    };
    const changed: DailyPlan[] = [];
    for (const incoming of days) {
      const day = normalizeStudyDay(incoming.day);
      if (!day) continue;
      const existing = planMap.get(day) || mergePlansForDay(plansByDay,day);
      if (existing) {
        const seen = new Set(existing.items.map((i) => i.text.trim()));
        const added = incoming.items
          .map((text) => text.trim())
          .filter((text) => text && !seen.has(text))
          .map(freshItem);
        const merged: DailyPlan = {
          ...existing,
          wake_time: incoming.wake_time || existing.wake_time,
          items: [...existing.items, ...added],
          updated_at: now,
        };
        planMap.set(day, merged);
        changed.push(merged);
      } else {
        const created: DailyPlan = {
          id: uid(),
          day,
          wake_time: incoming.wake_time || '',
          items: incoming.items
            .map((text) => text.trim())
            .filter(Boolean)
            .map(freshItem),
          created_at: now,
          updated_at: now,
          device_id: 'client',
          deleted_at: null,
        };
        planMap.set(day, created);
        changed.push(created);
      }
    }
    if (!changed.length) return;
    if (onSavePlans) onSavePlans(changed);
    else changed.forEach((p) => onSavePlan(p));
    setImportOpen(false);
  };

  const handleAddProgressEntry = (event: React.FormEvent) => {
    event.preventDefault();
    playTap();
    const now = Date.now();
    const typedNote = progNote.trim();
    let chapter = progChapter || (looksLikeChapterPosition(typedNote) ? typedNote : '');
    if (chapter && progBook !== 'all' && !extractGrade(chapter)) chapter = `${progBook}: ${chapter}`;
    if (progBook !== 'all' || extractGrade(chapter)) {
      const resolvedIndex = findChapterIndex(progChapterOptions, chapter);
      if (resolvedIndex >= 0) chapter = progChapterOptions[resolvedIndex];
    }
    onAddProgress({
      id: uid(),
      created_at: now,
      updated_at: now,
      deleted_at: null,
      device_id: 'client',
      day: selectedDay,
      subject: progSubject,
      chapter: chapter || 'مبحث عمومی',
      note: typedNote,
    });
    setProgChapter('');
    setProgNote('');
  };

  const handleAddQuickNote = (event: React.FormEvent) => {
    event.preventDefault();
    if (!newNoteText.trim()) return;
    playTap();
    const now = Date.now();
    onAddNote({
      id: uid(),
      created_at: now,
      updated_at: now,
      deleted_at: null,
      device_id: 'client',
      day: selectedDay,
      text: newNoteText.trim(),
      ts: now,
    });
    setNewNoteText('');
  };

  const todaySessions = sessions.filter((s) => !s.deleted_at && normalizeStudyDay(s.day) === selectedDay);
  const totalMinutes = Math.round(todaySessions.reduce((sum, s) => sum + s.seconds, 0) / 60);
  const totalCorrect = todaySessions.reduce((sum, s) => sum + s.correct, 0);
  const totalWrong = todaySessions.reduce((sum, s) => sum + s.wrong, 0);
  const totalBlank = todaySessions.reduce((sum, s) => sum + s.blank, 0);
  const totalTests = totalCorrect + totalWrong + totalBlank;
  const masteryPercent = calcKonkoorPercent(totalCorrect, totalWrong, totalBlank);
  const todayProgressList = progressList.filter((p) => !p.deleted_at && normalizeStudyDay(p.day) === selectedDay);
  const todayNotesList = notes.filter((n) => !n.deleted_at && normalizeStudyDay(n.day) === selectedDay);
  const selectedPath = addDetailsOpen ? findStudyPath(studyPaths, addPathId) : undefined;

  return (
    <div className="plan-view space-y-3 sm:space-y-4 animate-in fade-in duration-150">
      {/* Compact planner hero */}
      <section className="plan-banner relative overflow-hidden rounded-[22px] border-2 px-3.5 py-3 sm:px-4 sm:py-3.5">
        <div className="relative z-10 flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <CalendarCheck className="h-5 w-5 shrink-0 text-[var(--plan-ink)]" strokeWidth={2.3} aria-hidden="true" />
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black leading-6 text-[var(--plan-ink)] sm:text-lg">برنامه روزانه</h1>
              <p className="mt-0.5 truncate text-[10.5px] font-semibold text-[var(--plan-ink)]/75 sm:text-[11px]">
                {formatPersianDate(selectedDay, 'weekday')}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                playTap();
                setImportOpen(true);
              }}
              className="plan-banner-action"
              title="ثبت برنامه از عکس"
              aria-label="ثبت برنامه از عکس"
            >
              <Camera className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={2.3} />
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenTimeWheelModal(todayPlan.wake_time || '05:00', selectedDay);
              }}
              className="plan-banner-action"
              title={todayPlan.wake_time ? `بیدارباش: ${faNum(todayPlan.wake_time)}` : 'ثبت ساعت بیدارباش'}
              aria-label={todayPlan.wake_time ? `تنظیم ساعت بیدارباش، ${faNum(todayPlan.wake_time)}` : 'ثبت ساعت بیدارباش'}
            >
              <Clock className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={2.3} />
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                setSection('today');
                setCalendarOpen((value) => !value);
              }}
              aria-expanded={calendarOpen}
              aria-controls="plan-calendar"
              className="plan-banner-action"
              title="تقویم ماه"
              aria-label="باز و بسته کردن تقویم ماه"
            >
              <CalendarDays className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={2.3} />
            </button>
          </div>
        </div>
      </section>

      {/* Primary navigation: three clear jobs */}
      <div className="plan-tabs grid grid-cols-3 gap-1 rounded-2xl p-1.5 text-xs font-bold" role="tablist" aria-label="بخش‌های برنامه">
        {([
          { id: 'today' as const, label: 'امروز', icon: CalendarCheck },
          { id: 'paths' as const, label: 'مسیرها', icon: BookOpen },
          { id: 'week' as const, label: 'هفته', icon: CalendarDays },
        ]).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={section === tab.id}
              aria-pressed={section === tab.id}
              onClick={() => {
                playTap();
                setSection(tab.id);
                if (tab.id !== 'today') setCalendarOpen(false);
              }}
              className="plan-tab min-h-11 rounded-xl transition-all cursor-pointer text-xs inline-flex items-center justify-center gap-1.5"
            >
              <Icon size={15} aria-hidden="true" />
              {tab.label}
              {tab.id === 'today' && summary.total > 0 && (
                <span className="plan-tab-count">{faNum(summary.full)}/{faNum(summary.total)}</span>
              )}
            </button>
          );
        })}
      </div>

      {section === 'today' && calendarOpen && (
        <div id="plan-calendar" className="plan-calendar-wrap">
          <PersianCalendar
            selectedDate={selectedDay}
            onSelectDate={(date) => {
              setSelectedDay(date);
              setCalendarOpen(false);
            }}
            dayStatusMap={dayStatusMap}
            daysOff={normalizedDaysOff}
            onToggleDayOff={onToggleDayOff}
            soundEnabled={soundEnabled}
          />
        </div>
      )}

      {section !== 'paths' && reviewFlags && toggleReview && <ChapterSuggestions studyPaths={studyPaths} sessions={sessions} plans={plans} flags={reviewFlags} toggle={toggleReview} save={onSavePlan} />}
      {section === 'today' && (
        <>
          <section className="editorial-card plan-today-card p-3.5 sm:p-4 space-y-3" aria-label="کارهای روز">
            <div className="plan-today-head flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-black text-[var(--ink-primary)]">
                  کارهای {selectedDay === today ? 'امروز' : formatPersianDate(selectedDay, 'weekday')}
                </h2>
                <p className="mt-1 text-[11px] font-semibold text-[var(--ink-muted)]">
                  {summary.total === 0
                    ? 'برنامه‌ات را ساده بنویس؛ جزئیات را بعداً هم می‌توانی اضافه کنی.'
                    : [
                        summary.plannedMinutes > 0 ? `${planMinutesText(summary.plannedMinutes)} برنامه` : '',
                        `${faNum(summary.total)} پارت`,
                      ].filter(Boolean).join(' · ')}
                </p>
              </div>
              {summary.total > 0 && (
                <div className="plan-status-counts" aria-label="وضعیت کارها">
                  <span className="is-full">✓ {faNum(summary.full)} کامل</span>
                  <span className="is-partial">◐ {faNum(summary.partial)} ناقص</span>
                  <span className="is-unread">○ {faNum(summary.unread)} نخونده</span>
                </div>
              )}
            </div>

            {summary.total > 0 && (
              <div
                className="plan-progress w-full h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={summary.percent}
                aria-label="پیشرفت وزنی برنامه روز"
              >
                <div className="plan-progress-fill h-full bg-[var(--accent)] rounded-full transition-all duration-300" style={{ width: `${summary.percent}%` }} />
              </div>
            )}

            <div className="plan-week-strip" role="group" aria-label="روزهای هفته">
              {weekDays.map((day) => {
                const selected = day.iso === selectedDay;
                const isToday = day.iso === today;
                const dayInfo = dayStatusMap[day.iso];
                const isOff = normalizedDaysOff.includes(day.iso);
                return (
                  <button
                    key={day.iso}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`${formatPersianDate(day.iso, 'weekday')}${isToday ? '، امروز' : ''}${isOff ? '، تعطیل' : ''}`}
                    onClick={() => {
                      playTap();
                      setSelectedDay(day.iso);
                      setCalendarOpen(false);
                    }}
                    className={`plan-week-day ${selected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''} ${isOff ? 'is-off' : ''}`}
                  >
                    <span className="plan-week-name">{formatPersianDate(day.iso, 'weekday').split('،')[0]}</span>
                    <b>{faNum(day.dayNum)}</b>
                    <i
                      className={`plan-week-dot ${(dayInfo?.total || 0) > 0 ? 'has-plan' : ''} ${dayInfo?.activity ? 'has-activity' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>

            {isSelectedDayOff && (
              <div className="plan-dayoff-note rounded-xl border border-amber-200/70 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                این روز تعطیل است؛ کارهایی که اینجا اضافه کنی با «می‌خونم» ثبت می‌شوند.
              </div>
            )}

            <form onSubmit={handleAddItem} className="plan-add-form space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newTaskText}
                  onChange={(event) => setNewTaskText(event.target.value)}
                  aria-label="پارت جدید"
                  style={{ minWidth: 0 }}
                  placeholder="چه کاری؟ مثلاً: ۶۰ تست زیست یا ادامه ویدیو ج۴"
                  className="plan-add-input flex-1 h-10 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-xs text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
                <VoiceMicButton
                  onTranscript={(text) => setNewTaskText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${text}`)}
                  title="گفتن پارت با صدا"
                />
                <button type="submit" className="w-10 h-10 rounded-xl neu-btn-primary flex items-center justify-center shrink-0 cursor-pointer" aria-label="افزودن پارت">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    setAddDetailsOpen((value) => !value);
                  }}
                  aria-expanded={addDetailsOpen}
                  aria-controls="plan-add-details"
                  className="plan-details-toggle"
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  {addDetailsOpen ? 'بستن جزئیات' : 'درس، مسیر، حجم و زمان (اختیاری)'}
                </button>
                {selectedPath?.lastPosition && (
                  <span className="plan-add-last">آخرین موقعیت: {selectedPath.lastPosition}</span>
                )}
              </div>
              {addDetailsOpen && (
                <div id="plan-add-details" className="plan-add-details grid grid-cols-2 gap-2 rounded-2xl p-2.5 sm:grid-cols-4">
                  <label className="planner-field">
                    <span>درس</span>
                    <select
                      value={addSubject}
                      onChange={(event) => {
                        setAddSubject(event.target.value);
                        const chosen = findStudyPath(studyPaths, addPathId);
                        if (!event.target.value || (chosen && chosen.subject !== event.target.value)) setAddPathId('');
                      }}
                      className="planner-input"
                    >
                      <option value="">— بدون درس —</option>
                      {[...KONKOOR_SUBJECTS, ...FINAL_SUBJECTS].map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="planner-field">
                    <span>مسیر مطالعه</span>
                    <select
                      value={addPathId}
                      onChange={(event) => {
                        const id = event.target.value;
                        setAddPathId(id);
                        const path = findStudyPath(studyPaths, id);
                        if (path) {
                          setAddSubject(path.subject);
                          if (path.defaultMinutes) setAddMinutes(String(path.defaultMinutes));
                        }
                      }}
                      disabled={!addSubject && addPaths.length === 0}
                      className="planner-input"
                    >
                      <option value="">— بدون مسیر —</option>
                      {addPaths.map((path) => <option key={path.id} value={path.id}>{path.name}</option>)}
                    </select>
                  </label>
                  <label className="planner-field">
                    <span>حجم هدف</span>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        min="1"
                        inputMode="numeric"
                        value={addAmount}
                        onChange={(event) => setAddAmount(event.target.value)}
                        placeholder="۶۰"
                        className="planner-input min-w-0 flex-1 text-center"
                        aria-label="حجم هدف"
                      />
                      <input
                        type="text"
                        value={addUnit}
                        onChange={(event) => setAddUnit(event.target.value)}
                        maxLength={18}
                        className="planner-input w-16 shrink-0 text-center"
                        aria-label="واحد حجم"
                      />
                    </div>
                  </label>
                  <label className="planner-field">
                    <span>زمان (دقیقه)</span>
                    <input
                      type="number"
                      min="1"
                      max="720"
                      step="1"
                      inputMode="numeric"
                      value={addMinutes}
                      onChange={(event) => setAddMinutes(event.target.value)}
                      placeholder="۹۰"
                      className="planner-input text-center"
                    />
                  </label>
                  <div className="col-span-2 sm:col-span-4 flex flex-wrap items-center gap-2">
                    <span className="text-[10.5px] font-bold text-[var(--ink-muted)]">اولویت:</span>
                    <div className="plan-priority-pills flex gap-1" role="group" aria-label="اولویت پارت جدید">
                      {([
                        ['', 'عادی'],
                        ['essential', 'اصلی'],
                        ['extra', 'اضافه'],
                      ] as Array<[PlanPriority | '', string]>).map(([value, label]) => (
                        <button
                          key={value || 'normal'}
                          type="button"
                          aria-pressed={addPriority === value}
                          onClick={() => setAddPriority(value)}
                          className={`plan-pill ${addPriority === value ? 'is-active' : ''}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </form>

            <div className="plan-task-list space-y-1.5">
              {todayPlan.items.length === 0 ? (
                <div className="plan-empty-state">
                  <div className="plan-empty-icon" aria-hidden="true"><CalendarCheck size={20} /></div>
                  <div>
                    <p className="text-xs font-extrabold text-[var(--ink-primary)]">برای این روز هنوز پارتی ننوشتی</p>
                    <p className="mt-1 text-[11px] leading-5 text-[var(--ink-muted)]">بالا بنویس «۶۰ تست زیست» و ذخیره کن؛ فقط همین.</p>
                  </div>
                </div>
              ) : (
                todayPlan.items.map((item, index) => {
                  const status = planItemStatus(item);
                  const isFull = status === 'full';
                  return (
                    <div key={item.id || index} className={`plan-task plan-task-row p-2 rounded-xl border flex items-center gap-2 ${isFull ? 'is-done' : ''} is-${status}`}>
                      <PlanStatusButton
                        status={status}
                        onCycle={() => handleCycleItem(index)}
                        ariaLabel={`وضعیت «${item.text || 'پارت بدون عنوان'}»: ${status === 'full' ? 'کامل' : status === 'partial' ? 'ناقص' : 'نخونده'}؛ برای تغییر بزن`}
                      />
                      <button
                        type="button"
                        className="plan-task-main text-right flex-1 cursor-pointer min-w-0"
                        onClick={() => {
                          playTap();
                          setEditor({ index, item });
                        }}
                        aria-label={`ویرایش جزئیات ${item.text || 'پارت بدون عنوان'}`}
                      >
                        <span className={`block text-xs leading-5 truncate ${isFull ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-primary)] font-bold'}`}>
                          {item.text || 'پارت بدون عنوان'}
                        </span>
                        <PlanTaskMeta item={item} paths={studyPaths} />
                      </button>
                      {!isFull && onTask && item.text.trim() && (
                        <button
                          type="button"
                          className="plan-task-timer"
                          aria-label={`شروع تایمر برای ${item.text}`}
                          title="شروع تایمر برای این پارت"
                          onClick={() => handleStartItem(item, index)}
                        >
                          <Play size={15} fill="currentColor" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        className="plan-task-more"
                        aria-label={`جزئیات بیشتر ${item.text || 'پارت بدون عنوان'}`}
                        title="جزئیات و جابه‌جایی"
                        onClick={() => {
                          playTap();
                          setEditor({ index, item });
                        }}
                      >
                        <SlidersHorizontal size={14} aria-hidden="true" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <details
              className="plan-tools yar-details"
              onToggle={(event) => setToolsOpen(event.currentTarget.open)}
            >
              <summary>
                <span>ابزارها، کپی و پیشنهاد برنامه</span>
                <span className="yar-summary-icon" aria-hidden="true"><ChevronDown size={16} /></span>
              </summary>
              {toolsOpen && (
                <div className="plan-tools-body space-y-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      onAiSuggestPlan();
                    }}
                    className="w-full h-9 rounded-xl neu-btn-secondary text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer text-[var(--accent-ink)]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>پیشنهاد برنامه هوشمند با AI</span>
                  </button>
                  {summary.total > summary.full && (
                    <div className="transfer-pages">
                      <section>
                        <h3>اولویت‌های {formatPersianDate(selectedDay, 'short')}</h3>
                        <p>با پیکان، کار دلخواهت را به اول فهرست ببر.</p>
                        <ol>
                          {todayPlan.items.map((item, i) =>
                            planItemStatus(item) !== 'full' ? (
                              <li key={item.id || i}>
                                <span>{item.text || 'پارت بدون عنوان'}</span>
                                {i === 0 ? (
                                  <strong>اولویت اول</strong>
                                ) : (
                                  <button
                                    type="button"
                                    aria-label={`انتقال ${item.text} به اول فهرست`}
                                    onClick={() =>
                                      onSavePlan({
                                        ...todayPlan,
                                        updated_at: Date.now(),
                                        items: [item, ...todayPlan.items.filter((_, j) => j !== i)],
                                      })
                                    }
                                  >
                                    <ArrowUpToLine size={18} aria-hidden="true" />
                                  </button>
                                )}
                              </li>
                            ) : null
                          )}
                        </ol>
                      </section>
                      <section>
                        <h3>کپی برای روزهای بعد</h3>
                        <p>برنامهٔ اصلی حفظ می‌شود. روزهای تعطیل و کارهای تکراری رد می‌شوند.</p>
                        <div role="group" aria-label="شیوهٔ کپی" className="transfer-modes">
                          {[['next', 'روز بعد'], ['split', 'تقسیم در ۳ روز'], ['repeat', 'تکرار در ۳ روز']].map(([mode, title]) => (
                            <button type="button" key={mode} aria-pressed={copyMode === mode} onClick={() => setCopyMode(mode)}>{title}</button>
                          ))}
                        </div>
                        <div aria-live="polite" className="transfer-preview">
                          {preview.length
                            ? preview.map((p) => (
                                <div key={p.day}>
                                  <bdi dir="ltr">{formatPersianDate(p.day, 'short')}</bdi>
                                  <span>{p.items.join('، ')}</span>
                                </div>
                              ))
                            : 'کاری برای افزودن باقی نمانده.'}
                        </div>
                        {!!preview.length && (
                          <button type="button" className="transfer-confirm" onClick={() => handleImportPlan(preview,true)}>
                            <Copy size={17} aria-hidden="true" />تأیید و کپی
                          </button>
                        )}
                      </section>
                    </div>
                  )}
                </div>
              )}
            </details>
          </section>

          <details
            className="editorial-card plan-more yar-details"
            onToggle={(event) => setChapterOpen(event.currentTarget.open)}
          >
            <summary>
              <span className="plan-more-title"><BookOpen size={16} aria-hidden="true" /> نقشه پیشرفت فصل‌ها</span>
              <span className="yar-summary-icon" aria-hidden="true"><ChevronDown size={16} /></span>
            </summary>
            {chapterOpen && (
              <div id="plan-chapter-coverage" className="pt-3">
                <ChapterCoverage
                  entries={progressList}
                  sessions={sessions}
                  day={selectedDay}
                  skippedChapters={skippedChapters}
                  onToggleSkippedChapter={onToggleSkippedChapter}
                  soundEnabled={soundEnabled}
                />
              </div>
            )}
          </details>

          <details
            className="editorial-card plan-more yar-details"
            onToggle={(event) => setExtraOpen(event.currentTarget.open)}
          >
            <summary>
              <span className="plan-more-title"><StickyNote size={16} aria-hidden="true" /> ثبت پیشرفت، یادداشت و خلاصهٔ روز</span>
              <span className="yar-summary-icon" aria-hidden="true"><ChevronDown size={16} /></span>
            </summary>
            {extraOpen && (
              <div className="plan-extra-grid pt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 pb-2 border-b border-[var(--border-hairline)]">
                    <BookOpen className="w-4 h-4 text-[var(--accent-ink)]" />
                    <h3 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">ثبت پیشرفت فصول</h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" aria-label="آخرین مبحث خوانده‌شده در هر درس">
                    {subjectPreviews.map((entry) => (
                      <article key={entry.subject} className="plan-snippet rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <Subject3DIcon subject={getSubject(entry.subject)} size="xs" />
                          <strong className="text-xs">{getSubject(entry.subject).name}</strong>
                          <span className="text-[10px] text-[var(--ink-muted)] mr-auto">{formatPersianDate(entry.day, 'short')}</span>
                        </div>
                        <p className="text-xs font-bold leading-6 break-words">{entry.chapter}</p>
                        {entry.note && <p className="text-xs leading-6 text-[var(--ink-muted)] break-words">{entry.note}</p>}
                      </article>
                    ))}
                  </div>
                  <form onSubmit={handleAddProgressEntry} className="space-y-2.5 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={progSubject}
                        onChange={(event) => {
                          const nextSubject = event.target.value;
                          setProgSubject(nextSubject);
                          setProgBook(defaultBookFor(nextSubject));
                          setProgChapter('');
                        }}
                        className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-bold"
                      >
                        <optgroup label="دروس اختصاصی">
                          {KONKOOR_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </optgroup>
                        <optgroup label="دروس عمومی">
                          {FINAL_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </optgroup>
                      </select>
                      <select
                        value={progBook}
                        onChange={(event) => {
                          setProgBook(event.target.value);
                          setProgChapter('');
                        }}
                        aria-label="کتاب و پایه"
                        className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                      >
                        {progBookOptions.map((book) => <option key={book.id} value={book.id}>{book.title}</option>)}
                      </select>
                    </div>
                    <select
                      value={progChapter}
                      onChange={(event) => setProgChapter(event.target.value)}
                      aria-label="فصل"
                      className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                    >
                      <option value="">— انتخاب فصل —</option>
                      {progChapterOptions.map((ch, idx) => <option key={idx} value={ch}>{ch}</option>)}
                    </select>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={progNote}
                        onChange={(event) => setProgNote(event.target.value)}
                        placeholder="توضیح یا موقعیت: گ۳ ف۴…"
                        className="flex-1 h-9 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                      />
                      <button type="submit" className="h-9 px-3.5 rounded-xl neu-btn-primary font-bold flex items-center gap-1 cursor-pointer shrink-0">
                        <Plus className="w-3.5 h-3.5" />
                        <span>ثبت</span>
                      </button>
                    </div>
                  </form>
                  <div className="space-y-1.5 pt-2 border-t border-[var(--border-hairline)] max-h-48 overflow-y-auto">
                    {todayProgressList.length === 0 ? (
                      <p className="text-center py-3 text-xs text-[var(--ink-muted)]">برای این روز پیشرفتی ثبت نشده است.</p>
                    ) : (
                      todayProgressList.map((p) => {
                        const subj = getSubject(p.subject);
                        return (
                          <div key={p.id} className="p-2.5 rounded-xl editorial-card-subtle flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <Subject3DIcon subject={subj} size="xs" />
                              <div className="min-w-0">
                                <span className="font-bold text-xs text-[var(--ink-primary)] block truncate">{subj.name} — {p.chapter}</span>
                                {p.note && <p className="text-[10.5px] text-[#767C86] truncate">{p.note}</p>}
                              </div>
                            </div>
                            <AnimatedDeleteButton onDelete={() => onDeleteProgress(p.id)} size="sm" title="حذف" />
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 pb-2 border-b border-[var(--border-hairline)]">
                      <StickyNote className="w-4 h-4 text-[var(--accent-ink)]" />
                      <h3 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">یادداشت‌های سریع</h3>
                    </div>
                    <form onSubmit={handleAddQuickNote} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newNoteText}
                        onChange={(event) => setNewNoteText(event.target.value)}
                        placeholder="نکته یا تذکر…"
                        className="flex-1 h-9 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-xs"
                      />
                      <button type="submit" className="w-9 h-9 rounded-xl neu-btn-primary flex items-center justify-center shrink-0 cursor-pointer" aria-label="افزودن یادداشت">
                        <Plus className="w-4 h-4" />
                      </button>
                    </form>
                    <div className="space-y-1.5">
                      {todayNotesList.length === 0 ? (
                        <p className="text-center py-2.5 text-xs text-[#767C86]">یادداشتی ثبت نشده است.</p>
                      ) : (
                        todayNotesList.map((note) => (
                          <div key={note.id} className="p-2.5 rounded-xl editorial-card-subtle flex items-center justify-between gap-2">
                            <span className="text-xs text-[var(--ink-primary)]">{note.text}</span>
                            <AnimatedDeleteButton onDelete={() => onDeleteNote(note.id)} size="sm" title="حذف" />
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="plan-summary-heading text-xs sm:text-sm font-extrabold text-[var(--ink-primary)] pb-2 border-b border-[var(--border-hairline)]">
                      <span className="plan-heading-mark">خلاصه عملکرد {formatPersianDate(selectedDay, 'short')}</span>
                    </h3>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 rounded-xl editorial-card-subtle flex items-center justify-between">
                        <span className="text-[#767C86]">مطالعه</span>
                        <span className="font-mono font-bold tabular-nums" dir="ltr">{fmtHM(totalMinutes)}</span>
                      </div>
                      <div className="p-2.5 rounded-xl editorial-card-subtle flex items-center justify-between">
                        <span className="text-[#767C86]">تست‌ها</span>
                        <span className="font-mono font-bold tabular-nums">{faNum(totalTests)}</span>
                      </div>
                      <div className="p-2.5 rounded-xl editorial-card-subtle flex items-center justify-between">
                        <span className="text-[#767C86]">درست/غلط</span>
                        <span className="font-mono font-bold tabular-nums">{faNum(totalCorrect)}/{faNum(totalWrong)}</span>
                      </div>
                      <div className="p-2.5 rounded-xl editorial-card-subtle flex items-center justify-between">
                        <span className="text-[#767C86]">درصد</span>
                        <span className="font-mono font-black text-[var(--accent-ink)] tabular-nums">
                          {totalTests > 0 ? fmtPercent(masteryPercent) : '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </details>
        </>
      )}

      {section === 'paths' && (
        <div className="plan-paths space-y-3">
          <section className="editorial-card p-3.5 sm:p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-[var(--ink-primary)]">مسیرهای مطالعه</h2>
                <p className="mt-1 text-[11px] leading-5 text-[var(--ink-muted)]">
                  برای هر درس منبع‌های مستقل بساز؛ آخرین جایی که رسیدی همین‌جا می‌ماند و با «ادامه» تایمر از همان درس و مسیر پر می‌شود.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreatePath} className="plan-path-form rounded-2xl p-2.5 space-y-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <label className="planner-field sm:col-span-3">
                  <span>درس</span>
                  <select value={pathSubject} onChange={(event) => setPathSubject(event.target.value)} className="planner-input">
                    <optgroup label="دروس اختصاصی">
                      {KONKOOR_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </optgroup>
                    <optgroup label="دروس عمومی">
                      {FINAL_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </optgroup>
                  </select>
                </label>
                <label className="planner-field sm:col-span-4">
                  <span>اسم مسیر</span>
                  <input
                    type="text"
                    value={pathName}
                    onChange={(event) => {
                      setPathName(event.target.value);
                      if (pathError) setPathError('');
                    }}
                    maxLength={80}
                    placeholder="مثلاً: آی‌کیو پایه، کلاس فراهانی"
                    className="planner-input"
                  />
                </label>
                <label className="planner-field sm:col-span-3">
                  <span>آخرین موقعیت <small>اختیاری</small></span>
                  <input
                    type="text"
                    value={pathPosition}
                    onChange={(event) => setPathPosition(event.target.value)}
                    maxLength={200}
                    placeholder="تست ۴۸۲، جلسه ۸، صفحه ۳۰…"
                    className="planner-input"
                  />
                </label>
                <label className="planner-field sm:col-span-2">
                  <span>زمان معمول <small>دقیقه</small></span>
                  <input
                    type="number"
                    min="1"
                    max="720"
                    step="1"
                    inputMode="numeric"
                    value={pathMinutes}
                    onChange={(event) => setPathMinutes(event.target.value)}
                    placeholder="۹۰"
                    className="planner-input text-center"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10.5px] text-[var(--ink-muted)]">
                  اسم مسیر را خودت انتخاب می‌کنی؛ زیست پایه و دوازدهم می‌توانند دو مسیر جدا باشند یا یک مسیر مشترک.
                </span>
                <button type="submit" className="planner-primary-btn min-h-10 px-4">
                  <Plus size={15} aria-hidden="true" />
                  افزودن مسیر
                </button>
              </div>
              {pathError && <p className="planner-field-error" role="alert">{pathError}</p>}
            </form>

            {groups.length === 0 ? (
              <div className="plan-empty-state">
                <div className="plan-empty-icon" aria-hidden="true"><Target size={20} /></div>
                <div>
                  <p className="text-xs font-extrabold text-[var(--ink-primary)]">هنوز مسیری نساخته‌ای</p>
                  <p className="mt-1 text-[11px] leading-5 text-[var(--ink-muted)]">
                    مثلاً برای زیست‌شناسی «آی‌کیو پایه» و «آی‌کیو دوازدهم» را جدا بساز و موقعیت اول هرکدام را بنویس.
                  </p>
                </div>
              </div>
            ) : (
              <div className="plan-path-groups space-y-2">
                {groups.map((group, groupIndex) => {
                  const opened = openPathSubjects[group.subject.id] ?? groupIndex === 0;
                  return (
                    <details
                      key={group.subject.id}
                      className="plan-path-group yar-details"
                      open={opened}
                      onToggle={(event) => {
                        const nextOpen = event.currentTarget.open;
                        setOpenPathSubjects((prev) => {
                          const currentOpen = prev[group.subject.id] ?? groupIndex === 0;
                          if (currentOpen === nextOpen) return prev;
                          return { ...prev, [group.subject.id]: nextOpen };
                        });
                      }}
                    >
                      <summary>
                        <span className="plan-path-group-title">
                          <Subject3DIcon subject={group.subject} size="sm" />
                          <b>{group.subject.name}</b>
                          <small>{faNum(group.paths.length)} مسیر</small>
                        </span>
                        <span className="yar-summary-icon" aria-hidden="true"><ChevronDown size={16} /></span>
                      </summary>
                      <div className="plan-path-list space-y-2 pt-2">
                        {group.paths.map((path) => {
                          const editing = editingPathId === path.id;
                          return (
                            <div key={path.id} className="plan-path-row rounded-2xl p-3">
                              {editing ? (
                                <form onSubmit={(event) => handleSavePathEdit(event, path.id)} className="space-y-2.5">
                                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    <label className="planner-field">
                                      <span>اسم مسیر</span>
                                      <input type="text" value={pathEditName} onChange={(event) => setPathEditName(event.target.value)} maxLength={80} className="planner-input" required />
                                    </label>
                                    <label className="planner-field">
                                      <span>درس</span>
                                      <select value={pathEditSubject} onChange={(event) => setPathEditSubject(event.target.value)} className="planner-input">
                                        {[...KONKOOR_SUBJECTS, ...FINAL_SUBJECTS].map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                                      </select>
                                    </label>
                                    <label className="planner-field">
                                      <span>آخرین موقعیت</span>
                                      <input type="text" value={pathEditPosition} onChange={(event) => setPathEditPosition(event.target.value)} maxLength={200} placeholder="تست ۴۸۲، جلسه ۸…" className="planner-input" />
                                    </label>
                                    <label className="planner-field">
                                      <span>زمان معمول (دقیقه)</span>
                                      <input type="number" min="1" max="720" step="1" inputMode="numeric" value={pathEditMinutes} onChange={(event) => setPathEditMinutes(event.target.value)} placeholder="۹۰" className="planner-input text-center" />
                                    </label>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <button type="submit" className="planner-primary-btn"><Check size={15} aria-hidden="true" />ذخیره</button>
                                    <button type="button" className="planner-ghost-btn" onClick={() => setEditingPathId(null)}><X size={14} aria-hidden="true" />انصراف</button>
                                  </div>
                                </form>
                              ) : (
                                <div className="flex flex-wrap items-center justify-between gap-2.5">
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <b className="text-xs text-[var(--ink-primary)]">{path.name}</b>
                                      {path.defaultMinutes ? <span className="plan-path-chip">{faNum(path.defaultMinutes)} دقیقه</span> : null}
                                    </div>
                                    <p className="mt-1.5 text-[11px] leading-5 text-[var(--ink-muted)]">
                                      {path.lastPosition ? (
                                        <><span className="font-bold text-[var(--ink-secondary)]">آخرین موقعیت: </span>{path.lastPosition}</>
                                      ) : (
                                        'هنوز موقعیتی ثبت نشده؛ با اولین پارت یا ویرایش مسیر اضافه می‌شود.'
                                      )}
                                    </p>
                                    {path.lastUpdatedAt > 0 && (
                                      <span className="mt-1 block text-[10px] text-[var(--ink-muted)]">آخرین به‌روزرسانی: {planTimestampDate(path.lastUpdatedAt)}</span>
                                    )}
                                  </div>
                                  <div className="plan-path-actions flex items-center gap-1.5">
                                    {onTask && (
                                      <button type="button" className="planner-primary-btn min-h-9 px-3" onClick={() => handleStartPath(path)}>
                                        <Play size={14} fill="currentColor" aria-hidden="true" />
                                        ادامه
                                      </button>
                                    )}
                                    <button type="button" className="planner-icon-btn" onClick={() => beginEditPath(path)} aria-label={`ویرایش مسیر ${path.name}`} title="ویرایش مسیر">
                                      <Pencil size={15} />
                                    </button>
                                    <button type="button" className="planner-icon-btn" onClick={() => handleArchivePath(path.id, true)} aria-label={`آرشیو مسیر ${path.name}`} title="آرشیو مسیر">
                                      <Archive size={15} />
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </details>
                  );
                })}
              </div>
            )}
          </section>

          {archived.length > 0 && (
            <details className="editorial-card plan-more yar-details">
              <summary>
                <span className="plan-more-title"><Archive size={16} aria-hidden="true" /> مسیرهای آرشیو‌شده ({faNum(archived.length)})</span>
                <span className="yar-summary-icon" aria-hidden="true"><ChevronDown size={16} /></span>
              </summary>
              <div className="space-y-2 pt-3">
                {archived.map((path) => (
                  <div key={path.id} className="plan-path-row is-archived rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <b className="text-xs text-[var(--ink-primary)]">{getSubject(path.subject).name} · {path.name}</b>
                      <p className="mt-1 text-[11px] text-[var(--ink-muted)]">{path.lastPosition || 'بدون موقعیت ثبت‌شده'}</p>
                    </div>
                    <button type="button" className="planner-ghost-btn" onClick={() => handleArchivePath(path.id, false)}>
                      <ArchiveRestore size={14} aria-hidden="true" />
                      بازگرداندن
                    </button>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {section === 'week' && (
        <WeeklyPlanSheet
          onTask={onTask}
          day={selectedDay}
          plans={plans}
          sessions={sessions}
          daysOff={normalizedDaysOff}
          studyPaths={studyPaths}
          onSave={onSavePlan}
          onSavePlans={onSavePlans}
          soundEnabled={soundEnabled}
        />
      )}

      {editor && (
        <PlanTaskEditor
          isOpen={Boolean(editor)}
          day={selectedDay}
          item={editor.item}
          itemIndex={editor.index}
          paths={studyPaths}
          moveDays={editorMoveDays}
          onClose={() => setEditor(null)}
          onSave={handleSaveEditedItem}
          onDelete={handleDeleteEditedItem}
        />
      )}

      <PlanImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        plans={plans}
        sessions={sessions}
        progressList={progressList}
        onApply={handleImportPlan}
      />
    </div>
  );
};
