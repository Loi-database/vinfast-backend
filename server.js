require('dotenv').config();
const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const db = require('./db');
const createApiRouter = require('./routes/api');
const createWebhookRouter = require('./routes/webhooks');

const PORT = process.env.PORT || 3000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

async function bootstrap() {
  await db.initDb();

  const app = express();
  app.use(cors({ origin: CORS_ORIGIN }));
  app.use(express.json({ limit: '5mb' }));

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: CORS_ORIGIN, methods: ['GET', 'POST', 'PUT'] }
  });

  io.on('connection', (socket) => {
    socket.on('typing:user', (data) => {
      socket.broadcast.emit('typing:user', data || {});
    });
    socket.on('typing:staff', (data) => {
      socket.broadcast.emit('typing:staff', data || {});
    });
  });

  app.use('/api', createApiRouter(io));
  app.use('/webhook', createWebhookRouter(io));

  app.use((err, req, res, next) => {
    console.error('API Error:', err);
    res.status(500).json({ error: err.message || 'Internal Server Error' });
  });

  const frontendDir = path.join(__dirname, '..', 'VinFast_Web_KhoaLuan');
  if (fs.existsSync(frontendDir)) {
    app.use(express.static(frontendDir));
  } else {
    app.get('/', (req, res) => {
      res.json({
        name: 'VinFast Omnichannel CRM Backend',
        status: 'running',
        endpoints: ['/api/health', '/api/bootstrap', '/webhook/web', '/webhook/facebook', '/webhook/zalo', '/webhook/shopee']
      });
    });
  }

  server.listen(PORT, () => {
    console.log(`VinFast Omnichannel Backend running on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
