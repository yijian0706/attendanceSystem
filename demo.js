// The same API on an in-memory SQLite database with sample people, so it runs without MySQL.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite'); // Next cannot bundle a require of it
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { randomBytes, randomUUID } = require('node:crypto');
const bcrypt = require('bcrypt');
const { getCache } = require('@vercel/functions');
const { getDistance, computeDestinationPoint } = require('geolib');
const createApi = require('./api');

function sqlite() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(join(process.cwd(), 'schema.sql'), 'utf8').replaceAll('INT AUTO_INCREMENT PRIMARY KEY', 'INTEGER PRIMARY KEY').replace(/ENUM\([^)]*\)/g, 'TEXT'));
  return async (sql, params = []) => db.prepare(sql).all(...params.map((p) => (p instanceof Date ? p.toISOString() : p)));
}

const OFFICE = { latitude: 1.4854, longitude: 103.7618 };
// name, metres from the office, bearing, [in, out] today
const PEOPLE = [
  ['Yi Jian', 42, 75, ['08:56']], ['Aina Rahman', 118, 55, ['08:41']], ['Daniel Koh', 96, 120, ['09:27']],
  ['Farid Hassan', 6120, 20, ['08:58']], ['Mei Ling Tan', 171, 235, ['08:49']], ['Priya Nair', 66, 130, ['08:12', '12:30']], ['Wei Jie Lim', 0, 0, []],
];

let sample;
async function seed(query, now) {
  const password = await (sample ??= bcrypt.hash('demo-only', 10));
  const at = (days, clock) => { const d = new Date(now); d.setDate(d.getDate() - days); d.setHours(...clock.split(':'), 0, 0); return d; };
  const day = (n) => { const d = at(-n, '12:00'); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const punch = (user, type, far, bearing, time, late) => {
    if (time > now) return;
    const p = computeDestinationPoint(OFFICE, far, bearing), distance = getDistance(p, OFFICE);
    return query('INSERT INTO attendances (user_id, type, status, latitude, longitude, distance, is_late, punch_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [user, type, distance <= 200 ? 'On-site' : 'Remote', p.latitude, p.longitude, distance, late, time]);
  };
  for (const [i, [name, far, bearing, times]] of PEOPLE.entries()) {
    await query('INSERT INTO users (username, staff_id, password, role) VALUES (?, ?, ?, ?)', [name, `S00${i + 1}`, password, i ? 'employee' : 'admin']);
    for (const [j, t] of times.entries()) await punch(i + 1, j ? 'OUT' : 'IN', far, bearing, at(0, t), t > '09:15' && !j ? 1 : 0);
  }
  const past = [['08:49', '18:04', 51], ['09:02', '18:12', 6120], ['08:55', '17:58', 38], ['09:21', '18:31', 44], ['08:44', '18:02', 47], ['08:51', '18:09', 40]];
  for (let d = 1, k = 0; d < 12 && k < past.length; d++) {
    if ([0, 6].includes(at(d, '12:00').getDay())) continue;
    const [a, b, far] = past[k++];
    for (const user of [1, 2]) {
      await punch(user, 'IN', far, 75, at(d, a), a > '09:15' ? 1 : 0);
      await punch(user, 'OUT', far, 75, at(d, b), 0);
    }
  }
  const leave = 'INSERT INTO leave_requests (user_id, type, start_date, end_date, reason, status, admin_remark) VALUES (?, ?, ?, ?, ?, ?, ?)';
  await query(leave, [1, 'MC', day(-19), day(-18), 'Fever, clinic letter attached by email', 'Approved', 'Rest well']);
  await query(leave, [1, 'AL', day(16), day(18), 'Family trip to Penang', 'Pending', null]);
  await query(leave, [2, 'AL', day(7), day(9), 'My sister is getting married', 'Pending', null]);
}

// Online, every visitor gets an office of their own, found by a cookie, so nobody sees what someone else typed.
// Vercel runs several servers at once, so the rows travel through its shared cache and are gone after a day.
// shortcut: two writes by one visitor in the same instant can lose one; run server.js on MySQL for real use.
const TABLES = ['users', 'attendances', 'leave_requests'];
async function visit(req, res) {
  let id = /(?:^|; )visitor=([\w-]{36})(?:;|$)/.exec(req.headers.cookie)?.[1];
  if (!id) res.setHeader('Set-Cookie', `visitor=${id = randomUUID()}; Path=/; HttpOnly; Secure; SameSite=Lax`);
  const cache = getCache(), query = sqlite();
  const saved = await cache.get(id);
  if (saved) {
    for (const [i, rows] of saved.entries()) for (const row of rows) {
      const names = Object.keys(row);
      await query(`INSERT INTO ${TABLES[i]} (${names}) VALUES (${names.map(() => '?')})`, Object.values(row));
    }
  } else await seed(query, new Date());
  // The answer waits until a change is stored, so the next request sees it wherever it lands.
  if (req.method !== 'GET') {
    const end = res.end;
    res.end = (...args) => {
      Promise.all(TABLES.map((t) => query(`SELECT * FROM ${t}`))).then((rows) => cache.set(id, rows, { ttl: 86400 })).catch(console.error).finally(() => end.apply(res, args));
      return res;
    };
  }
  createApi({ query, secret: id })(req, res);
}

module.exports = { sqlite, visit };

if (require.main === module) {
  const offset = process.env.DEMO_NOW ? new Date(process.env.DEMO_NOW) - Date.now() : 0;
  const now = () => new Date(Date.now() + offset), query = sqlite();
  seed(query, now()).then(() => createApi({ query, now, secret: randomBytes(32).toString('hex') })
    .listen(5001, () => console.log('Demo API on http://localhost:5001. Sign in as S001 (admin) or S002, password demo-only')));
}
