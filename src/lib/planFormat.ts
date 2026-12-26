import type { PlanItem, PlanPriority } from '../types';
import { faNum, formatPersianDate } from './jalali';
import { planItemStatus } from './planMerge';

export const PLAN_PRIORITY_LABELS: Record<PlanPriority, string> = {
  essential: 'اصلی',
  extra: 'اضافه',
};

export function planVolumeText(item: Pick<PlanItem, 'done' | 'status' | 'targetAmount' | 'targetUnit' | 'progressAmount'>): string {
  const target = Number(item.targetAmount);
  if (!Number.isFinite(target) || target <= 0) {
    return planItemStatus(item) === 'partial' ? 'در حال ادامه' : '';
  }
  const unit = (item.targetUnit || 'عدد').trim();
  const progress = Number(item.progressAmount);
  const status = planItemStatus(item);
  if (storedProgressIsUseful(item) && status === 'partial') {
    return `${faNum(Math.min(target, progress))} از ${faNum(target)} ${unit}`;
  }
  return `${faNum(target)} ${unit}`;
}

export function storedProgressIsUseful(
  item: Pick<PlanItem, 'done' | 'status' | 'targetAmount' | 'progressAmount'>
): boolean {
  const target = Number(item.targetAmount);
  const progress = Number(item.progressAmount);
  return Number.isFinite(target) && target > 0 && Number.isFinite(progress) && progress > 0;
}

export function planMinutesText(minutes: number | undefined): string {
  const value = Number(minutes);
  if (!Number.isFinite(value) || value <= 0) return '';
  return `${faNum(Math.round(value))} دقیقه`;
}

export function planTimestampDate(ts: number | undefined): string {
  const value = Number(ts);
  if (!Number.isFinite(value) || value <= 0) return '';
  try {
    return formatPersianDate(new Date(value).toISOString().slice(0, 10), 'short');
  } catch {
    return '';
  }
}
