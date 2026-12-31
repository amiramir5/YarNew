import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

describe('Planner notebook redesign contracts', () => {
  it('shares the selected date and keeps week drafts above the view switch', () => {
    const plan = fs.readFileSync('src/components/views/PlanView.tsx', 'utf8');
    const sheet = fs.readFileSync('src/components/planner/WeeklyPlanSheet.tsx', 'utf8');
    const book = fs.readFileSync('src/components/planner/WeekNotebook.tsx', 'utf8');
    assert.match(plan, /onDayChange=\{setSelectedDay\}/);
    assert.match(plan, /weekDraft, setWeekDraft\] = useDayDraft\(selectedDay/);
    assert.match(plan, /initialDay=\{selectedDay\}/);
    assert.doesNotMatch(sheet, /week-modes|role="tablist"/);
    assert.match(book, /value=\{draft\}/);
    assert.match(book, /editing \? <button className="week-grip"/);
  });
  it('keeps the notebook hero, three primary tabs and the folded chapter map', () => {
    const plan = fs.readFileSync('src/components/views/PlanView.tsx', 'utf8');
    assert.match(plan, /className="plan-banner relative overflow-hidden rounded-\[22px\] border-2/);
    assert.match(plan, /برنامه روزانه/);
    assert.match(plan, /نقشه پیشرفت فصل‌ها/);
    assert.match(plan, /id: 'today' as const, label: 'امروز'/);
    assert.match(plan, /id: 'paths' as const, label: 'مسیرها'/);
    assert.match(plan, /id: 'week' as const, label: 'هفته'/);
    assert.match(plan, /role="group" aria-label="بخش‌های برنامه"/);
    assert.match(plan, /className="plan-tabs grid grid-cols-3/);
    assert.match(plan, /id="plan-chapter-coverage"/);
    assert.ok(plan.indexOf('id="plan-chapter-coverage"') < plan.indexOf('id="plan-calendar"'));
    assert.match(plan, /<ChapterCoverage subject=\{progSubject\} grade=\{progBook\}/);
    assert.ok(plan.indexOf('onSubmit={handleAddProgressEntry}') < plan.indexOf('<ChapterCoverage'));
    assert.match(plan, /onToggle=\{\(event\) => setChapterOpen\(event\.currentTarget\.open\)\}/);
    assert.doesNotMatch(plan, /plan-week-strip/);
    assert.match(plan, /plan-status-counts/);
    assert.match(plan, /plan-task-row/);
    assert.match(plan, /<WeeklyPlanSheet/);
  });

  it('keeps the calendar visible without a toggle and preserves banner camera/clock actions', () => {
    const plan = fs.readFileSync('src/components/views/PlanView.tsx', 'utf8');
    const camera = plan.indexOf('title="ثبت برنامه از عکس"');
    const clock = plan.indexOf('title={todayPlan.wake_time ?');
    assert.ok(camera > 0 && clock > camera);
    assert.match(plan, /<Camera/);
    assert.match(plan, /<Clock/);
    assert.match(plan, /icon: CalendarDays/);
    assert.doesNotMatch(plan, /calendarOpen|setCalendarOpen/);
    assert.match(plan, /\{section === 'today' && \(\s*<div id="plan-calendar" className="plan-calendar-wrap">/);
  });

  it('drives every planner surface from the active app accent theme instead of fixed teal colors', () => {
    const css = fs.readFileSync('src/index.css', 'utf8');
    const planCss = css.slice(css.indexOf('/* ── Planner notebook'));
    assert.match(planCss, /--plan-ink:\s*var\(--accent-ink\)/);
    assert.match(planCss, /--plan-accent:\s*var\(--accent\)/);
    assert.match(planCss, /--plan-on-accent:\s*var\(--accent-on-solid\)/);
    assert.match(planCss, /color-mix\(in srgb,\s*var\(--accent\)/);
    assert.doesNotMatch(planCss, /--plan-teal|--plan-on-teal|#d8f7eb|#c9f1e2|#bcebda|#e0f9f0|#cef2e3|#c1edda/);
    assert.doesNotMatch(planCss, /rgba\(15,\s*80,\s*66/);
    const calendar = fs.readFileSync('src/components/planner/PersianCalendar.tsx', 'utf8');
    assert.doesNotMatch(calendar, /var\(--plan-teal\)|var\(--plan-on-teal\)|#19B889/);
    assert.match(calendar, /var\(--plan-accent\)/);
  });

  it('renders realistic SVG wire rings separated from the banner cards', () => {
    const calendar = fs.readFileSync('src/components/planner/PersianCalendar.tsx', 'utf8');
    const plan = fs.readFileSync('src/components/views/PlanView.tsx', 'utf8');
    const css = fs.readFileSync('src/index.css', 'utf8');
    assert.match(calendar, /const RING_COUNT = 18;/);
    assert.match(calendar, /className="plan-notebook relative"/);
    assert.match(calendar, /plan-notebook-rings/);
    assert.match(calendar, /<linearGradient id="plan-ring-metal"/);
    assert.match(calendar, /className="plan-notebook-ring"[\s\S]*?<path/);
    assert.match(plan, /className="plan-calendar-wrap"[\s\S]*?<PersianCalendar/);
    assert.match(css, /\.plan-calendar-wrap\s*\{\s*padding-top:\s*1\.5rem;/);
    assert.match(css, /\.plan-notebook-rings\s*\{[\s\S]*?top:\s*-27px;/);
    assert.match(calendar, /plan-calendar-day/);
    assert.match(calendar, /plan-calendar-weekday/);
    assert.match(calendar, /plan-calendar-link/);
    assert.match(calendar, /onToggleDayOff/);
    assert.match(css, /\.plan-banner\s*\{[\s\S]*?border-width:\s*2\.5px;/);
    assert.match(css, /\.plan-tab\[aria-pressed="true"\]/);
  });
});
