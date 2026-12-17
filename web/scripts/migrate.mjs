import {migrate,closeDb} from '../lib/server/db.mjs';
try {
  await migrate();
  console.log('Xiangjian schema is ready.');
} finally {await closeDb();}
