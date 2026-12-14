import { formatAiHttpError } from './aiErrors';

export function compatibleBaseUrl(base: string): string {
  const url = new URL(base.trim());
  if (url.username || url.password || url.search || url.hash || !['https:', 'http:'].includes(url.protocol)) throw new Error('آدرس پایهٔ سرویس معتبر نیست.');
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('برای سرویس غیرمحلی از HTTPS استفاده کن.');
  const normalized = url.toString().replace(/\/+$/, '').replace(/\/(?:chat\/completions|models)$/, '');
  return url.pathname === '/' ? `${normalized}/v1` : normalized;
}

export async function compatibleRequest(base: string, key: string, path: string, body?: unknown) {
  let response: Response;
  try {
    response = await fetch(`${compatibleBaseUrl(base)}/${path}`, {
      method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${key.trim()}`, ...(body ? {'Content-Type':'application/json'} : {}) },
      ...(body ? {body: JSON.stringify(body)} : {}), signal: AbortSignal.timeout(60_000),
    });
  } catch {
    // Fetch's native message can contain a user-supplied endpoint path.
    throw new Error('اتصال به سرویس برقرار نشد؛ آدرس، شبکه و مجوز CORS را بررسی کن.');
  }
  if (!response.ok) {
    throw new Error(formatAiHttpError(response.status, 'سرویس OpenAI-compatible'));
  }
  return response.json();
}

export async function fetchCompatibleModels(base: string, key: string): Promise<string[]> {
  const data = await compatibleRequest(base, key, 'models');
  const ids = (Array.isArray(data?.data) ? data.data : []).map((m: any) => m?.id).filter((id: unknown): id is string => typeof id === 'string' && id.length > 0);
  return [...new Set<string>(ids)].sort();
}

export async function callCompatibleAi(params: {base: string; key: string; model: string; prompt: string; system?: string; image?: {mimeType:string;data:string}; temperature?:number; maxTokens?:number; json?:boolean}) {
  if (!params.key.trim() || !params.model.trim()) throw new Error('کلید و مدل سرویس را وارد کن.');
  const content = params.image ? [{type:'text',text:params.prompt},{type:'image_url',image_url:{url:`data:${params.image.mimeType};base64,${params.image.data}`}}] : params.prompt;
  const data = await compatibleRequest(params.base, params.key, 'chat/completions', {
    model: params.model, messages: [...(params.system ? [{role:'system',content:params.system}] : []), {role:'user',content}],
    temperature: params.temperature ?? 0.2, ...(params.maxTokens ? {max_tokens:params.maxTokens} : {}), ...(params.json ? {response_format:{type:'json_object'}} : {}),
  });
  const text = data?.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim()) throw new Error('پاسخ متنی از مدل دریافت نشد.');
  return text;
}
