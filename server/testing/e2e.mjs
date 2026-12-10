// Chạy thật toàn bộ lớp HTTP (routes, middleware, error handler) trên SQLite trong bộ nhớ:
//   npm run test:e2e   (dùng Express giả trong testing/miniExpress.js, không cần cài express)
import { once } from 'node:events';
import { createTestDb } from './sqliteDb.js';
import { createApp } from '../src/app.js';
import { runSmoke } from '../scripts/smoke.mjs';

const server = createApp(await createTestDb()).listen(0);
await once(server, 'listening');
const { failed } = await runSmoke(`http://127.0.0.1:${server.address().port}`);
server.close();
process.exit(failed ? 1 : 0);
