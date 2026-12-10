// Xóa file SQLite để lần chạy kế tiếp nạp lại dữ liệu mẫu từ ../database.sql
import { rmSync } from 'node:fs';
import { DEFAULT_DB_FILE } from '../src/sqliteDb.js';

for (const ext of ['', '-wal', '-shm', '-journal']) rmSync(DEFAULT_DB_FILE + ext, { force: true });
console.log('Đã xóa dữ liệu SQLite. Chạy "npm run dev" để nạp lại dữ liệu mẫu.');
