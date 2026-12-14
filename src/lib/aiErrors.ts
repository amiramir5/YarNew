/**
 * Translates raw HTTP failures from AI providers into short, actionable
 * Persian messages. The numeric status is preserved in parentheses so the
 * Gemini fallback/retry heuristics can still detect 404 and 5xx responses.
 */
export function formatAiHttpError(
  status: number,
  providerLabel: string,
  rawMessage?: string
): string {
  if (status === 401 || status === 403) {
    return `کلید یا دسترسی ${providerLabel} پذیرفته نشد (${status}). کلید و مجوز دسترسی را در تنظیمات بررسی کن.`;
  }
  if (status === 404) {
    return `مدل یا سرویس ${providerLabel} پیدا نشد (404). مدل انتخاب‌شده را در تنظیمات بررسی کن.`;
  }
  if (status === 429) {
    return `سهمیه یا محدودیت نرخ ${providerLabel} موقتاً تمام شده است (429). کمی بعد دوباره تلاش کن.`;
  }
  if (status >= 500) {
    return `سرور ${providerLabel} موقتاً دچار اختلال شده است (${status}). کمی بعد دوباره تلاش کن.`;
  }
  if (status === 400) {
    const detail = rawMessage?.trim();
    return `درخواست ارسالی به ${providerLabel} نامعتبر بود (400). مدل و ورودی را بررسی کن.${detail ? ` ${detail}` : ''}`;
  }
  return rawMessage?.trim() || `خطای ${providerLabel} (${status})`;
}
