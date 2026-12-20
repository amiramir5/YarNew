import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DailyPlan, MistakeCard, Session } from '../src/types';
import { cleanupReviewPlans, latestSubjectProgress, sessionProgress, sessionReview } from '../src/lib/studyWorkflow';
import { markNote, noteSegments, similarNotes } from '../src/lib/noteFormatting';
import { compatibleBaseUrl, fetchCompatibleModels } from '../src/lib/compatibleAi';
import { addDays, getWeekDays } from '../src/lib/jalali';
import { parsePlanFromImage } from '../src/lib/ai';
import { getDefaultSettings, loadSettings, saveSettings } from '../src/lib/storage';
import { installLocalStorage } from './idbMockHarness';

const day = '2026-12-12';
function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'p1', created_at: 1000, updated_at: 1000, deleted_at: null, device_id: 'test',
    subject: 'bio', book: 'زیست دوازدهم', chapter: 'فصل ۳', goftar: 'گفتار ۲', seconds: 1800,
    correct: 0, wrong: 0, blank: 0, note: 'مرور جهش', day, type: 'آموزش', ...overrides,
  };
}

test('saved sessions become subject progress and one-week reviews; removed sessions stop being the latest topic', () => {
  const session = makeSession();
  const progress = sessionProgress(session)!;
  assert.equal(progress.chapter, 'فصل ۳');
  assert.match(progress.note, /گفتار ۲.*مرور جهش/);
  const review = sessionReview(session, [], 5000)!;
  assert.equal(review.day, addDays(day, 7));
  assert.equal(review.items.length, 1);
  assert.match(review.items[0].text, /زیست.*دوازدهم.*ف۳.*گ۲/);
  assert.doesNotMatch(review.items[0].text, /فصل ۳|گفتار ۲|مرور جهش/, 'review title keeps numbers only, not chapter names or notes');
  assert.equal(sessionReview(session, [review]), null, 'same session does not schedule duplicate reviews');
  assert.equal(sessionProgress(makeSession({ deleted_at: 2000 })), null);

  const later = makeSession({ id: 'later', created_at: 2000, updated_at: 2000, chapter: 'فصل ۴' });
  assert.equal(latestSubjectProgress([progress], [later], day)[0].chapter, 'فصل ۴');
  assert.equal(latestSubjectProgress([progress], [], day).length, 0, 'orphaned derived progress is not shown');
  const existing: DailyPlan = { ...review, id: 'existing-review-day' };
  assert.equal(sessionReview(makeSession({ id: 'p2' }), [existing], 6000), null, 'same subject/day merges into the single review item');

  const chemistry = (id: string, chapter: string, goftar: string, note: string) => makeSession({
    id, subject: 'chem', book: 'شیمی دوازدهم', chapter, goftar, note, created_at: 3000,
  });
  const first = sessionReview(chemistry('c1', 'فصل ۱', 'گفتار ۱', 'نکتهٔ خیلی طولانی که نباید در عنوان بیاید'), [], 7000)!;
  const merged = sessionReview(chemistry('c2', 'فصل ۱', 'گفتار ۱', 'توضیح طولانی دیگر'), [first], 8000);
  assert.equal(merged, null, 'a repeated position does not rewrite or duplicate the review box');
  const mergedAgain = sessionReview(chemistry('c3', 'فصل ۲', 'گفتار ۲', 'مرور نمودارها و تمرین‌های ترکیبی'), [first], 9000)!;
  assert.equal(mergedAgain.items.length, 1, 'three chemistry boxes become one review box');
  assert.match(mergedAgain.items[0].text, /شیمی.*دوازدهم ف۱ گ۱، ف۲ گ۲/);
  assert.doesNotMatch(mergedAgain.items[0].text, /فصل|گفتار|نکته|توضیح|نمودار/);

  const legacyDupes: DailyPlan = {
    ...first,
    id: 'legacy-review-day',
    items: [
      { id: 'session-review-a', text: 'مرور هفتگی شیمی — فصل ۱ · گفتار ۱ · نکتهٔ طولانی', done: false },
      { id: 'session-review-b', text: 'مرور هفتگی شیمی — فصل ۱ · گفتار ۱', done: false },
      { id: 'manual', text: 'تمرین تست', done: false },
    ],
  };
  const [cleaned] = cleanupReviewPlans([legacyDupes], 10000);
  assert.equal(cleaned.items.length, 2);
  assert.equal(cleaned.items[0].id, 'session-review-a');
  assert.match(cleaned.items[0].text, /مرور هفتگی شیمی — ف۱ گ۱/);
  assert.equal(cleaned.items[1].id, 'manual');
});

test('Leitner note formatting is text-only and duplicate/conflict warnings are local and conservative', () => {
  const marked = markNote('قلب در سمت چپ بدن قرار دارد', 0, 4, 'accent');
  assert.equal(noteSegments(marked)[0].text, 'قلب ');
  assert.equal(noteSegments(marked)[0].mark, 'accent');
  assert.equal(markNote(marked, 1, 5, 'u'), marked, 'overlapping markup is rejected without damaging text');
  assert.equal(markNote('نکته [ویژه]', 7, 12, 'u'), 'نکته [ویژه]', 'bracket syntax is not nested');
  assert.equal(markNote('قلب مهم است', 0, 4, 'u'), '[[u:قلب ]]مهم است');

  const existing = {
    id: 'old', created_at: 1, updated_at: 1, deleted_at: null, device_id: 'test', subject: 'bio',
    cause: 'فراموشی', question: 'قلب در سمت چپ بدن قرار دارد', importance: 3,
    box: 1, next_review: day,
  } as MistakeCard;
  const matches = similarNotes('قلب در سمت چپ بدن قرار ندارد', 'bio', [existing]);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].possibleConflict, true, 'negation difference is only a warning signal');
  assert.equal(similarNotes('قلب در سمت چپ بدن قرار دارد', 'math', [existing]).length, 0);
});

test('OpenAI-compatible endpoints preserve user model IDs and image plan parsing stays inside the selected week', async () => {
  assert.equal(compatibleBaseUrl('https://provider.example/v1/chat/completions'), 'https://provider.example/v1');
  assert.throws(() => compatibleBaseUrl('https://user:pass@provider.example/v1'), /معتبر نیست/);

  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json({ data: [{ id: 'vision-model' }, { id: 'text-model' }] });
    assert.deepEqual(await fetchCompatibleModels('https://provider.example/v1', 'secret'), ['text-model', 'vision-model']);

    installLocalStorage();
    saveSettings({
      ...getDefaultSettings(),
      ai: {
        ...getDefaultSettings().ai, provider: 'custom', customBaseUrl: 'https://provider.example/v1',
        customKey: 'test-secret', customModel: 'vision-model',
      },
    });

    const start = getWeekDays(day)[0].iso;
    const outside = addDays(start, 7);
    let requestImageFound = false;
    globalThis.fetch = async (_input, init) => {
      const request = JSON.parse(String(init?.body));
      assert.equal(request.model, 'vision-model');
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer test-secret');
      requestImageFound = request.messages.some((message: any) => Array.isArray(message.content) && message.content.some((part: any) => part.type === 'image_url'));
      return Response.json({ choices: [{ message: { content: JSON.stringify({ title: 'برنامه', days: [
        { day: start, wake_time: '07:30', items: [{text:'زیست فصل ۳',evidence:'زیست',confidence:'clear'}, {text:'زیست فصل ۳',evidence:'زیست',confidence:'clear'}, 'برنامهٔ ساختگی بدون شاهد'] },
        { day: start, items: [{text:'ریاضی',evidence:'ریاضی',confidence:'clear'}] },
        { day: outside, items: ['خارج از هفته'] },
      ] }) } }] });
    };
    const result = await parsePlanFromImage('data:image/png;base64,YWJj', { weekStart: start });
    assert.equal(requestImageFound, true, 'compatible provider receives the selected image');
    assert.equal(result.days.length, 1, 'out-of-week entries are ignored and duplicate days merge');
    assert.deepEqual(result.days[0].items, ['زیست فصل ۳', 'ریاضی']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
