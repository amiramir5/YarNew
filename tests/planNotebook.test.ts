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
    assert.match(plan, /اهداف \(/);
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
