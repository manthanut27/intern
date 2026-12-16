process.env.DB_NAME = 'health_preauth_test';
const request = require('supertest');
const { createApp } = require('../src/app');
const { runMigrations } = require('../src/db/migrate');
const { seedDatabase } = require('../src/db/seed');
const { getPool, closePool } = require('../src/db/pool');

const app = createApp();

async function loginAs(username, password = 'Demo@123') {
  const res = await request(app).post('/api/auth/login').send({ username, password });
  expect(res.status).toBe(200);
  return res.body.token;
}

describe('Hospital Desk User Management (/api/users)', () => {
  let deskA;
  let deskB;
  let mo;
  let cm1;
  let memberAarav;

  beforeAll(async () => {
    await runMigrations();
    await seedDatabase();
    deskA = await loginAs('desk_hosp_a');
    deskB = await loginAs('desk_hosp_b');
    mo = await loginAs('mo_dr_sen');
    cm1 = await loginAs('cm_neha');
    memberAarav = await loginAs('member_aarav');
  });

  afterAll(async () => {
    await closePool();
  });

  test('rejects unauthenticated and non-hospital_desk roles', async () => {
    const unauth = await request(app).get('/api/users');
    expect(unauth.status).toBe(401);

    for (const token of [mo, cm1, memberAarav]) {
      const listRes = await request(app).get('/api/users').set('Authorization', `Bearer ${token}`);
      expect(listRes.status).toBe(403);

      const createRes = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${token}`)
        .send({ username: 'unauth_u', name: 'Unauth', password: 'Password@123' });
      expect(createRes.status).toBe(403);
    }
  });

  test('lists only same-hospital hospital_desk users without password_hash', async () => {
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${deskA}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.users)).toBe(true);
    expect(res.body.users.length).toBeGreaterThanOrEqual(1);
    for (const u of res.body.users) {
      expect(u.role).toBe('hospital_desk');
      expect(u.hospital_id).toBe(1);
      expect(u.password_hash).toBeUndefined();
    }
    expect(res.body.users.some((u) => u.username === 'desk_hosp_b')).toBe(false);
  });

  test('prevents privilege escalation and cross-hospital user creation', async () => {
    const escalRole = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${deskA}`)
      .send({
        username: 'escalate_admin',
        name: 'Bad Actor',
        password: 'Password@123',
        role: 'admin',
      });
    expect(escalRole.status).toBe(403);

    const crossHosp = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${deskA}`)
      .send({
        username: 'cross_hosp_user',
        name: 'Cross Hospital',
        password: 'Password@123',
        hospital_id: 2,
      });
    expect(crossHosp.status).toBe(403);
  });

  test('creates same-hospital desk user with hashed password, rejects duplicates, and allows login', async () => {
    const newUsername = `desk_hosp_a_new_${Date.now()}`;
    const createRes = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${deskA}`)
      .send({
        username: newUsername,
        name: 'Priya Desk Staff',
        password: 'StaffPassword@1',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.user.username).toBe(newUsername);
    expect(createRes.body.user.role).toBe('hospital_desk');
    expect(createRes.body.user.hospital_id).toBe(1);
    expect(createRes.body.user.password_hash).toBeUndefined();

    // Verify DB password is hashed
    const [dbRows] = await getPool().query('SELECT password_hash, hospital_id, role FROM users WHERE username = ?', [newUsername]);
    expect(dbRows).toHaveLength(1);
    expect(dbRows[0].password_hash).not.toBe('StaffPassword@1');
    expect(dbRows[0].password_hash.startsWith('$2')).toBe(true);
    expect(dbRows[0].hospital_id).toBe(1);
    expect(dbRows[0].role).toBe('hospital_desk');

    // Duplicate username rejected
    const dupRes = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${deskA}`)
      .send({
        username: newUsername,
        name: 'Duplicate User',
        password: 'StaffPassword@1',
      });
    expect(dupRes.status).toBe(409);

    // Newly created user can log in and is scoped to Hospital 1
    const newToken = await loginAs(newUsername, 'StaffPassword@1');
    const meRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${newToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.role).toBe('hospital_desk');
    expect(meRes.body.user.hospital_id).toBe(1);

    // Hospital B cannot see Hospital A's newly created user
    const deskBList = await request(app).get('/api/users').set('Authorization', `Bearer ${deskB}`);
    expect(deskBList.status).toBe(200);
    expect(deskBList.body.users.some((u) => u.username === newUsername)).toBe(false);
  });
});
