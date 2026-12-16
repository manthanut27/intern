const mysql = require('mysql2/promise');
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

function getDbConfig(overrides = {}) {
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'health_preauth',
    waitForConnections: true,
    connectionLimit: 15,
    queueLimit: 0,
    timezone: 'Z', // Store and read DATETIME in UTC
    decimalNumbers: false, // Keep DECIMAL as exact strings for decimal.js
    multipleStatements: false,
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== 'false',
    ...overrides,
  };
}

let pool = null;

function getPool() {
  if (!pool) {
    pool = mysql.createPool(getDbConfig());
    pool.pool.on('connection', (connection) => {
      connection.query("SET time_zone = '+00:00'");
    });
  }
  return pool;
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

async function withTransaction(fn) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch (_) {
      // ignore rollback errors
    }
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  getDbConfig,
  getPool,
  closePool,
  withTransaction,
};
