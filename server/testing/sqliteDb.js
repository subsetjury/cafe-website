// Cơ sở dữ liệu SQLite trong bộ nhớ cho test, nạp từ ../database.sql (cùng bộ chuyển đổi với server).
import { createSqliteDb } from '../src/sqliteDb.js';

export const createTestDb = () => createSqliteDb({ file: ':memory:' });
