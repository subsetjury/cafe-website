// Adapter SQLite (node:sqlite, có sẵn trong Node 22.5+) cùng giao diện với MySQL: db.query(sql, params) và db.tx(fn).
// Lược đồ và dữ liệu mẫu (kèm link ảnh Unsplash) được nạp thẳng từ ../database.sql, nên chạy `npm run dev` là có đủ dữ liệu.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SQL_FILE = fileURLToPath(new URL('../../database.sql', import.meta.url));
export const DEFAULT_DB_FILE = fileURLToPath(new URL('../data/cafe.sqlite', import.meta.url));

// Cắt phần lược đồ + dữ liệu của database.sql (bỏ CREATE DATABASE, VIEW, TRIGGER của MySQL) và đổi cú pháp sang SQLite
export function toSqlite(sqlText) {
  const start = sqlText.indexOf('CREATE TABLE NhanVien');
  let end = sqlText.indexOf('TRIGGER (MySQL)');
  end = sqlText.lastIndexOf('-- =====', end);
  let t = sqlText.slice(start, end);
  t = t.replace(/\)\s*ENGINE=InnoDB[^;]*;/g, ');');
  t = t.replace(/CREATE TABLE (\w+) \(([\s\S]*?)\n\);/g, (m, name, body) => {
    const mm = body.match(/^\s*(\w+)\s+INT\s+NOT NULL\s+AUTO_INCREMENT,/m);
    if (!mm) return m;
    const col = mm[1];
    body = body.replace(mm[0], `  ${col} INTEGER PRIMARY KEY AUTOINCREMENT,`);
    body = body.replace(new RegExp(`\\n\\s*PRIMARY KEY \\(${col}\\),?`), '');
    return `CREATE TABLE ${name} (${body}\n);`;
  });
  return t;
}

async function loadSqlite() {
  try {
    return await import('node:sqlite');
  } catch {
    throw new Error('Không tải được node:sqlite. Hãy dùng Node.js 22.5 trở lên, hoặc đặt DB_CLIENT=mysql trong server/.env để dùng MySQL.');
  }
}

// file = ':memory:' cho bộ kiểm thử; mặc định lưu ở server/data/cafe.sqlite.
// Tự nạp lại dữ liệu mẫu khi chưa có file, khi database.sql đổi nội dung, hoặc khi đặt reset = true (DB_RESET=1).
export async function createSqliteDb({ file = DEFAULT_DB_FILE, reset = false } = {}) {
  const { DatabaseSync } = await loadSqlite();
  const sqlText = readFileSync(SQL_FILE, 'utf8');
  const hash = createHash('sha1').update(sqlText).digest('hex');
  const inMemory = file === ':memory:';

  if (!inMemory) mkdirSync(dirname(file), { recursive: true });

  const open = () => {
    const d = new DatabaseSync(file);
    d.exec('PRAGMA foreign_keys = ON');
    d.function('regexp', (pattern, value) => (value != null && new RegExp(pattern).test(value) ? 1 : 0));
    return d;
  };

  let raw = open();
  let seeded = null;
  if (!inMemory) {
    try { seeded = raw.prepare("SELECT value FROM _meta WHERE key = 'seed_hash'").get()?.value ?? null; } catch { seeded = null; }
  }

  const autoReset = process.env.AUTO_RESET_DB === '1';
  if (inMemory || reset || !seeded || (autoReset && seeded !== hash)) {
    if (!inMemory) {
      raw.close();
      for (const ext of ['', '-wal', '-shm', '-journal']) rmSync(file + ext, { force: true });
      raw = open();
    }
    raw.exec(toSqlite(sqlText));
    if (!inMemory) {
      raw.exec('CREATE TABLE _meta (key TEXT PRIMARY KEY, value TEXT)');
      raw.prepare("INSERT INTO _meta (key, value) VALUES ('seed_hash', ?)").run(hash);
      console.log(`Đã nạp dữ liệu mẫu từ database.sql vào ${file}`);
    }
  }
  if (!inMemory) raw.exec('PRAGMA journal_mode = WAL');

  // Mọi truy vấn và giao dịch chạy tuần tự qua hàng đợi để không xen ngang vào BEGIN/COMMIT đang mở
  let chain = Promise.resolve();
  const runQuery = (sql, params = []) => {
    const p = params.map((x) => (x === undefined ? null : typeof x === 'boolean' ? Number(x) : x));
    const stmt = raw.prepare(sql);
    if (/^\s*(select|with)\b/i.test(sql)) return stmt.all(...p).map((r) => ({ ...r }));
    const r = stmt.run(...p);
    return { insertId: Number(r.lastInsertRowid), affectedRows: Number(r.changes) };
  };
  const txApi = {
    forUpdate: '',
    async query(sql, params = []) { return runQuery(sql, params); },
  };
  const api = {
    forUpdate: '',
    query(sql, params = []) {
      const run = chain.then(() => runQuery(sql, params));
      chain = run.catch(() => {});
      return run;
    },
    tx(fn) {
      const run = chain.then(async () => {
        raw.exec('BEGIN');
        try {
          const out = await fn(txApi);
          raw.exec('COMMIT');
          return out;
        } catch (e) {
          raw.exec('ROLLBACK');
          throw e;
        }
      });
      chain = run.catch(() => {});
      return run;
    },
  };
  return api;
}
