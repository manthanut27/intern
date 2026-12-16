const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const authRoutes = require('./routes/auth');
const catalogRoutes = require('./routes/catalog');
const adminRoutes = require('./routes/admin');
const userRoutes = require('./routes/users');
const preauthRoutes = require('./routes/preauths');
const settlementRoutes = require('./routes/settlements');
const reportRoutes = require('./routes/reports');

function createApp() {
  const app = express();

  const allowedOrigins = new Set([
    process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]);
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.has(origin)) return cb(null, true);
        return cb(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'health-cashless-preauth-api' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api', catalogRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api', preauthRoutes);
  app.use('/api', settlementRoutes);
  app.use('/api', reportRoutes);

  app.use((err, _req, res, _next) => {
    console.error(err);
    if (err.name === 'MulterError') {
      return res.status(400).json({ error: err.message });
    }
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

module.exports = { createApp };
