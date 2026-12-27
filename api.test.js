const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const createApi = require('./api');
const { sqlite, visit } = require('./demo');

test('attendance API', async (t) => {
  let clock = new Date(2026, 0, 5, 9, 15);
  const query = sqlite();
  const server = createApi({ query, secret: 'test', now: () => new Date(clock) }).listen(0);
  t.after(() => server.close());
  const call = async (path, body, token) => {
    const r = await fetch(`http://localhost:${server.address().port}/api${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    return { code: r.status, ...(await r.json()) };
  };
  const join = async (staff_id) => {
    await call('/register', { username: staff_id, staff_id, password: 'long enough', role: 'admin' });
    return (await call('/login', { staff_id, password: 'long enough' })).token;
  };
  const near = { lat: 1.4857, lng: 103.7621 }, far = { lat: 1.4874, lng: 103.7618 };
  const amy = await join('A1'), ben = await join('B1');

  // asking for the admin role at sign-up changes nothing
  assert.equal((await call('/admin/attendance-summary', null, amy)).code, 403);
  assert.equal((await call('/leave/approve', { request_id: 1, status: 'Approved' }, amy)).code, 403);
  assert.equal((await call('/history', null, 'nonsense')).code, 401);
  assert.equal((await call('/register', { username: 'x', staff_id: 'A1', password: 'long enough' })).code, 400);
  assert.equal((await call('/login', { staff_id: 'A1', password: 'wrong' })).code, 401);

  // 09:15 is on time, 09:16 is late, and coming back from lunch is never late
  const first = await call('/punch-in', near, amy);
  assert.deepEqual([first.type, first.status, first.is_late], ['IN', 'On-site', 0]);
  clock = new Date(2026, 0, 5, 9, 16);
  const late = await call('/punch-in', far, ben);
  assert.deepEqual([late.type, late.status, late.is_late], ['IN', 'Remote', 1]);
  clock = new Date(2026, 0, 5, 12, 30);
  assert.equal((await call('/punch-in', near, amy)).type, 'OUT');
  clock = new Date(2026, 0, 5, 13, 30);
  const back = await call('/punch-in', near, amy);
  assert.deepEqual([back.type, back.is_late], ['IN', 0]);
  assert.equal((await call('/punch-in', { lat: 'x', lng: 1 }, amy)).code, 400);
  assert.deepEqual((await call('/stats', null, amy)).stats, { total_days: 1, onsite_count: 1 });

  // a forgotten clock-out does not carry into the next day
  clock = new Date(2026, 0, 6, 8, 50);
  assert.equal((await call('/punch-in', near, amy)).type, 'IN');

  // leave goes from request to answer
  assert.equal((await call('/leave/apply', { type: 'AL', start_date: '2026-02-03', end_date: '2026-02-01', reason: 'x' }, amy)).code, 400);
  await call('/leave/apply', { type: 'AL', start_date: '2026-02-01', end_date: '2026-02-03', reason: 'Trip' }, amy);
  await query("UPDATE users SET role = 'admin' WHERE staff_id = ?", ['B1']);
  const boss = (await call('/login', { staff_id: 'B1', password: 'long enough' })).token;
  const [request] = (await call('/admin/pending-leaves', null, boss)).requests;
  assert.equal((await call('/leave/approve', { request_id: request.id, status: 'Whatever' }, boss)).code, 400);
  await call('/leave/approve', { request_id: request.id, status: 'Approved', admin_remark: 'Enjoy' }, boss);
  const [mine] = (await call('/leave/my-requests', null, amy)).requests;
  assert.deepEqual([mine.status, mine.admin_remark, mine.start_date], ['Approved', 'Enjoy', '2026-02-01']);
  assert.equal((await call('/admin/attendance-summary', null, boss)).summary.find((p) => p.staff_id === 'A1').punches.length, 1);
});

test('every demo visitor has their own data', async (t) => {
  const server = createServer(visit).listen(0);
  t.after(() => server.close());
  const call = async (path, { cookie = '', token, body } = {}) => {
    const r = await fetch(`http://localhost:${server.address().port}/api${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie, Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
    return { code: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], data: await r.json() };
  };
  const account = { username: 'Amy', staff_id: 'A1', password: 'long enough' };
  const one = await call('/register', { body: account }), two = await call('/login', { body: { staff_id: 'S001', password: 'demo-only' } });
  assert.deepEqual([one.code, two.code], [200, 200]);
  assert.notEqual(one.cookie, two.cookie);
  assert.equal((await call('/login', { cookie: one.cookie, body: account })).code, 200);
  assert.equal((await call('/login', { cookie: two.cookie, body: account })).code, 401);
  assert.equal((await call('/admin/attendance-summary', { cookie: two.cookie, token: two.data.token })).code, 200);
  assert.equal((await call('/admin/attendance-summary', { cookie: one.cookie, token: two.data.token })).code, 401);
});
