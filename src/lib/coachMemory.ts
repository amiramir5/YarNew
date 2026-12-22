import type { AppSettings } from '../types';

// Extract locally: no second request, no assistant messages or tool responses.
const privateText = /رمز|پسورد|گذرواژه|کد\s*ملی|شماره\s*(?:کارت|تلفن|موبایل)|آدرس|ایمیل|کلید|توکن|password|api.?key|https?:|@|(?:[0-9۰-۹٠-٩][ -]*){8}|[a-z\d_-]{24}/i;
const forget = /ذخیره نکن|یادت نمونه|یادت نماند|به خاطر نسپار|حفظ نکن|فراموش کن|ثبت نکن|نگه ندار/;
const normalize = (text: string) => text.replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s‌]+/g,' ').trim();
const subject = /زیست|ریاضی|فیزیک|شیمی|زمین شناسی|ادبیات|فارسی|عربی|زبان|دینی|دین و زندگی/;

function category(fact: string) {
  if (/^(?:اسمم|اسم من|نامم|نام من) [آ-ی ]{2,30}$/.test(fact)) return 'نام';
  if (/کنکور(?:ی)? (?:سال )?[۱1][۴4][۰-۹0-9]{2}/.test(fact) && /شرکت می|کنکوری |می ?دم|می ?دهم|می ?خونم/.test(fact)) return 'کنکور';
  if (/پیشنهاد نده|تکرار نکن|دوست ندارم|نمی ?خوا[مه]/.test(fact)) return 'ترجیح';
  if (/هدفم|هدف من|هدف اصلی|می ?خوام.*(?:قبول شم|قبول بشم|رتبه|پزشکی|دندان|دارو|مهندسی)/.test(fact)) return 'هدف';
  if (/(?:روزی|هر روز|روزانه|در روز|ساعت مطالعه).*(?:ساعت|دقیقه|[۰-۹0-9])|(?:ساعت|دقیقه).*در روز/.test(fact)) return 'زمان روزانه';
  if (/(?:دهم|یازدهم|دوازدهم)(?:ی? ?ام|ی هستم| هستم)|پایه ?(ام|من)|کلاس (?:دهم|یازدهم|دوازدهم)|پشت کنکوری|فارغ التحصیل/.test(fact)) return 'پایه';
  if (/رشته ?ام|رشته من|رشته م |تجربی می ?خونم/.test(fact)) return 'رشته';
  if (/ترجیح می|دوست دارم|همیشه .*(?:جواب بده|پاسخ بده)|(?:کوتاه|مختصر|خلاصه|مفصل|خودمونی|ساده) (?:جواب بده|پاسخ بده)/.test(fact)) return 'ترجیح';
  const lesson = fact.match(subject)?.[0];
  if (lesson && /ضعیف|قوی|قویم|مشکل دارم|سخته|اذیتم|خوبم|ضعف دارم|قوت منه/.test(fact)) return `درس ${lesson}`;
  if (/(صبح|عصر|شب|ظهر|شنبه|جمعه|هر روز|مدرسه|کلاس|ساعت).*(تمرکز|بهتر|وقت دارم|وقت ندارم|نمی ?تونم|می ?خونم|می ?رم|مدرسه|کلاس دارم|آزادم|سر کار|بیدار می|می ?خوابم)/.test(fact)) return 'برنامه ثابت';
  return '';
}

export function rememberCoachFacts(previous: string, message: string): string {
  if (forget.test(normalize(message)) || privateText.test(message)) return previous;
  let lines = previous ? previous.split('\n') : [];
  const clauses = message.slice(0, 12000)
    .replace(/([۰-۹0-9])\.(?=[۰-۹0-9])/g, '$1٫')
    .split(/[\n.!؛،,]|\s+و\s+(?=هدفم|روزی|روزانه|هر روز|ترجیح|توی? |در |صبح|شب|عصر|رشته|پایه|پشت |یادت|من |برام|برایم|فیزیک|ریاضی|شیمی|زیست)/);
  for (const part of clauses) {
    const text = normalize(part);
    if (!text || text.length > 160 || /[؟?]|امروز|فردا|دیروز|دیشب|امشب|این هفته|مثلا|فرض کن|دوستم|خواهرم|برادرم|^اگه |^اگر |^چطور |^آیا /.test(text)) continue;
    const explicit = /^(?:لطفا[ً]? )?(?:یادت (?:باشه|بمونه|بماند)|به خاطر (?:بسپار|بسپارید)|حفظ کن|یادت نره)\s*[:،]?\s*(?:که )?/;
    const fact = text.replace(explicit, '').replace(/^(?:من |ضمنا |راستی )/, '').split(/ (?:برام |لطفا |برنامه بده|برنامه بچین|چیکار کنم|چی کار کنم)/)[0].trim();
    const key = category(fact) || (explicit.test(text) ? 'یادداشت' : '');
    if (!key || !fact || lines.some(line => normalize(line) === fact || normalize(line).endsWith(`: ${fact}`))) continue;
    const prefix = `${key}: `;
    const index = ['ترجیح','برنامه ثابت','یادداشت'].includes(key) ? -1 : lines.findIndex(line => line.startsWith(prefix));
    const next = [...lines];
    next[index < 0 ? next.length : index] = prefix + fact;
    // Never truncate an existing hand-written preference to fit a new fact.
    if (next.join('\n').length <= 6000) lines = next;
  }
  return lines.join('\n');
}

export function withoutCoachHistory(settings: AppSettings): AppSettings {
  if (!settings || typeof settings !== 'object' || !('coachConversation' in settings)) return settings;
  const {coachConversation, ...rest} = settings;
  let memory = typeof rest.coachMemory === 'string' ? rest.coachMemory : '';
  if (Array.isArray(coachConversation)) {
    const messages = coachConversation.slice(-80)
      .filter(turn => turn?.role === 'user' && typeof turn.text === 'string')
      .map(turn => turn.text.trim());
    // Older versions appended whole preference messages to the editable field.
    for (const message of messages) {
      if (/نمی[‌ ]?خوا[مه]|پیشنهاد نده|تکرار نکن|دوست ندارم|ترجیح می/.test(message)) {
        memory = `\n${memory}\n`.replace(`\n${message}\n`, '\n').trim();
      }
    }
    for (const message of messages) memory = rememberCoachFacts(memory, message);
  }
  return {...rest, coachMemory:memory};
}
