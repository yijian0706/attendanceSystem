const express = require('express');
const mysql = require('mysql2');
const geolib = require('geolib');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json());

const SECRET_KEY = "WORKTRACK_SECURE_JWT_TOKEN_2026_JY"; 
const COMPANY_WIFI_IP = "127.0.0.1"; 

const db = mysql.createConnection({
    host: '127.0.0.1',
    port: 3307, 
    user: 'jingyuan',
    password: 'Tyj@0081!', 
    database: 'attendance_system' 
});

db.connect(err => {
    if (err) {
        console.error('❌ Database connection failed:', err.stack);
        return;
    }
    console.log('✅ MySQL Connected with Role-Based Access Control!');
});

const OFFICE_LOCATION = { latitude: 1.4854, longitude: 103.7618 }; 

/**
 * 中间件：验证 JWT Token 并解析 Role
 */
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ success: false, message: "Missing token" });

    jwt.verify(token, SECRET_KEY, (err, user) => {
        if (err) return res.status(403).json({ success: false, message: "Token invalid" });
        req.user = user; 
        next();
    });
};

/**
 * 中间件：严格检查管理员权限
 */
const isAdmin = (req, res, next) => {
    if (req.user && req.user.role === 'admin') {
        next();
    } else {
        res.status(403).json({ success: false, message: "权限不足，仅限管理员访问" });
    }
};

// --- API 接口 ---

// A. 注册 (已更新：支持存储 role)
app.post('/api/register', async (req, res) => {
    const { username, staff_id, password, role } = req.body; // 可以从前端传 role，不传则用 DB 默认值
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        // 如果前端没传 role，SQL 会使用数据库定义的 DEFAULT 'employee'
        const userRole = role || 'employee'; 
        
        const sql = "INSERT INTO users (username, staff_id, password, role) VALUES (?, ?, ?, ?)";
        db.query(sql, [username, staff_id, hashedPassword, userRole], (err, result) => {
            if (err) {
                console.error(err);
                return res.status(400).json({ success: false, message: "Staff ID 已存在或系统错误" });
            }
            res.json({ success: true, message: `注册成功，身份为: ${userRole}` });
        });
    } catch (e) { res.status(500).send(); }
});

// B. 登录 (已更新：Token 包含 role)
app.post('/api/login', (req, res) => {
    const { staff_id, password } = req.body;
    const sql = "SELECT * FROM users WHERE staff_id = ?";
    db.query(sql, [staff_id], async (err, results) => {
        if (err || results.length === 0) return res.status(401).json({ success: false, message: "用户不存在" });

        const user = results[0];
        const isMatch = await bcrypt.compare(password, user.password);

        if (isMatch) {
            // 重要：将 role 放入 JWT Payload 中
            const token = jwt.sign(
                { id: user.id, username: user.username, role: user.role }, 
                SECRET_KEY, 
                { expiresIn: '7d' }
            );
            
            res.json({ 
                success: true, 
                token: token, 
                role: user.role, // 返回给前端存入 localStorage
                user: { id: user.id, username: user.username } 
            });
        } else {
            res.status(401).json({ success: false, message: "密码错误" });
        }
    });
});

// C. 打卡接口
app.post('/api/punch-in', authenticateToken, (req, res) => {
    const user_id = req.user.id;
    const { lat, lng, remark } = req.body;
    
    const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || "";
    const distance = geolib.getDistance({ latitude: lat, longitude: lng }, OFFICE_LOCATION);
    const status = distance <= 200 ? 'On-site' : 'Remote';

    // --- 新增：迟到检测逻辑 ---
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    
    let is_late = 0;
    if (hours > 9 || (hours === 9 && minutes > 15)) {
        is_late = 1;
    }
    // -----------------------

    const checkSql = "SELECT type FROM attendances WHERE user_id = ? AND DATE(punch_time) = CURDATE() ORDER BY punch_time DESC LIMIT 1";
    
    db.query(checkSql, [user_id], (err, results) => {
        if (err) return res.status(500).json({ success: false });

        let type = 'IN';
        if (results.length > 0 && results[0].type === 'IN') {
            type = 'OUT';
            is_late = 0; // 下班打卡不算迟到
        }

        // 更新 SQL 语句，加入 is_late
        const sql = "INSERT INTO attendances (user_id, latitude, longitude, distance, status, remark, type, ip_address, is_suspicious, is_late) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        db.query(sql, [user_id, lat, lng, distance, status, remark, type, clientIp, 0, is_late], (err, result) => {
            if (err) return res.status(500).json({ success: false });
            res.json({ success: true, type, status, is_late });
        });
    });
});

// D. 历史记录
app.get('/api/history/:user_id', authenticateToken, (req, res) => {
    db.query("SELECT type, status, distance, remark, punch_time, is_suspicious FROM attendances WHERE user_id = ? ORDER BY punch_time DESC LIMIT 20", 
    [req.user.id], (err, results) => {
        if (err) return res.status(500).json({ success: false });
        res.json({ success: true, logs: results });
    });
});

// E. 统计接口
app.get('/api/stats/:user_id', authenticateToken, (req, res) => {
    const sql = "SELECT COUNT(DISTINCT DATE(punch_time)) as total_days, COUNT(DISTINCT CASE WHEN status = 'On-site' THEN DATE(punch_time) END) as onsite_count, MAX(punch_time) as last_punch FROM attendances WHERE user_id = ?";
    db.query(sql, [req.user.id], (err, results) => {
        if (err) return res.status(500).json({ success: false });
        res.json({ success: true, stats: results[0] });
    });
});

// --- MC / Leave 接口 ---

app.post('/api/leave/apply', authenticateToken, (req, res) => {
    const { reason, start_date, end_date, type } = req.body; // 这里的 type 是 AL/MC 等
    const sql = "INSERT INTO leave_requests (user_id, reason, start_date, end_date, type) VALUES (?, ?, ?, ?, ?)";
    db.query(sql, [req.user.id, reason, start_date, end_date, type || 'MC'], (err, result) => {
        if (err) return res.status(500).json({ success: false, message: "提交失败" });
        res.json({ success: true, message: "申请已提交" });
    });
});

app.get('/api/leave/my-requests', authenticateToken, (req, res) => {
    db.query("SELECT * FROM leave_requests WHERE user_id = ? ORDER BY created_at DESC", [req.user.id], (err, results) => {
        if (err) return res.status(500).json({ success: false });
        res.json({ success: true, requests: results });
    });
});

// 审批接口 (已更新：加入 isAdmin 保护)
app.post('/api/leave/approve', authenticateToken, isAdmin, (req, res) => {
    const { request_id, status, admin_remark } = req.body;
    const sql = "UPDATE leave_requests SET status = ?, admin_remark = ? WHERE id = ?";
    db.query(sql, [status, admin_remark, request_id], (err, result) => {
        if (err) return res.status(500).json({ success: false });
        res.json({ success: true, message: `申请已${status === 'Approved' ? '批准' : '拒绝'}` });
    });
});

// --- 管理员后台接口 (全部加入 isAdmin 保护) ---

app.get('/api/admin/attendance-summary', authenticateToken, isAdmin, (req, res) => {
    const sql = `
        SELECT u.username, u.staff_id, a.type, a.status, a.punch_time, a.is_suspicious, a.is_late -- 👈 确保这里加了 a.is_late
        FROM users u
        LEFT JOIN (
            SELECT * FROM attendances WHERE id IN (SELECT MAX(id) FROM attendances GROUP BY user_id)
        ) a ON u.id = a.user_id
    `;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ success: false });
        res.json({ success: true, summary: results });
    });
});

app.get('/api/admin/pending-leaves', authenticateToken, isAdmin, (req, res) => {
    const sql = `
        SELECT lr.*, u.username, u.staff_id 
        FROM leave_requests lr
        JOIN users u ON lr.user_id = u.id
        WHERE lr.status = 'Pending'
        ORDER BY lr.created_at ASC
    `;
    db.query(sql, (err, results) => {
        if (err) return res.status(500).json({ success: false });
        res.json({ success: true, requests: results });
    });
});

app.listen(5001, () => console.log('🚀 Backend with Role Security on: http://localhost:5001'));