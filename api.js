const express = require('express');
const { getDistance } = require('geolib');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const OFFICE = { latitude: 1.4854, longitude: 103.7618 };
const RADIUS = 200;
const LEAVE_TYPES = ['MC', 'AL', 'Unpaid Leave', 'Emergency Leave'];

const text = (v, max) => (typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : null);
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isLate = (t) => t.getHours() * 60 + t.getMinutes() > 9 * 60 + 15;

// query(sql, params) resolves to rows. MySQL in server.js, SQLite in demo.js.
module.exports = function createApi({ query, secret, now = () => new Date() }) {
  const app = express();
  app.use(express.json());
  const fail = (res, code, message) => res.status(code).json({ success: false, message });
  const startOfDay = () => { const d = now(); d.setHours(0, 0, 0, 0); return d; };

  // The account is read from the database each time, so removing it or its role works at once.
  const signedIn = async (req, res, next) => {
    let id;
    try { ({ id } = jwt.verify((req.headers.authorization || '').split(' ')[1], secret)); } catch { return fail(res, 401, 'Please sign in again.'); }
    [req.user] = await query('SELECT id, role FROM users WHERE id = ?', [id]);
    if (!req.user) return fail(res, 401, 'Please sign in again.');
    next();
  };
  const adminOnly = (req, res, next) =>
    req.user.role === 'admin' ? next() : fail(res, 403, 'Only admins can see this.');

  // The role is never read from the request, or anyone could register as an admin.
  app.post('/api/register', async (req, res) => {
    const username = text(req.body?.username, 80), staffId = text(req.body?.staff_id, 20), { password } = req.body || {};
    if (!username || !staffId) return fail(res, 400, 'Enter your name and staff ID.');
    if (typeof password !== 'string' || password.length < 8) return fail(res, 400, 'Use a password of at least 8 characters.');
    if ((await query('SELECT id FROM users WHERE staff_id = ?', [staffId])).length) return fail(res, 400, 'That staff ID already has an account.');
    await query('INSERT INTO users (username, staff_id, password) VALUES (?, ?, ?)', [username, staffId, await bcrypt.hash(password, 10)]);
    res.json({ success: true });
  });

  app.post('/api/login', async (req, res) => {
    const [user] = await query('SELECT * FROM users WHERE staff_id = ?', [String(req.body?.staff_id ?? '')]);
    if (!user || !(await bcrypt.compare(String(req.body?.password ?? ''), user.password))) return fail(res, 401, 'Staff ID or password is wrong.');
    const { id, username, role } = user;
    res.json({ success: true, token: jwt.sign({ id }, secret, { expiresIn: '7d' }), user: { username, role } });
  });

  app.post('/api/punch-in', signedIn, async (req, res) => {
    const { lat, lng, remark } = req.body || {};
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) || typeof lat !== 'number' || typeof lng !== 'number') return fail(res, 400, 'We could not read your location.');
    const distance = getDistance({ latitude: lat, longitude: lng }, OFFICE);
    const status = distance <= RADIUS ? 'On-site' : 'Remote';
    const time = now();
    const [last] = await query('SELECT type FROM attendances WHERE user_id = ? AND punch_time >= ? ORDER BY punch_time DESC, id DESC LIMIT 1', [req.user.id, startOfDay()]);
    const type = last?.type === 'IN' ? 'OUT' : 'IN';
    const late = !last && isLate(time) ? 1 : 0;
    await query('INSERT INTO attendances (user_id, latitude, longitude, distance, status, remark, type, ip_address, is_late, punch_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [req.user.id, lat, lng, distance, status, text(remark, 200), type, req.socket.remoteAddress || null, late, time]);
    res.json({ success: true, type, status, distance, is_late: late });
  });

  app.get('/api/history', signedIn, async (req, res) => {
    const logs = await query('SELECT type, status, distance, remark, punch_time, is_late FROM attendances WHERE user_id = ? ORDER BY punch_time DESC, id DESC LIMIT 60', [req.user.id]);
    res.json({ success: true, logs });
  });

  app.get('/api/stats', signedIn, async (req, res) => {
    const [stats] = await query("SELECT COUNT(DISTINCT DATE(punch_time)) AS total_days, COUNT(DISTINCT CASE WHEN status = 'On-site' THEN DATE(punch_time) END) AS onsite_count FROM attendances WHERE user_id = ?", [req.user.id]);
    res.json({ success: true, stats });
  });

  app.post('/api/leave/apply', signedIn, async (req, res) => {
    const { type, start_date, end_date } = req.body || {}, reason = text(req.body?.reason, 500);
    if (!LEAVE_TYPES.includes(type)) return fail(res, 400, 'Choose a type of leave.');
    if (!isDate(start_date) || !isDate(end_date) || end_date < start_date) return fail(res, 400, 'Pick a first and last day.');
    if (!reason) return fail(res, 400, 'Add a short reason.');
    await query('INSERT INTO leave_requests (user_id, reason, start_date, end_date, type) VALUES (?, ?, ?, ?, ?)', [req.user.id, reason, start_date, end_date, type]);
    res.json({ success: true });
  });

  app.get('/api/leave/my-requests', signedIn, async (req, res) => {
    res.json({ success: true, requests: await query('SELECT * FROM leave_requests WHERE user_id = ? ORDER BY id DESC', [req.user.id]) });
  });

  app.post('/api/leave/approve', signedIn, adminOnly, async (req, res) => {
    const { request_id, status, admin_remark } = req.body || {};
    if (!['Approved', 'Rejected'].includes(status) || !Number.isInteger(request_id)) return fail(res, 400, 'Approve or decline a request.');
    await query("UPDATE leave_requests SET status = ?, admin_remark = ? WHERE id = ? AND status = 'Pending'", [status, text(admin_remark, 500), request_id]);
    res.json({ success: true });
  });

  app.get('/api/admin/attendance-summary', signedIn, adminOnly, async (req, res) => {
    const [people, punches] = await Promise.all([
      query('SELECT id, username, staff_id FROM users ORDER BY username'),
      query('SELECT user_id, type, status, distance, latitude, longitude, punch_time, is_late FROM attendances WHERE punch_time >= ? ORDER BY punch_time, id', [startOfDay()]),
    ]);
    res.json({ success: true, summary: people.map((p) => ({ ...p, punches: punches.filter((x) => x.user_id === p.id) })) });
  });

  app.get('/api/admin/pending-leaves', signedIn, adminOnly, async (req, res) => {
    res.json({ success: true, requests: await query("SELECT lr.*, u.username FROM leave_requests lr JOIN users u ON lr.user_id = u.id WHERE lr.status = 'Pending' ORDER BY lr.id") });
  });

  app.use((err, req, res, _next) => {
    if (err.status === 400) return fail(res, 400, 'That request could not be read.');
    console.error(err);
    fail(res, 500, 'Something went wrong on our side. Try again.');
  });
  return app;
};
