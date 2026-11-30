import { describe, it } from 'node:test';
import assert from 'node:assert';
import * as fs from 'fs';
import * as path from 'path';

describe('Phase 3.5: Cross-Platform Parity & Integration Verification', () => {

  it('verifies Android entity definitions align with Web TypeScript interfaces', () => {
    const androidEntitiesPath = path.resolve(
      process.cwd(),
      'android/app/src/main/java/com/yarnew/app/data/local/entity/Entities.kt'
    );
    assert.strictEqual(fs.existsSync(androidEntitiesPath), true, 'Entities.kt must exist');
    const entitiesSource = fs.readFileSync(androidEntitiesPath, 'utf-8');

    // Verify key Room entity tables match Supabase / Web storage targets
    assert.match(entitiesSource, /@Entity\(tableName = "study_sessions"\)/);
    assert.match(entitiesSource, /@Entity\(tableName = "exams"\)/);
    assert.match(entitiesSource, /@Entity\(tableName = "mistakes"\)/);
    assert.match(entitiesSource, /@Entity\(tableName = "daily_plans"\)/);
    assert.match(entitiesSource, /@Entity\(tableName = "quick_notes"\)/);
    assert.match(entitiesSource, /@Entity\(tableName = "shared_partner_state"\)/);
    assert.match(entitiesSource, /@Entity\(tableName = "focus_managed_apps"\)/);

    // Verify critical field names match
    assert.match(entitiesSource, /val id: String/);
    assert.match(entitiesSource, /val minutes: Int/);
    assert.match(entitiesSource, /val subject: String/);
    assert.match(entitiesSource, /val overallPercent: Double/);
    assert.match(entitiesSource, /val leitnerBox: Int/);
    assert.match(entitiesSource, /val isCompleted: Boolean/);
  });

  it('verifies relationship-neutral terminology across Web and Android codebase', () => {
    // Read coupleSync.ts
    const coupleSyncPath = path.resolve(process.cwd(), 'src/lib/coupleSync.ts');
    const coupleSyncCode = fs.readFileSync(coupleSyncPath, 'utf-8');
    assert.strictEqual(coupleSyncCode.includes('کاربر ۱'), true);
    assert.strictEqual(coupleSyncCode.includes('کاربر ۲'), true);

    // Read CoupleView.tsx
    const coupleViewPath = path.resolve(process.cwd(), 'src/components/views/CoupleView.tsx');
    const coupleViewCode = fs.readFileSync(coupleViewPath, 'utf-8');
    assert.strictEqual(coupleViewCode.includes('فضای مطالعه اشتراکی'), true);
    assert.strictEqual(coupleViewCode.includes('پارتنر درسی'), true);
    assert.strictEqual(coupleViewCode.includes('همسر'), false);

    // Read Android SharedStudyScreen.kt
    const androidSharedStudyPath = path.resolve(
      process.cwd(),
      'android/app/src/main/java/com/yarnew/app/ui/screens/SharedStudyScreen.kt'
    );
    assert.strictEqual(fs.existsSync(androidSharedStudyPath), true);
    const androidSharedStudyCode = fs.readFileSync(androidSharedStudyPath, 'utf-8');
    assert.strictEqual(androidSharedStudyCode.includes('فضای مطالعه اشتراکی'), true);
    assert.strictEqual(androidSharedStudyCode.includes('پارتنر درسی'), true);
    assert.strictEqual(androidSharedStudyCode.includes('همسر'), false);
  });

  it('verifies gemini-4-hydrogen model configuration parity across Web and Android', () => {
    // Check web storage and AI
    const storagePath = path.resolve(process.cwd(), 'src/lib/storage.ts');
    const storageCode = fs.readFileSync(storagePath, 'utf-8');
    assert.strictEqual(storageCode.includes('gemini-4-hydrogen'), true);

    const aiPath = path.resolve(process.cwd(), 'src/lib/ai.ts');
    const aiCode = fs.readFileSync(aiPath, 'utf-8');
    assert.strictEqual(aiCode.includes('gemini-4-hydrogen'), true);

    // Check Android Gemini client
    const androidRemotePath = path.resolve(
      process.cwd(),
      'android/app/src/main/java/com/yarnew/app/data/remote/RemoteApiClients.kt'
    );
    assert.strictEqual(fs.existsSync(androidRemotePath), true);
    const androidRemoteCode = fs.readFileSync(androidRemotePath, 'utf-8');
    assert.strictEqual(androidRemoteCode.includes('gemini-4-hydrogen'), true);
  });

  it('verifies Android project structure and Manifest completeness', () => {
    const manifestPath = path.resolve(process.cwd(), 'android/app/src/main/AndroidManifest.xml');
    assert.strictEqual(fs.existsSync(manifestPath), true);
    const manifest = fs.readFileSync(manifestPath, 'utf-8');

    // Permissions
    assert.match(manifest, /android.permission.FOREGROUND_SERVICE/);
    assert.match(manifest, /android.permission.FOREGROUND_SERVICE_SPECIAL_USE/);
    assert.match(manifest, /android.permission.WAKE_LOCK/);
    assert.match(manifest, /android.permission.SYSTEM_ALERT_WINDOW/);
    assert.match(manifest, /android.permission.PACKAGE_USAGE_STATS/);
    assert.match(manifest, /android.permission.POST_NOTIFICATIONS/);

    // Services
    assert.match(manifest, /StudyTimerForegroundService/);
    assert.match(manifest, /FocusAccessibilityService/);
  });

  it('verifies theme token support for Light, Dark, and System modes in Web and Android', () => {
    // Web
    const typesPath = path.resolve(process.cwd(), 'src/types/index.ts');
    const typesCode = fs.readFileSync(typesPath, 'utf-8');
    assert.match(typesCode, /theme:\s*'light'\s*\|\s*'dark'\s*\|\s*'system'/);

    // Android Theme
    const androidThemePath = path.resolve(
      process.cwd(),
      'android/app/src/main/java/com/yarnew/app/ui/theme/Theme.kt'
    );
    assert.strictEqual(fs.existsSync(androidThemePath), true);
    const androidThemeCode = fs.readFileSync(androidThemePath, 'utf-8');
    assert.match(androidThemeCode, /isSystemInDarkTheme/);
    assert.match(androidThemeCode, /dynamicColor/);
  });
});
