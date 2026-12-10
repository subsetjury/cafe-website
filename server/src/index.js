import 'dotenv/config';
import { createDb } from './db.js';
import { createApp } from './app.js';

const PORT = process.env.PORT || 4000;
const db = await createDb();

createApp(db).listen(PORT, () => {
  console.log(`API quán café chạy tại http://localhost:${PORT}`);
});
