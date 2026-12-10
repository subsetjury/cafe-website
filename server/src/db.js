import { createSqliteDb } from './sqliteDb.js';

// Mọi service chỉ dùng 2 hàm: db.query(sql, params) và db.tx(async (tx) => {...}).
// query trả về mảng dòng với SELECT, và { insertId, affectedRows } với INSERT/UPDATE/DELETE.
function wrap(conn) {
  return {
    forUpdate: ' FOR UPDATE',
    async query(sql, params = []) {
      const [result] = await conn.query(sql, params.map((p) => (p === undefined ? null : p)));
      return result;
    },
  };
}

// Mặc định dùng SQLite (tự nạp dữ liệu mẫu từ database.sql). Đặt DB_CLIENT=mysql trong .env để dùng MySQL.
export async function createDb(env = process.env) {
  if ((env.DB_CLIENT || 'sqlite').toLowerCase() !== 'mysql') {
    return createSqliteDb({ file: env.SQLITE_FILE || undefined, reset: env.DB_RESET === '1' });
  }
  const { default: mysql } = await import('mysql2/promise');
  const pool = mysql.createPool({
    host: env.DB_HOST || 'localhost',
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || 'quan_cafe',
    charset: 'utf8mb4',
    waitForConnections: true,
    connectionLimit: 10,
    decimalNumbers: true, // DECIMAL trả về kiểu số, không phải chuỗi
    dateStrings: true,    // DATE/DATETIME trả về chuỗi 'YYYY-MM-DD HH:MM:SS'
  });

  return {
    ...wrap(pool),
    async tx(fn) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const out = await fn(wrap(conn));
        await conn.commit();
        return out;
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    },
  };
}
