const express = require('express');
const db = require('../db');
const omni = require('../services/omnichannel');

module.exports = function createApiRouter(io) {
  const router = express.Router();

  const broadcast = (type, payload = {}) => {
    io.emit('state:updated', { type, payload, ts: Date.now() });
  };

  router.get('/health', (req, res) => {
    res.json({ ok: true, service: 'vinfast-omnichannel-backend', time: new Date().toISOString() });
  });

  // Trả về toàn bộ trạng thái hệ thống cho Frontend đồng bộ
  router.get('/bootstrap', (req, res) => {
    res.json(db.getFullState());
  });

  // ================= AUTH KHÁCH HÀNG =================
  router.post('/auth/customer/login', (req, res) => {
    const ident = String(req.body.ident || '').trim().toLowerCase();
    const pass = String(req.body.pass || '');
    const users = db.all('SELECT * FROM customer_accounts');
    const user = users.find(u =>
      (u.email.toLowerCase() === ident || omni.normalizePhone(u.phone) === omni.normalizePhone(ident)) && u.pass === pass
    );
    if (!user) return res.status(401).json({ error: 'Email / SĐT hoặc mật khẩu không chính xác!' });
    if (!user.active) return res.status(403).json({ error: 'Tài khoản của bạn đang bị tạm khóa!' });
    res.json({ user: { id: user.id, name: user.name, email: user.email, phone: user.phone, address: user.address, active: Boolean(user.active) } });
  });

  router.post('/auth/customer/register', (req, res) => {
    const { name, phone, email, address = '', pass } = req.body;
    const existed = db.get('SELECT id FROM customer_accounts WHERE lower(email)=?', [String(email || '').toLowerCase()]);
    if (existed) return res.status(400).json({ error: 'Email này đã được đăng ký!' });

    const r = db.run(
      'INSERT INTO customer_accounts (name, email, phone, pass, address, active) VALUES (?,?,?,?,?,1)',
      [name, email, phone, pass, address]
    );
    omni.upsertConversationAndStitch({ name, phone, channel: 'web', channelLabel: 'Web Account', last: 'Đăng ký tài khoản mới', scoreBoost: 5, tag: 'Thành viên mới' });
    broadcast('NEW_CUSTOMER');
    res.json({ user: { id: r.lastInsertRowid, name, email, phone, address, active: true } });
  });

  // ================= AUTH NHÂN VIÊN & ADMIN =================
  router.post('/auth/staff/login', (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const pass = String(req.body.pass || '');
    const acc = db.get('SELECT * FROM staff_accounts WHERE lower(email)=? AND pass=? AND active=1', [email, pass]);
    if (!acc) return res.status(401).json({ error: 'Email hoặc mật khẩu không đúng!' });
    res.json({ user: { id: acc.id, name: acc.name, email: acc.email, role: acc.role, title: acc.title, active: Boolean(acc.active) } });
  });

  // ================= XE VINFAST =================
  router.get('/cars', (req, res) => {
    res.json(db.getFullState().cars);
  });

  router.put('/cars/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const { price, stock, hot } = req.body;
    db.run('UPDATE cars SET price=?, stock=?, hot=? WHERE id=?', [parseInt(price), parseInt(stock), hot ? 1 : 0, id]);
    broadcast('CAR_UPDATE');
    res.json({ ok: true });
  });

  // ================= HỘI THOẠI & TIN NHẮN =================
  router.put('/conversations/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const conv = db.get('SELECT * FROM conversations WHERE id=?', [id]);
    if (!conv) return res.status(404).json({ error: 'Not found' });

    const { unread, botActive, note, car, tags, score, assigneeEmail, assigneeName, systemLog } = req.body;
    const nextTags = tags !== undefined ? JSON.stringify(Array.isArray(tags) ? tags : []) : conv.tags;
    const nextScore = score !== undefined ? Math.max(0, Math.min(100, parseInt(score) || 0)) : conv.score;
    db.run(
      'UPDATE conversations SET unread=?, bot_active=?, note=?, car=?, tags=?, score=?, assignee_email=?, assignee_name=? WHERE id=?',
      [
        unread !== undefined ? unread : conv.unread,
        botActive !== undefined ? (botActive ? 1 : 0) : conv.bot_active,
        note !== undefined ? note : conv.note,
        car !== undefined ? car : conv.car,
        nextTags,
        nextScore,
        assigneeEmail !== undefined ? assigneeEmail : conv.assignee_email,
        assigneeName !== undefined ? assigneeName : conv.assignee_name,
        id
      ]
    );
    if (systemLog) {
      db.run('INSERT INTO messages (conversation_id, sender_type, content, msg_time) VALUES (?,?,?,?)', [id, 'system', systemLog, omni.nowTime()]);
    }
    broadcast('CONV_UPDATE', { convId: id });
    res.json({ ok: true });
  });

  router.post('/messages', (req, res) => {
    const { conversationId, senderType = 'out', content } = req.body;
    const conv = db.get('SELECT * FROM conversations WHERE id=?', [parseInt(conversationId)]);
    if (!conv || !content) return res.status(400).json({ error: 'Invalid payload' });

    const t = omni.nowTime();
    db.run('INSERT INTO messages (conversation_id, sender_type, content, msg_time) VALUES (?,?,?,?)', [conv.id, senderType, content, t]);
    if (senderType === 'out') {
      db.run('UPDATE conversations SET last_msg=?, last_time=?, bot_active=0 WHERE id=?', [content, t, conv.id]);
    }
    broadcast('NEW_STAFF_MSG', { convId: conv.id, phone: conv.phone });
    res.json({ ok: true });
  });

  // ================= ĐẶT LỊCH LÁI THỬ =================
  router.post('/bookings', (req, res) => {
    const { date, slot, car, type = 'Lái thử xe', location = 'Tại Showroom', name, phone, note = '', staffName = '' } = req.body;
    const conflict = db.get('SELECT * FROM bookings WHERE booking_date=? AND time_slot=? AND car=?', [date, slot, car]);
    if (conflict) {
      return res.status(409).json({ error: `Trùng lịch! Xe ${car} khung ${slot} ngày ${date} đã được giữ cho ${conflict.customer_name}.` });
    }
    const status = staffName ? 'Đã xác nhận' : 'Chờ xác nhận';
    db.run(
      'INSERT INTO bookings (booking_date, time_slot, car, service_type, location, customer_name, phone, note, status) VALUES (?,?,?,?,?,?,?,?,?)',
      [date, slot, car, type, location, name, phone, note, status]
    );
    const conv = omni.upsertConversationAndStitch({ name, phone, channel: 'web', channelLabel: 'Web Chat', car, last: `Đặt lịch ${type} ${car} (${date})`, scoreBoost: 15, tag: 'Đã đặt lịch' });
    db.run('INSERT INTO messages (conversation_id, sender_type, content, msg_time) VALUES (?,?,?,?)', [
      conv.id, 'system', `📅 ${staffName ? staffName + ' đã chốt' : 'Khách đặt'} lịch ${type} · ${car} (${date} · ${slot})`, omni.nowTime()
    ]);
    if (staffName) {
      db.run('INSERT INTO messages (conversation_id, sender_type, content, msg_time) VALUES (?,?,?,?)', [
        conv.id, 'out', `Showroom đã xác nhận lịch ${type} xe ${car} ngày ${date} (${slot}) cho anh/chị ${name} ạ!`, omni.nowTime()
      ]);
    }
    broadcast('NEW_BOOKING');
    res.json({ ok: true });
  });

  router.put('/bookings/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const b = db.get('SELECT * FROM bookings WHERE id=?', [id]);
    if (!b) return res.status(404).json({ error: 'Not found' });
    const { status, demoPlate, driverName, note } = req.body;
    db.run(
      'UPDATE bookings SET status=?, demo_plate=?, driver_name=?, note=? WHERE id=?',
      [
        status !== undefined ? status : b.status,
        demoPlate !== undefined ? demoPlate : (b.demo_plate || ''),
        driverName !== undefined ? driverName : (b.driver_name || ''),
        note !== undefined ? note : (b.note || ''),
        id
      ]
    );
    broadcast('BOOKING_UPDATE');
    res.json({ ok: true });
  });

  // ================= ĐỘI XE DEMO LÁI THỬ =================
  router.post('/demo-fleet', (req, res) => {
    const { carName, plate, color, battery = 95, odo = 0, location = 'Showroom chính', status = 'Sẵn sàng' } = req.body;
    if (!carName || !plate) return res.status(400).json({ error: 'Thiếu tên xe hoặc biển số' });
    db.run(
      'INSERT INTO demo_fleet (car_name, plate, color, battery, odo, location, status) VALUES (?,?,?,?,?,?,?)',
      [carName, plate, color || 'Trắng Ngọc', parseInt(battery) || 95, parseInt(odo) || 0, location, status]
    );
    broadcast('FLEET_UPDATE');
    res.json({ ok: true });
  });

  router.put('/demo-fleet/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const f = db.get('SELECT * FROM demo_fleet WHERE id=?', [id]);
    if (!f) return res.status(404).json({ error: 'Not found' });
    const { battery, odo, location, status } = req.body;
    db.run(
      'UPDATE demo_fleet SET battery=?, odo=?, location=?, status=? WHERE id=?',
      [
        battery !== undefined ? Math.max(0, Math.min(100, parseInt(battery) || 0)) : f.battery,
        odo !== undefined ? Math.max(0, parseInt(odo) || 0) : f.odo,
        location !== undefined ? location : f.location,
        status !== undefined ? status : f.status,
        id
      ]
    );
    broadcast('FLEET_UPDATE');
    res.json({ ok: true });
  });

  router.delete('/demo-fleet/:id', (req, res) => {
    const id = parseInt(req.params.id);
    db.run('DELETE FROM demo_fleet WHERE id=?', [id]);
    broadcast('FLEET_UPDATE');
    res.json({ ok: true });
  });

  // ================= ĐƠN ĐẶT CỌC =================
  router.post('/orders', (req, res) => {
    const { customerId = null, name, phone, address, car, color, method, deposit = 15000000, carPrice, note = '' } = req.body;
    const code = 'DH-' + Math.floor(1000 + Math.random() * 9000);
    db.run(
      'INSERT INTO orders (code, customer_id, name, phone, address, car, color, method, deposit, car_price, note, order_date, status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0)',
      [code, customerId, name, phone, address, car, color, method, deposit, carPrice, note, omni.nowFullDate()]
    );
    const conv = omni.upsertConversationAndStitch({ name, phone, channel: 'web', channelLabel: 'Web Chat', car, last: `Đặt cọc ${code} (${car})`, scoreBoost: 25, tag: 'Đã đặt cọc' });
    db.run('INSERT INTO messages (conversation_id, sender_type, content, msg_time) VALUES (?,?,?,?)', [
      conv.id, 'system', `💳 Đơn đặt cọc mới ${code}: ${car} (${color}) - 15.000.000đ`, omni.nowTime()
    ]);
    broadcast('NEW_ORDER');
    res.json({ ok: true, code });
  });

  router.put('/orders/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const o = db.get('SELECT * FROM orders WHERE id=?', [id]);
    if (!o) return res.status(404).json({ error: 'Not found' });
    const { status, vinCode, pdiStatus } = req.body;
    db.run(
      'UPDATE orders SET status=?, vin_code=?, pdi_status=? WHERE id=?',
      [
        status !== undefined ? parseInt(status) : o.status,
        vinCode !== undefined ? vinCode : (o.vin_code || ''),
        pdiStatus !== undefined ? pdiStatus : (o.pdi_status || 'Chờ kiểm tra PDI'),
        id
      ]
    );
    broadcast('ORDER_UPDATE');
    res.json({ ok: true });
  });

  // ================= PHIẾU HỖ TRỢ / CSKH =================
  router.post('/tickets', (req, res) => {
    const { name, phone, type = 'Hỗ trợ kỹ thuật', topic, content } = req.body;
    db.run('INSERT INTO tickets (name, phone, req_type, topic, content, created_time, status) VALUES (?,?,?,?,?,?,0)', [
      name, phone, type, topic, content, omni.nowFullDate()
    ]);
    const conv = omni.upsertConversationAndStitch({ name, phone, channel: 'web', channelLabel: 'Web Chat', last: `[${type}] ${topic}`, scoreBoost: 10, tag: 'CSKH' });
    db.run('INSERT INTO messages (conversation_id, sender_type, content, msg_time) VALUES (?,?,?,?)', [
      conv.id, 'in', `[${topic}] ${content}`, omni.nowTime()
    ]);
    broadcast('NEW_TICKET');
    res.json({ ok: true });
  });

  router.put('/tickets/:id', (req, res) => {
    db.run('UPDATE tickets SET status=? WHERE id=?', [parseInt(req.body.status), parseInt(req.params.id)]);
    broadcast('TICKET_UPDATE');
    res.json({ ok: true });
  });

  // ================= QUẢN LÝ TÀI KHOẢN KHÁCH HÀNG =================
  router.put('/customers/:id/toggle', (req, res) => {
    const id = parseInt(req.params.id);
    const u = db.get('SELECT active FROM customer_accounts WHERE id=?', [id]);
    if (!u) return res.status(404).json({ error: 'Not found' });
    db.run('UPDATE customer_accounts SET active=? WHERE id=?', [u.active ? 0 : 1, id]);
    broadcast('CUST_UPDATE', { customerId: id });
    res.json({ ok: true });
  });

  router.delete('/customers/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const u = db.get('SELECT id FROM customer_accounts WHERE id=?', [id]);
    if (!u) return res.status(404).json({ error: 'Not found' });
    db.run('DELETE FROM customer_accounts WHERE id=?', [id]);
    broadcast('CUST_UPDATE', { customerId: id, deleted: true });
    res.json({ ok: true });
  });

  return router;
};
