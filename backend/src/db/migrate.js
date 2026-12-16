const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

function splitSqlStatements(sql) {
  const withoutLineComments = sql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  return withoutLineComments
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

async function runMigrations({ dbNameOverride = null, configureRestrictedUser = true } = {}) {
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = Number(process.env.DB_PORT || 3306);
  const adminUser = process.env.DB_ADMIN_USER || process.env.DB_USER || 'root';
  const adminPassword = process.env.DB_ADMIN_PASSWORD ?? process.env.DB_PASSWORD ?? '';
  const dbName = dbNameOverride || process.env.DB_NAME || 'health_preauth';

  const conn = await mysql.createConnection({
    host,
    port,
    user: adminUser,
    password: adminPassword,
    timezone: 'Z',
    multipleStatements: false,
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== 'false',
  });

  try {
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await conn.query(`USE \`${dbName}\``);

    const schemaPath = path.join(__dirname, 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    const statements = splitSqlStatements(schemaSql);
    for (const stmt of statements) {
      await conn.query(stmt);
    }

    if (configureRestrictedUser && process.env.APP_DB_USER && process.env.APP_DB_PASSWORD) {
      const appUser = process.env.APP_DB_USER;
      const appPass = process.env.APP_DB_PASSWORD;
      const insertOnlyTables = [
        'status_history',
        'remarks',
        'preauth_versions',
        'estimate_lines',
        'cover_ledger',
        'payments',
      ];
      const mutableTables = [
        'hospitals',
        'policies',
        'covers',
        'members',
        'diagnosis_codes',
        'member_diseases',
        'procedures',
        'non_payables',
        'users',
        'sessions',
        'settings',
        'preauths',
        'discharges',
        'final_bills',
        'bill_lines',
        'settlements',
        'attachments',
        'notifications',
      ];

      for (const hostScope of ['127.0.0.1', 'localhost']) {
        await conn.query(
          `CREATE USER IF NOT EXISTS ?@? IDENTIFIED BY ?`,
          [appUser, hostScope, appPass]
        );
        for (const tbl of mutableTables) {
          await conn.query(
            `GRANT SELECT, INSERT, UPDATE, DELETE ON \`${dbName}\`.\`${tbl}\` TO ?@?`,
            [appUser, hostScope]
          );
        }
        for (const tbl of insertOnlyTables) {
          await conn
            .query(`REVOKE UPDATE, DELETE ON \`${dbName}\`.\`${tbl}\` FROM ?@?`, [appUser, hostScope])
            .catch(() => {});
          await conn.query(
            `GRANT SELECT, INSERT ON \`${dbName}\`.\`${tbl}\` TO ?@?`,
            [appUser, hostScope]
          );
        }
      }
      await conn.query('FLUSH PRIVILEGES');
    }
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  runMigrations()
    .then(() => {
      console.log('Database migrations completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

module.exports = { runMigrations };
