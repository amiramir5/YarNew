// Validates the *web* Supabase contract against every migration, in order.
//
// What it checks:
//   1. Every table referenced by a migration (ALTER / POLICY / INDEX / REFERENCES)
//      was actually created by some migration.
//   2. Every literal table used by web code via `.from('table')` exists.
//   3. Every key of the payloads the web app writes (`sanitizePayload('table', {...})`)
//      exists as a column in the final schema.
//
// It intentionally does NOT claim a full schema review: it validates the payload
// keys it can see and the table references it can parse. The summary reports the
// real coverage instead of a blanket "100%" when anything was skipped.
import fs from 'fs';
import path from 'path';

const MIGRATIONS_DIR = path.resolve('supabase/migrations');
const SOURCE_ROOTS = ['src'];
const failures = [];
const warnings = [];

/** Removes SQL comments without touching string literals. */
function stripSqlComments(sql) {
  let out = '';
  let i = 0;
  let quote = null;
  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];
    if (quote) {
      out += ch;
      if (ch === quote && sql[i - 1] !== '\\') quote = null;
      i += 1;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

/** Extracts the parenthesised body that starts at `openIndex`. */
function readBalanced(text, openIndex) {
  let depth = 0;
  let quote = null;
  for (let i = openIndex; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === quote && text[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      continue;
    }
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return text.slice(openIndex + 1, i);
    }
  }
  return null;
}

/** Extracts a JS object body `{...}` that starts at `openIndex`. */
function readBalancedJs(text, openIndex) {
  let depth = 0;
  let quote = null;
  let template = false;
  for (let i = openIndex; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (template) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === '`') template = false;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      continue;
    }
    if (ch === '`') {
      template = true;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(openIndex + 1, i);
    }
  }
  return null;
}

/** Splits a SQL definition body on top-level commas. */
function splitTopLevel(body, separator = ',') {
  const parts = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quote) {
      if (ch === quote && body[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') quote = ch;
    else if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;
    else if (ch === separator && depth === 0) {
      parts.push(body.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(body.slice(start));
  return parts;
}

function normalizeIdent(raw) {
  return raw.replace(/^["']|["']$/g, '').toLowerCase();
}

function loadMigrations() {
  if (!fs.existsSync(MIGRATIONS_DIR)) {
    failures.push(`پوشه مایگریشن پیدا نشد: ${MIGRATIONS_DIR}`);
    return [];
  }
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  if (!files.length) failures.push('هیچ فایل مایگریشنی پیدا نشد.');
  return files.map((file) => ({
    file,
    sql: stripSqlComments(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8')),
  }));
}

const migrations = loadMigrations();
const createdTables = new Map(); // table -> Map<column, {file}>
const referencedTables = new Map(); // table -> Set<file>

function noteReference(table, file) {
  const key = normalizeIdent(table);
  if (!referencedTables.has(key)) referencedTables.set(key, new Set());
  referencedTables.get(key).add(file);
}

/** Returns the table name only when it lives in the public schema. */
function publicTable(schema, table) {
  const s = (schema || 'public').toLowerCase();
  return s === 'public' ? normalizeIdent(table) : null;
}

const TABLE_TARGET =
  '(?:(public|auth|storage|extensions|graphql|realtime|vault|pg_catalog)\\.)?("?[A-Za-z_][\\w]*"?)';

function ensureTable(table) {
  const key = normalizeIdent(table);
  if (!createdTables.has(key)) createdTables.set(key, new Map());
  return createdTables.get(key);
}

for (const { file, sql } of migrations) {
  // CREATE TABLE
  const createRe = new RegExp(
    'CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?' + TABLE_TARGET + '\\s*\\(',
    'gi'
  );
  let m;
  while ((m = createRe.exec(sql))) {
    const table = publicTable(m[1], m[2]);
    if (!table) continue;
    const openIndex = sql.indexOf('(', m.index + m[0].length - 1);
    const body = readBalanced(sql, openIndex);
    if (body === null) {
      failures.push(`بدنه CREATE TABLE قابل خواندن نبود: ${table} (${file})`);
      continue;
    }
    const cols = ensureTable(table);
    for (const part of splitTopLevel(body)) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      if (/^(?:CONSTRAINT|PRIMARY\s+KEY|UNIQUE|CHECK|FOREIGN\s+KEY|EXCLUDE)\b/i.test(trimmed)) continue;
      const col = trimmed.match(/^("[^"]+"|[A-Za-z_][\w]*)/);
      if (col) cols.set(normalizeIdent(col[1]), { file });
    }
  }

  // ALTER TABLE ... ADD COLUMN
  const alterColRe = new RegExp(
    'ALTER\\s+TABLE\\s+(?:IF\\s+EXISTS\\s+)?' +
      TABLE_TARGET +
      '\\s+ADD\\s+COLUMN\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?("?[A-Za-z_][\\w]*"?)',
    'gi'
  );
  while ((m = alterColRe.exec(sql))) {
    const table = publicTable(m[1], m[2]);
    if (!table) continue;
    ensureTable(table).set(normalizeIdent(m[3]), { file });
    noteReference(table, file);
  }

  // Any other ALTER TABLE target
  const alterRe = new RegExp('ALTER\\s+TABLE\\s+(?:IF\\s+EXISTS\\s+)?' + TABLE_TARGET, 'gi');
  while ((m = alterRe.exec(sql))) {
    const table = publicTable(m[1], m[2]);
    if (table) noteReference(table, file);
  }

  // CREATE POLICY ... ON table
  const policyRe = new RegExp(
    'CREATE\\s+POLICY\\s+[\\s\\S]*?\\bON\\s+' + TABLE_TARGET,
    'gi'
  );
  while ((m = policyRe.exec(sql))) {
    const table = publicTable(m[1], m[2]);
    if (table) noteReference(table, file);
  }

  // CREATE [UNIQUE] INDEX ... ON table
  const indexRe = new RegExp(
    'CREATE\\s+(?:UNIQUE\\s+)?INDEX\\s+[\\s\\S]*?\\bON\\s+' + TABLE_TARGET,
    'gi'
  );
  while ((m = indexRe.exec(sql))) {
    const table = publicTable(m[1], m[2]);
    if (table) noteReference(table, file);
  }

  // REFERENCES table
  const refRe = new RegExp('\\bREFERENCES\\s+' + TABLE_TARGET, 'gi');
  while ((m = refRe.exec(sql))) {
    const table = publicTable(m[1], m[2]);
    if (table) noteReference(table, file);
  }
}

// Tables used by web code: .from('literal')
const codeFiles = new Set();
for (const root of SOURCE_ROOTS) {
  const abs = path.resolve(root);
  if (!fs.existsSync(abs)) continue;
  const stack = [abs];
  while (stack.length) {
    const dir = stack.pop();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (/\.(?:ts|tsx|mjs|js)$/.test(entry.name)) codeFiles.add(full);
    }
  }
}

const codeTableRefs = new Map(); // table -> Set<file>
for (const file of codeFiles) {
  const src = fs.readFileSync(file, 'utf8');
  const re = /\.from\(\s*['"]([A-Za-z_][\w]*)['"]\s*\)/g;
  let m;
  while ((m = re.exec(src))) {
    const table = normalizeIdent(m[1]);
    if (!codeTableRefs.has(table)) codeTableRefs.set(table, new Set());
    codeTableRefs.get(table).add(path.relative(process.cwd(), file));
  }
}

// Payload keys written by the web app
function extractTopLevelKeys(body) {
  const keys = new Set();
  for (const part of splitTopLevel(body)) {
    const trimmed = part.trim();
    if (!trimmed || trimmed.startsWith('...')) continue;
    const m = trimmed.match(/^(?:"([^"]+)"|'([^']+)'|([A-Za-z_][\w]*))\s*:/);
    if (m) keys.add(normalizeIdent(m[1] || m[2] || m[3]));
  }
  return keys;
}

const payloadPattern = /sanitizePayload\(\s*['"]([A-Za-z_][\w]*)['"]\s*,\s*\{/g;
const payloads = new Map(); // table -> Map<key, Set<file>>
for (const file of codeFiles) {
  const src = fs.readFileSync(file, 'utf8');
  let m;
  payloadPattern.lastIndex = 0;
  while ((m = payloadPattern.exec(src))) {
    const table = normalizeIdent(m[1]);
    const openIndex = m.index + m[0].length - 1;
    const body = readBalancedJs(src, openIndex);
    if (body === null) {
      warnings.push(`بدنه payload قابل خواندن نبود: ${table} (${path.relative(process.cwd(), file)})`);
      continue;
    }
    if (!payloads.has(table)) payloads.set(table, new Map());
    const map = payloads.get(table);
    for (const key of extractTopLevelKeys(body)) {
      if (!map.has(key)) map.set(key, new Set());
      map.get(key).add(path.relative(process.cwd(), file));
    }
  }
}

// 1) Referenced-but-never-created tables
for (const [table, files] of referencedTables.entries()) {
  if (!createdTables.has(table)) {
    failures.push(
      `جدول «${table}» در مایگریشن‌ها استفاده شده ولی هیچ‌جا ساخته نشده. ارجاع در: ${[...files].join(', ')}`
    );
  }
}

// 2) Code table references
for (const [table, files] of codeTableRefs.entries()) {
  if (!createdTables.has(table)) {
    failures.push(
      `کد وب از جدول «${table}» استفاده می‌کند ولی مایگریشنی آن را نمی‌سازد. فایل‌ها: ${[...files].join(', ')}`
    );
  }
}

// 3) Payload keys vs final columns
let payloadKeyCount = 0;
for (const [table, keys] of payloads.entries()) {
  const cols = createdTables.get(table);
  if (!cols) {
    failures.push(`payload جدول «${table}» هست ولی جدول در schema ساخته نشده.`);
    continue;
  }
  for (const [key, files] of keys.entries()) {
    payloadKeyCount += 1;
    if (!cols.has(key)) {
      failures.push(
        `ستون «${table}.${key}» در schema نیست ولی payload وب آن را می‌فرستد. فایل: ${[...files].join(', ')}`
      );
    }
  }
}

// 4) Created columns that look like typos of payload keys are not checked
//    automatically; the report states this limit instead of hiding it.

const totalColumns = [...createdTables.values()].reduce((sum, cols) => sum + cols.size, 0);

console.log('=== YarNew web ↔ Supabase schema validation ===');
console.log(
  `migrations: ${migrations.length} | tables: ${createdTables.size} | columns: ${totalColumns}`
);
console.log(
  `web code tables: ${codeTableRefs.size} | payload tables: ${payloads.size} | payload keys: ${payloadKeyCount}`
);
console.log(`migration files: ${migrations.map((m) => m.file).join(', ')}`);

for (const warning of warnings) console.warn(`WARN: ${warning}`);

if (failures.length) {
  console.error(`\nFAILED (${failures.length}):`);
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  process.exit(1);
}

if (!migrations.length || !createdTables.size || !payloads.size || !payloadKeyCount) {
  console.error('\nINCOMPLETE: coverage was zero for at least one check.');
  process.exit(1);
}

console.log(
  `\n✅ Every parsed check passed: ${payloadKeyCount} payload keys exist in the final schema, ` +
    `${referencedTables.size} referenced tables exist, and ${codeTableRefs.size} code tables exist.`
);
console.log(
  'Scope note: this validates table existence and payload columns only; it is not a full SQL review.'
);
