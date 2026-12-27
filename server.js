const mysql = require('mysql2/promise');
const createApi = require('./api');

const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, JWT_SECRET, PORT = 5001 } = process.env;
if (!DB_USER || !DB_PASSWORD || !DB_NAME || !JWT_SECRET) throw new Error('Fill in .env first, see .env.example');

const pool = mysql.createPool({ host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, database: DB_NAME, dateStrings: ['DATE'] });
const query = async (sql, params) => (await pool.query(sql, params))[0];

createApi({ query, secret: JWT_SECRET }).listen(PORT, () => console.log(`API on http://localhost:${PORT}`));
