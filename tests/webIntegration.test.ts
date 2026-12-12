import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Retain Web checks from the retired cross-platform suite. Native Android
// entity, service and manifest checks no longer apply to this Web-only project.
describe('Web integration contracts', () => {
  it('keeps shared study terminology relationship-neutral', () => {
    const view = readFileSync('src/components/views/CoupleView.tsx', 'utf8');
    assert.ok(view.includes('فضای مطالعه اشتراکی'));
    assert.ok(view.includes('پارتنر درسی'));
    assert.ok(!view.includes('همسر'));
  });
  it('keeps the configured Gemini model available in settings and AI', () => {
    for (const path of ['src/lib/storage.ts', 'src/lib/ai.ts']) {
      assert.ok(readFileSync(path, 'utf8').includes('gemini-4-hydrogen'));
    }
  });
  it('supports light, dark and system themes', () => {
    assert.match(readFileSync('src/types/index.ts', 'utf8'), /theme:\s*'light'\s*\|\s*'dark'\s*\|\s*'system'/);
  });
});
