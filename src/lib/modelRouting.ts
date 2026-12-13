import { getStored, getUserScopedKey, setStored } from './storage';
import { callCompatibleAi, fetchCompatibleModels } from './compatibleAi';

export type ModelProvider = 'gemini' | 'openrouter' | 'groq' | 'custom';
export interface ModelTrial { id: string; ms: number; ok: boolean; vision: boolean; testedAt: number; fallback?: boolean; }
const trialKey = (provider: ModelProvider, base: string) => getUserScopedKey(`yarnew_model_trials_${provider}_${encodeURIComponent(base)}`);
export function savedModelTrials(provider: ModelProvider, base = ''): ModelTrial[] {
  return getStored<ModelTrial[]>(trialKey(provider,base), []).filter(t => typeof t.id === 'string' && Number.isFinite(t.ms));
}
export function saveModelTrials(provider: ModelProvider, base: string, trials: ModelTrial[]) {
  return setStored(trialKey(provider,base), trials);
}
export function rankedModels(trials: ModelTrial[], image: boolean): string[] {
  const eligible = [...trials].filter(t => t.ok && (!image || t.vision) && Date.now()-t.testedAt < 7*86400000).sort((a,b) => a.ms-b.ms);
  const first = eligible[0];
  const fallback = eligible.find(t => t.fallback && t.id !== first?.id);
  return [first, fallback, ...eligible.filter(t => t !== first && t !== fallback)].filter((t): t is ModelTrial => !!t).map(t => t.id);
}
export async function discoverModels(provider: ModelProvider, key: string, base = ''): Promise<string[]> {
  if (provider === 'groq' || provider === 'custom') return (await fetchCompatibleModels(provider === 'groq' ? 'https://api.groq.com/openai/v1' : base,key)).filter(id => !/whisper|tts|guard|embed|audio/i.test(id));
  if (provider === 'openrouter') {
    const response = await fetch('https://openrouter.ai/api/v1/models',{signal:AbortSignal.timeout(20000)});
    if (!response.ok) throw new Error('دریافت مدل‌ها ناموفق بود.');
    const data = await response.json();
    return (data.data || []).filter((m:any) => m.id?.endsWith(':free') || (m.pricing?.prompt === '0' && m.pricing?.completion === '0')).map((m:any) => m.id);
  }
  const result: string[] = [];
  let page = '';
  for (let n=0;n<10;n++) {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=100${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`,{headers:{'x-goog-api-key':key},signal:AbortSignal.timeout(20000)});
    if (!response.ok) throw new Error('دریافت مدل‌های Gemini ناموفق بود.');
    const data = await response.json();
    for (const m of data.models || []) if (m.supportedGenerationMethods?.includes('generateContent') && !/embed|audio|tts|image|robotics/i.test(m.name)) result.push(m.name.replace(/^models\//,''));
    page = data.nextPageToken || '';
    if (!page) break;
  }
  return [...new Set(result)];
}
export async function probeModel(provider: ModelProvider, base: string, key: string, id: string, image?: {mimeType:string;data:string}) {
  if (provider !== 'gemini') return callCompatibleAi({base:provider === 'groq' ? 'https://api.groq.com/openai/v1' : provider === 'openrouter' ? 'https://openrouter.ai/api/v1' : base,key,model:id,prompt:image ? 'Name the dominant color of this image in one word.' : 'Reply with only OK.',image,maxTokens:128});
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(id)}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},signal:AbortSignal.timeout(20000),body:JSON.stringify({contents:[{parts:[{text:image ? 'Name the dominant color in one word.' : 'Reply with only OK.'},...(image ? [{inlineData:image}] : [])]}],generationConfig:{maxOutputTokens:128}})});
  if (!response.ok) throw new Error('مدل پاسخ نداد.');
  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p:any) => p.text || '').join('');
  if (!text) throw new Error('پاسخ خالی بود.');
  return text;
}
