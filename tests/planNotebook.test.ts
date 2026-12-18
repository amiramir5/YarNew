import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

describe('Planner notebook redesign contracts', () => {
  it('keeps both hero banners, chapter toggle and the three mobile tabs', () => {
    const plan = fs.readFileSync('src/components/views/PlanView.tsx', 'utf8');
    assert.match(plan, /className="plan-banner relative overflow-hidden rounded-\[22px\] border-2/);
    assert.match(plan, /برنامه روزانه/);
    assert.match(plan, /نقشه پیشرفت فصل‌ها/);
    assert.match(plan, /دهم، یازدهم، دوازدهم/);
    assert.match(plan, /aria-expanded=\{chapterOpen\}/);
    assert.match(plan, /aria-controls="plan-chapter-coverage"/);
    assert.match(plan, /className="plan-tabs lg:hidden grid grid-cols-3/);
    assert.match(plan, /اهداف \(\{doneCount\}\)|اهداف \(/);
    assert.match(plan, /فصول \(/);
    assert.match(plan, /یادداشت و خلاصه/);
  });

  it('orders the top banner action icons for RTL visual left-to-right calendar, clock, camera', () => {
    const plan = fs.readFileSync('src/components/views/PlanView.tsx', 'utf8');
    const camera = plan.indexOf('title="ثبت برنامه از عکس"');
    const clock = plan.indexOf('title={todayPlan.wake_time ?');
    const calendar = plan.indexOf('title="برنامهٔ هفتگی"');
    assert.ok(camera > 0 && clock > camera && calendar > clock);
    assert.match(plan, /<Camera/);
    assert.match(plan, /<Clock/);
    assert.match(plan, /<CalendarDays/);
  });

  it('renders a spiral notebook calendar with scoped teal styling and preserved interactions', () => {
    const calendar = fs.readFileSync('src/components/planner/PersianCalendar.tsx', 'utf8');
    const css = fs.readFileSync('src/index.css', 'utf8');
    assert.match(calendar, /const RING_COUNT = 18;/);
    assert.match(calendar, /className="plan-notebook relative"/);
    assert.match(calendar, /plan-notebook-rings/);
    assert.match(calendar, /plan-calendar-day/);
    assert.match(calendar, /plan-calendar-weekday/);
    assert.match(calendar, /plan-calendar-link/);
    assert.match(calendar, /onToggleDayOff/);
    assert.match(css, /\.plan-view\s*\{[\s\S]*--plan-teal:/);
    assert.match(css, /\.dark \.plan-view\s*\{/);
    assert.match(css, /\.plan-banner\s*\{/);
    assert.match(css, /\.plan-tab\[aria-pressed="true"\]/);
  });
});
