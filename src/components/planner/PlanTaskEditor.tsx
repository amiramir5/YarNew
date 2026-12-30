import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarClock, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type { PlanItem, PlanPriority, PlanTaskStatus, StudyPath } from '../../types';
import { FINAL_SUBJECTS, getSubject, KONKOOR_SUBJECTS } from '../../lib/constants';
import { activeStudyPaths, findStudyPath } from '../../lib/studyPaths';
import { withPlanItemStatus } from '../../lib/planMerge';
import { faNum, toInt } from '../../lib/jalali';
import { useModalA11y } from '../../hooks/useModalA11y';

export interface PlanMoveIntent {
  toDay: string;
  /** Zero-based target index; use 99 (or any large number) to append. */
  toIndex: number;
}

export interface PlanTaskEditorProps {
  isOpen: boolean;
  day: string;
  item: PlanItem | null;
  itemIndex?: number;
  paths: StudyPath[];
  moveDays?: Array<{ iso: string; label: string }>;
  onClose: () => void;
  onSave: (item: PlanItem, move?: PlanMoveIntent) => void;
  onDelete?: () => void;
}

const PRIORITY_OPTIONS: Array<{ value: PlanPriority | ''; label: string }> = [
  { value: '', label: 'عادی' },
  { value: 'essential', label: 'اصلی' },
  { value: 'extra', label: 'اضافه' },
];

/**
 * Optional metadata editor for a planned part. Plain text entry never depends
 * on this dialog; it only opens when the student wants to attach a path,
 * target volume, estimated duration, priority, or move the part.
 */
export const PlanTaskEditor: React.FC<PlanTaskEditorProps> = ({
  isOpen,
  day,
  item,
  itemIndex = 0,
  paths,
  moveDays,
  onClose,
  onSave,
  onDelete,
}) => {
  const [text, setText] = useState('');
  const [subject, setSubject] = useState('');
  const [pathId, setPathId] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [targetUnit, setTargetUnit] = useState('تست');
  const [progressAmount, setProgressAmount] = useState('');
  const [plannedMinutes, setPlannedMinutes] = useState('');
  const [priority, setPriority] = useState<PlanPriority | ''>('');
  const [moveDay, setMoveDay] = useState(day);
  const [movePosition, setMovePosition] = useState('1');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setText(item?.text || '');
    setSubject(item?.subject || '');
    const path = findStudyPath(paths, item?.pathId);
    setPathId(path ? path.id : '');
    setTargetAmount(item?.targetAmount ? String(item.targetAmount) : '');
    setTargetUnit(item?.targetUnit || 'تست');
    setProgressAmount(item?.progressAmount !== undefined ? String(item.progressAmount) : '');
    setPlannedMinutes(item?.plannedMinutes ? String(item.plannedMinutes) : '');
    setPriority(item?.priority || '');
    setMoveDay(day);
    setMovePosition(String(Math.min(10, itemIndex + 1)));
    setError('');
    if (!item?.subject && path) setSubject(path.subject);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, item?.id, day, itemIndex]);

  const panelRef = useModalA11y<HTMLDivElement>(isOpen, onClose);

  const subjectPaths = useMemo(() => {
    const active = activeStudyPaths(paths, subject || undefined);
    const current = findStudyPath(paths, pathId);
    if (current && !active.some((path) => path.id === current.id)) return [current, ...active];
    return active;
  }, [paths, subject, pathId]);

  const knownDay = moveDays?.some((d) => d.iso === day) ?? false;
  const dayOptions = useMemo(() => {
    const list = [...(moveDays || [])];
    if (!list.some((d) => d.iso === day)) list.unshift({ iso: day, label: 'همین روز' });
    return list;
  }, [moveDays, day]);

  if (!isOpen) return null;

  const handleSubjectChange = (nextSubject: string) => {
    setSubject(nextSubject);
    const path = findStudyPath(paths, pathId);
    if (!nextSubject || (path && path.subject !== nextSubject)) setPathId('');
  };

  const handlePathChange = (nextPathId: string) => {
    setPathId(nextPathId);
    const path = findStudyPath(paths, nextPathId);
    if (path) {
      setSubject(path.subject);
      if (!plannedMinutes && path.defaultMinutes) setPlannedMinutes(String(path.defaultMinutes));
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanText = text.trim();
    if (!cleanText) {
      setError('متن پارت را بنویس.');
      return;
    }
    const target = toInt(targetAmount, 0);
    const progress = toInt(progressAmount, 0);
    const minutes = toInt(plannedMinutes, 0);
    const selectedPath = findStudyPath(paths, pathId);
    const finalSubject = selectedPath?.subject || subject || undefined;
    const nextBase: PlanItem = {
      ...(item || { done: false, status: 'unread' as PlanTaskStatus }),
      id: item?.id,
      text: cleanText,
      subject: finalSubject,
      pathId: selectedPath?.id,
      targetAmount: target > 0 ? target : undefined,
      targetUnit: target > 0 ? (targetUnit.trim() || 'عدد') : undefined,
      progressAmount: target > 0 && progress > 0 ? Math.min(target, progress) : undefined,
      plannedMinutes: minutes > 0 ? Math.min(720, minutes) : undefined,
      priority: priority || undefined,
      holidayStudy: item?.holidayStudy,
    };
    if (nextBase.progressAmount && nextBase.done === false && !item?.status) {
      Object.assign(nextBase, withPlanItemStatus(nextBase, 'partial'));
    } else if (nextBase.progressAmount && (item?.status === 'unread' || (!item?.status && !item?.done))) {
      Object.assign(nextBase, withPlanItemStatus(nextBase, 'partial'));
    }

    const targetDay = moveDay || day;
    const isEnd = movePosition === 'end';
    const numericPosition = isEnd ? 99 : Math.max(1, toInt(movePosition, itemIndex + 1)) - 1;
    const moved = targetDay !== day || (!isEnd && numericPosition !== itemIndex);
    onSave(nextBase, moved ? { toDay: targetDay, toIndex: numericPosition } : undefined);
  };

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-task-editor-title"
      className="rn-modal-overlay fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="planner-task-editor rn-modal-panel relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl outline-none sm:rounded-3xl"
      >
        <div className="planner-editor-head flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="planner-editor-icon" aria-hidden="true"><SlidersHorizontal size={17} /></span>
            <div>
              <h3 id="plan-task-editor-title" className="text-sm font-black text-[var(--ink-primary)]">جزئیات پارت</h3>
              <p className="mt-0.5 text-[10.5px] text-[var(--ink-muted)]">همه موارد جز متن پارت اختیاری‌اند.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="planner-icon-btn" aria-label="بستن جزئیات پارت">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 text-xs">
          <div className="space-y-4 overflow-y-auto p-4">
          <label className="planner-field block">
            <span>متن پارت</span>
            <textarea
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                if (error) setError('');
              }}
              rows={2}
              maxLength={200}
              autoFocus
              placeholder="مثلاً: ۶۰ تست از گفتار ۲ فصل ۳"
              className="planner-input min-h-[64px] resize-y"
            />
          </label>
          {error && <p className="planner-field-error" role="alert">{error}</p>}

          <div className="planner-editor-grid grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="planner-field block">
              <span>درس <small>اختیاری</small></span>
              <select value={subject} onChange={(event) => handleSubjectChange(event.target.value)} className="planner-input">
                <option value="">— بدون درس مشخص —</option>
                <optgroup label="دروس اختصاصی">
                  {KONKOOR_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
                <optgroup label="دروس عمومی">
                  {FINAL_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              </select>
            </label>

            <label className="planner-field block">
              <span>مسیر مطالعه <small>اختیاری</small></span>
              <select
                value={pathId}
                onChange={(event) => handlePathChange(event.target.value)}
                disabled={!subject && subjectPaths.length === 0}
                className="planner-input"
              >
                <option value="">{subject ? '— بدون مسیر مشخص —' : 'اول درس را انتخاب کن'}</option>
                {subjectPaths.map((path) => (
                  <option key={path.id} value={path.id}>
                    {path.name}{path.archivedAt ? ' (آرشیو)' : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {subject && subjectPaths.length === 0 && (
            <p className="planner-editor-hint">
              برای این درس هنوز مسیری نساخته‌ای. در زبانهٔ «مسیرها» می‌توانی منابعت را اضافه کنی.
            </p>
          )}
          {findStudyPath(paths, pathId)?.lastPosition && (
            <p className="planner-editor-last">
              آخرین موقعیت این مسیر: <b>{findStudyPath(paths, pathId)?.lastPosition}</b>
            </p>
          )}

          <div className="planner-editor-grid grid grid-cols-2 gap-3">
            <label className="planner-field block">
              <span>حجم هدف <small>اختیاری</small></span>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="1"
                  inputMode="numeric"
                  value={targetAmount}
                  onChange={(event) => setTargetAmount(event.target.value)}
                  placeholder="۶۰"
                  className="planner-input min-w-0 flex-1 text-center"
                  aria-label="حجم هدف"
                />
                <input
                  type="text"
                  value={targetUnit}
                  onChange={(event) => setTargetUnit(event.target.value)}
                  maxLength={18}
                  placeholder="تست"
                  className="planner-input planner-unit-input text-center"
                  aria-label="واحد حجم"
                />
              </div>
            </label>

            <label className="planner-field block">
              <span>زمان پیش‌بینی‌شده <small>دقیقه</small></span>
              <input
                type="number"
                min="1"
                max="720"
                step="1"
                inputMode="numeric"
                value={plannedMinutes}
                onChange={(event) => setPlannedMinutes(event.target.value)}
                placeholder="۹۰"
                className="planner-input text-center"
              />
            </label>
          </div>

          {toInt(targetAmount, 0) > 0 && (
            <label className="planner-field block">
              <span>پیشرفت فعلی <small>اختیاری — برای پارت ناقص</small></span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  max={toInt(targetAmount, 0)}
                  inputMode="numeric"
                  value={progressAmount}
                  onChange={(event) => setProgressAmount(event.target.value)}
                  placeholder={`مثلاً ${faNum(Math.min(toInt(targetAmount, 0), Math.max(1, Math.round(toInt(targetAmount, 0) / 2))))}`}
                  className="planner-input min-w-0 flex-1 text-center"
                />
                <span className="text-[11px] font-bold text-[var(--ink-muted)]">از {faNum(toInt(targetAmount, 0))} {targetUnit || 'عدد'}</span>
              </div>
            </label>
          )}

          <div>
            <span className="planner-field-label">اولویت <small>اختیاری</small></span>
            <div className="planner-segmented grid grid-cols-3 gap-1" role="group" aria-label="اولویت پارت">
              {PRIORITY_OPTIONS.map((option) => (
                <button
                  key={option.value || 'normal'}
                  type="button"
                  aria-pressed={priority === option.value}
                  onClick={() => setPriority(option.value)}
                  className={`planner-seg-btn ${priority === option.value ? 'is-active' : ''}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {moveDays && moveDays.length > 1 && (
            <div className="planner-move-box">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold text-[var(--ink-secondary)]">
                <CalendarClock size={14} aria-hidden="true" />
                جابه‌جایی پارت (جایگزین کیبورد برای کشیدن لمسی)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="planner-field block">
                  <span>روز</span>
                  <select value={moveDay} onChange={(event) => setMoveDay(event.target.value)} className="planner-input">
                    {dayOptions.map((option) => (
                      <option key={option.iso} value={option.iso}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label className="planner-field block">
                  <span>جایگاه در روز</span>
                  <select value={movePosition} onChange={(event) => setMovePosition(event.target.value)} className="planner-input">
                    {Array.from({ length: 10 }, (_, index) => (
                      <option key={index} value={String(index + 1)}>
                        {index === 0 ? 'پارت ۱ (اول)' : `پارت ${faNum(index + 1)}`}
                      </option>
                    ))}
                    <option value="end">آخر فهرست</option>
                  </select>
                </label>
              </div>
              {!knownDay && <p className="mt-1 text-[10px] text-[var(--ink-muted)]">این پارت خارج از هفتهٔ نمایش‌داده‌شده است.</p>}
            </div>
          )}
          </div>
          <div className="planner-editor-actions flex flex-wrap items-center justify-between gap-2 pt-1">
            {onDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete();
                  onClose();
                }}
                className="planner-danger-btn"
              >
                <Trash2 size={15} aria-hidden="true" />
                حذف پارت
              </button>
            ) : <span />}
            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} className="planner-ghost-btn">انصراف</button>
              <button type="submit" className="planner-primary-btn">ذخیره</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
