const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const { Pool } = require('pg');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'vinfast_crm.sqlite');
const SCHEMA_FILE = path.join(__dirname, 'database.sql');

let sqliteDb = null;
let pgPool = null;
let usePg = false;

function toPgSql(sql) {
  let idx = 0;
  let out = '';
  let inSingle = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== '\\') {
      inSingle = !inSingle;
      out += ch;
    } else if (ch === '?' && !inSingle) {
      idx += 1;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function saveSqlite() {
  if (!sqliteDb) return;
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const data = sqliteDb.export();
  fs.writeFileSync(DB_FILE, Buffer.from(data));
}

async function all(sql, params = []) {
  if (usePg) {
    const res = await pgPool.query(toPgSql(sql), params);
    return res.rows;
  }
  const stmt = sqliteDb.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

async function get(sql, params = []) {
  const rows = await all(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

async function run(sql, params = []) {
  if (usePg) {
    let pgSql = toPgSql(sql);
    const isInsert = /^\s*INSERT\s+INTO\s+/i.test(pgSql);
    if (isInsert && !/\bRETURNING\b/i.test(pgSql)) {
      pgSql = pgSql.replace(/;\s*$/, '') + ' RETURNING id';
    }
    const res = await pgPool.query(pgSql, params);
    return { lastInsertRowid: res.rows && res.rows[0] ? res.rows[0].id : null };
  }
  const stmt = sqliteDb.prepare(sql);
  stmt.run(params);
  stmt.free();
  const idRow = await get('SELECT last_insert_rowid() AS id');
  saveSqlite();
  return { lastInsertRowid: idRow ? idRow.id : null };
}

async function syncPgSequences() {
  if (!usePg) return;
  const tables = ['cars', 'customer_accounts', 'staff_accounts', 'conversations', 'messages', 'bookings', 'demo_fleet', 'orders', 'tickets'];
  for (const tbl of tables) {
    await pgPool.query(
      `SELECT setval(pg_get_serial_sequence('${tbl}', 'id'), COALESCE((SELECT MAX(id) FROM ${tbl}), 1), (SELECT COUNT(*) > 0 FROM ${tbl}))`
    );
  }
}

async function seedInitialData() {
  const count = await get('SELECT COUNT(*) AS cnt FROM cars');
  if (count && Number(count.cnt) > 0) return;

  const cars = [
    [1, 'VinFast VF 3', 'Mini SUV', 'dien', 299000000, 48, 1, 'uploads/1766206619_edit_0_1766205225_edit_0_Screenshot 2025-12-20 113025.png', '100 km/h', '215 km', '4 Chỗ', '32 kW', 'Mẫu xe điện quốc dân, nhỏ gọn, cá tính, phù hợp di chuyển linh hoạt trong đô thị.', 'Phạm vi di chuyển: 215 km\nCông suất: 32 kW\nKích thước: 3.190 x 1.679 x 1.622 mm\nSạc nhanh: 10-70% trong 36 phút'],
    [2, 'VinFast VF 5 Plus', 'SUV Hạng A', 'dien', 529000000, 27, 0, 'uploads/1766206307_edit_0_12.webp', '130 km/h', '326 km', '5 Chỗ', '100 kW', 'SUV điện hạng A, thiết kế trẻ trung hiện đại, trang bị 6 túi khí và nhiều công nghệ thông minh.', 'Phạm vi di chuyển: 326 km\nCông suất: 100 kW\nMô-men xoắn: 135 Nm\nSố túi khí: 6 túi khí'],
    [3, 'VinFast VF 6 Plus', 'SUV Hạng B', 'dien', 749000000, 30, 1, 'uploads/1766236935_edit_0_vf6x.png', '150 km/h', '399 km', '5 Chỗ', '150 kW', 'Tuyệt tác thiết kế từ Torino Design, hỗ trợ lái ADAS cấp độ 2, màn hình giải trí 12.9 inch.', 'Phạm vi di chuyển: 399 km\nCông suất: 150 kW\nMàn hình: 12.9 inch\nTrục cơ sở: 2.730 mm'],
    [4, 'VinFast VF 7 Plus', 'SUV Hạng C', 'dien', 999000000, 10, 1, 'uploads/1766207074_0_product-CE1V.webp', '175 km/h', '431 km', '5 Chỗ', '260 kW', 'SUV điện hạng C với thiết kế Vũ trụ phi đối xứng thời thượng, tăng tốc 0-100km/h chỉ 5.8 giây.', 'Kích thước: 4.545 x 1.890 x 1.635 mm\nĐộng cơ: AWD 260 kW\nQuãng đường: 431 km/lần sạc\nAn toàn: 8 túi khí, ADAS cấp 2'],
    [5, 'VinFast VF 8 Plus', 'SUV Hạng D', 'dien', 1270000000, 12, 1, 'uploads/1766206662_edit_0_vf8plus.webp', '200 km/h', '471 km', '5 Chỗ', '300 kW', 'SUV hạng D đẳng cấp toàn cầu, hai động cơ điện dẫn động 4 bánh AWD cùng cửa sổ trời Panorama.', 'Phạm vi di chuyển: 471 km\nCông suất: 300 kW (402 mã lực)\nTăng tốc 0-100km/h: 5.5s\nDẫn động: AWD 2 cầu toàn thời gian'],
    [6, 'VinFast VF 9 Plus', 'SUV Hạng E', 'dien', 1699000000, 6, 1, 'uploads/1766205624_edit_0_CE11.webp', '200 km/h', '602 km', '6-7 Chỗ', '300 kW', 'SUV hạng E full-size, hàng ghế cơ trưởng tích hợp massage, thông gió và quãng đường hơn 600km.', 'Phạm vi di chuyển: 602 km\nCông suất: 300 kW\nSố chỗ ngồi: 6 hoặc 7\nGhế thương gia Massage: Có'],
    [7, 'VinFast Fadil', 'SUV Hạng A', 'xang', 425000000, 10, 0, 'uploads/Hinh-anh-Mua-xe-VinFast-Fadil-ban-cao-cap-tra-gop-mau-trang-white.png', '180 km/h', '5.89 L/100km', '5 Chỗ', '98 HP', 'Mẫu xe đô thị động cơ 1.4L mạnh mẽ nhất phân khúc, khung gầm chắc chắn và 6 túi khí an toàn.', 'Động cơ: 1.4L\nCông suất: 98 mã lực\nHộp số: CVT\nSố túi khí: 6'],
    [8, 'VinFast Lux A2.0', 'Sedan', 'xang', 1115000000, 15, 1, 'uploads/hinh-anh-tra-gop-Lux-A2.0-ban-cao-cap-mau-xanh-luxury-blue.png', '230 km/h', '8.39 L/100km', '5 Chỗ', '228 HP', 'Sedan hạng sang thiết kế Ý, khung gầm Đức, động cơ 2.0L Turbo kết hợp hộp số ZF 8 cấp.', 'Động cơ: 2.0L Turbo\nCông suất: 228 mã lực\nDẫn động: Cầu sau (RWD)\nHộp số: ZF 8 cấp'],
    [9, 'VinFast Lux SA2.0', 'SUV Hạng E', 'xang', 1552000000, 5, 1, 'uploads/hinh-anh-gia-VinFast-Lux-SA2.0-ban-nang-cao-plus-tra-gop-mau-xam-gray.png', '250 km/h', '10.5 L/100km', '7 Chỗ', '228 HP', 'SUV 7 chỗ đẳng cấp, dẫn động AWD chinh phục mọi địa hình với nội thất da Nappa sang trọng.', 'Động cơ: 2.0L Turbo\nCông suất: 228 mã lực\nDẫn động: AWD\nKhoảng sáng gầm: 195 mm']
  ];
  for (const c of cars) {
    await run('INSERT INTO cars (id, name, segment, engine, price, stock, hot, img, speed, range_km, seats, power, description, specs) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', c);
  }

  await run('INSERT INTO customer_accounts (id, name, email, phone, pass, address, active) VALUES (?,?,?,?,?,?,?)', [1, 'Trần Hoàng', 'hoang@gmail.com', '0901234567', '123456', 'Quận 7, TP.HCM', 1]);
  await run('INSERT INTO customer_accounts (id, name, email, phone, pass, address, active) VALUES (?,?,?,?,?,?,?)', [2, 'Lê Thị Mai', 'mai@gmail.com', '0912345678', '123456', 'Quận 1, TP.HCM', 1]);

  await run('INSERT INTO staff_accounts (id, name, email, pass, role, title, active) VALUES (?,?,?,?,?,?,?)', [1, 'Ngô Minh Lợi', 'admin@vinfast.vn', '123456', 'admin', 'Giám đốc Đại lý (Admin)', 1]);
  await run('INSERT INTO staff_accounts (id, name, email, pass, role, title, active) VALUES (?,?,?,?,?,?,?)', [2, 'Trần Thị Bích', 'sale@vinfast.vn', '123456', 'sale', 'Nhân viên Sale (Chat & Đặt lịch)', 1]);
  await run('INSERT INTO staff_accounts (id, name, email, pass, role, title, active) VALUES (?,?,?,?,?,?,?)', [3, 'Lê Văn Hùng', 'ops@vinfast.vn', '123456', 'ops', 'Nhân viên Điều phối Xe', 1]);

  const convs = [
    [1, 'Trần Hoàng', '0901234567', 'fb', 'Facebook + Web Chat', 'Em muốn trả góp khoảng 50% xe VF 6 Plus được không?', '10:55', 2, JSON.stringify(['Đang hỏi giá', 'Quan tâm VF 6']), 78, 0, 'Thích VF 6 Plus màu Trắng Ngọc. Đã xem thông số trên Web hôm qua, nay nhắn qua Fanpage.', 'VinFast VF 6 Plus', 'sale@vinfast.vn', 'Trần Thị Bích'],
    [2, 'Lê Thị Mai', '0912345678', 'web', 'Web Chat', 'Mình đã cọc 15tr, thứ 5 giao xe tận nhà Q.7 nhé', '09:25', 1, JSON.stringify(['Đã đặt cọc']), 92, 0, 'Đã cọc 15 triệu cho VF 5 Plus. Cần giao xe sớm.', 'VinFast VF 5 Plus', 'sale@vinfast.vn', 'Trần Thị Bích'],
    [3, 'Phạm Minh Quân', '0987654321', 'shop', 'Sàn TMĐT', 'Công ty mình mua 3 chiếc VF 8 Plus có chiết khấu thêm không?', 'Hôm qua', 0, JSON.stringify(['Khách VIP']), 95, 0, 'Khách doanh nghiệp mua lô 3 xe. Cần xuất hóa đơn VAT.', 'VinFast VF 8 Plus', 'admin@vinfast.vn', 'Ngô Minh Lợi'],
    [4, 'Nguyễn Thu Hà', '0933111222', 'zalo', 'Zalo OA', 'Bot AI đã tư vấn chính sách thuê pin VF 3', 'Hôm qua', 0, JSON.stringify(['Bot đang tiếp']), 54, 1, 'Quan tâm thuê pin VF 3.', 'VinFast VF 3', 'sale@vinfast.vn', 'Trần Thị Bích']
  ];
  for (const cv of convs) {
    await run('INSERT INTO conversations (id, name, phone, channel, channel_label, last_msg, last_time, unread, tags, score, bot_active, note, car, assignee_email, assignee_name) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', cv);
  }

  const msgs = [
    [1, 'system', '🔗 Tự động gộp hồ sơ từ Web Chat & Fanpage qua SĐT 0901234567', '10:40'],
    [1, 'in', 'Anh ơi VF 6 Plus còn màu trắng không ạ? Em muốn lái thử cuối tuần này', '10:42'],
    [1, 'bot', '🤖 [Trợ lý AI]: VinFast VF 6 Plus giá 749.000.000đ, miễn 100% lệ phí trước bạ. Em đã chuyển tiếp Tư vấn viên giữ lịch cho mình ạ!', '10:43'],
    [1, 'out', 'Chào em! Hiện Showroom có sẵn VF 6 Plus màu Trắng Ngọc để lái thử nhé!', '10:44'],
    [1, 'in', 'Dạ vâng, em muốn trả góp khoảng 50% xe VF 6 Plus được không ạ?', '10:55'],
    [2, 'in', 'Mình đã chuyển khoản cọc 15 triệu cho chiếc VF 5 Plus rồi nhé', '09:20'],
    [2, 'out', 'Dạ Showroom đã nhận được cọc của chị Mai! Bên em sẽ giao xe tận nhà Quận 7 đúng hẹn ạ.', '09:25'],
    [3, 'in', 'Công ty mình mua 3 chiếc VF 8 Plus có chiết khấu thêm không?', '16:40'],
    [3, 'out', 'Dạ chào anh Quân! Khách doanh nghiệp mua từ 2 xe trở lên được chiết khấu thêm 2% ạ.', '16:45'],
    [4, 'in', 'Cho mình hỏi gói thuê pin xe VF 3 hàng tháng bao nhiêu?', '15:05'],
    [4, 'bot', '🤖 [Trợ lý AI]: Gói thuê pin tiết kiệm chỉ từ 900.000đ/tháng (<1.500km) và đổi pin miễn phí nếu dưới 70% ạ.', '15:05']
  ];
  for (const m of msgs) {
    await run('INSERT INTO messages (conversation_id, sender_type, content, msg_time) VALUES (?,?,?,?)', m);
  }

  await run('INSERT INTO bookings (id, booking_date, time_slot, car, service_type, location, customer_name, phone, note, status, demo_plate, driver_name) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', [101, '2026-12-22', '10:00 - 11:00', 'VinFast VF 6 Plus', 'Lái thử xe', 'Tại Showroom', 'Trần Hoàng', '0901234567', 'Chuẩn bị bảng tính trả góp 50%', 'Đã xác nhận', '51K-886.06', 'Lê Văn Hùng']);
  await run('INSERT INTO bookings (id, booking_date, time_slot, car, service_type, location, customer_name, phone, note, status, demo_plate, driver_name) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', [102, '2026-12-23', '14:00 - 15:00', 'VinFast VF 5 Plus', 'Bàn giao xe', 'Tại nhà', 'Lê Thị Mai', '0912345678', 'Giao xe tận nhà Q.7', 'Đang chuẩn bị', 'Xe giao mới', 'Lê Văn Hùng']);

  await run('INSERT INTO orders (id, code, customer_id, name, phone, address, car, color, method, deposit, car_price, note, order_date, status, vin_code, pdi_status, discount, paid_amount, sale_name, payment_stage) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [1001, 'DH-1001', 2, 'Lê Thị Mai', '0912345678', 'Quận 1, TP.HCM', 'VinFast VF 5 Plus', 'Đỏ', 'banking', 15000000, 529000000, 'Chuyển khoản QR', '20/12/2026 09:20', 2, 'RLNVF5P26ST001928', 'Đã bàn giao', 0, 529000000, 'Trần Thị Bích', 'Đã tất toán 100%']);
  await run('INSERT INTO orders (id, code, customer_id, name, phone, address, car, color, method, deposit, car_price, note, order_date, status, vin_code, pdi_status, discount, paid_amount, sale_name, payment_stage) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [1002, 'DH-1002', 1, 'Trần Hoàng', '0901234567', 'Quận 7, TP.HCM', 'VinFast VF 6 Plus', 'Trắng', 'tragop', 15000000, 749000000, 'Trả góp 50% · 60 tháng', '21/12/2026 08:30', 0, '', 'Chờ kiểm tra PDI', 0, 15000000, 'Trần Thị Bích', 'Đã đặt cọc']);

  await run('INSERT INTO tickets (id, name, phone, req_type, topic, content, created_time, status) VALUES (?,?,?,?,?,?,?,?)', [1, 'Nguyễn Văn An', '0944029414', 'Hỗ trợ kỹ thuật', 'Tư vấn chính sách thuê Pin', 'Mình đi khoảng 2.000km/tháng nên chọn gói nào?', '21/12/2026 08:15', 1]);
  await run('INSERT INTO tickets (id, name, phone, req_type, topic, content, created_time, status) VALUES (?,?,?,?,?,?,?,?)', [2, 'Trần Hoàng', '0901234567', 'Tư vấn mua xe', 'VinFast VF 6 Plus', 'Cần tư vấn lắp trụ sạc tại nhà chung cư', '21/12/2026 09:00', 0]);

  await syncPgSequences();
}

async function seedDemoFleetIfEmpty() {
  const cnt = await get('SELECT COUNT(*) AS cnt FROM demo_fleet');
  if (cnt && Number(cnt.cnt) > 0) return;
  const fleet = [
    [1, 'VinFast VF 3', '51K-303.18', 'Vàng Nóc Trắng', 92, 840, 'Showroom chính', 'Sẵn sàng'],
    [2, 'VinFast VF 5 Plus', '51K-552.09', 'Xanh Dương', 85, 1650, 'Showroom chính', 'Sẵn sàng'],
    [3, 'VinFast VF 6 Plus', '51K-886.06', 'Trắng Ngọc', 78, 2140, 'Khu lái thử Q.7', 'Đã gán lịch'],
    [4, 'VinFast VF 7 Plus', '51K-779.12', 'Xám Xi Măng', 42, 3100, 'Trạm sạc V-Green', 'Đang sạc'],
    [5, 'VinFast VF 8 Plus', '51K-888.68', 'Đen Jet Black', 96, 1920, 'Showroom chính', 'Sẵn sàng'],
    [6, 'VinFast VF 9 Plus', '51K-999.09', 'Xanh Lục Bảo', 88, 1450, 'Showroom chính', 'Sẵn sàng']
  ];
  for (const f of fleet) {
    await run('INSERT INTO demo_fleet (id, car_name, plate, color, battery, odo, location, status) VALUES (?,?,?,?,?,?,?,?)', f);
  }
  await syncPgSequences();
}

async function ensureColumn(table, column, alterSql) {
  if (usePg) {
    const pgAlter = alterSql.replace(/\bADD\s+COLUMN\s+/i, 'ADD COLUMN IF NOT EXISTS ');
    await pgPool.query(pgAlter);
    return;
  }
  const cols = (await all(`PRAGMA table_info(${table})`)).map(c => c.name);
  if (!cols.includes(column)) {
    sqliteDb.run(alterSql);
  }
}

async function initDb() {
  const schema = fs.readFileSync(SCHEMA_FILE, 'utf8');

  if (process.env.DATABASE_URL) {
    usePg = true;
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false }
    });
    const pgSchema = schema
      .replace(/INTEGER\s+PRIMARY\s+KEY\s+AUTOINCREMENT/gi, 'SERIAL PRIMARY KEY')
      .replace(/DATETIME\s+DEFAULT\s+CURRENT_TIMESTAMP/gi, 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP');
    await pgPool.query(pgSchema);
    console.log('Connected to PostgreSQL (Cloud Database)');
  } else {
    usePg = false;
    const SQL = await initSqlJs();
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DB_FILE)) {
      const fileBuffer = fs.readFileSync(DB_FILE);
      sqliteDb = new SQL.Database(fileBuffer);
    } else {
      sqliteDb = new SQL.Database();
    }
    sqliteDb.exec(schema);
    console.log('Connected to local SQLite (data/vinfast_crm.sqlite)');
  }

  await ensureColumn('bookings', 'demo_plate', "ALTER TABLE bookings ADD COLUMN demo_plate TEXT DEFAULT ''");
  await ensureColumn('bookings', 'driver_name', "ALTER TABLE bookings ADD COLUMN driver_name TEXT DEFAULT ''");
  await ensureColumn('orders', 'vin_code', "ALTER TABLE orders ADD COLUMN vin_code TEXT DEFAULT ''");
  await ensureColumn('orders', 'pdi_status', "ALTER TABLE orders ADD COLUMN pdi_status TEXT DEFAULT 'Chờ kiểm tra PDI'");
  await ensureColumn('orders', 'discount', 'ALTER TABLE orders ADD COLUMN discount INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('orders', 'paid_amount', 'ALTER TABLE orders ADD COLUMN paid_amount INTEGER NOT NULL DEFAULT 15000000');
  await ensureColumn('orders', 'sale_name', "ALTER TABLE orders ADD COLUMN sale_name TEXT DEFAULT ''");
  await ensureColumn('orders', 'payment_stage', "ALTER TABLE orders ADD COLUMN payment_stage TEXT DEFAULT 'Đã đặt cọc'");

  await seedInitialData();
  await seedDemoFleetIfEmpty();
  if (!usePg) saveSqlite();
}

async function getFullState() {
  const cars = (await all('SELECT * FROM cars ORDER BY id ASC')).map(c => ({
    id: c.id, name: c.name, segment: c.segment, engine: c.engine,
    price: c.price, stock: c.stock, hot: c.hot, img: c.img,
    speed: c.speed, range: c.range_km, seats: c.seats, power: c.power,
    desc: c.description, specs: c.specs
  }));

  const customerAccounts = (await all('SELECT * FROM customer_accounts ORDER BY id ASC')).map(u => ({
    id: u.id, name: u.name, email: u.email, phone: u.phone,
    pass: u.pass, address: u.address, active: Boolean(u.active)
  }));

  const staffAccounts = (await all('SELECT * FROM staff_accounts ORDER BY id ASC')).map(u => ({
    id: u.id, name: u.name, email: u.email, pass: u.pass,
    role: u.role, title: u.title, active: Boolean(u.active)
  }));

  const conversations = (await all('SELECT * FROM conversations ORDER BY id DESC')).map(c => ({
    id: c.id, name: c.name, phone: c.phone, channel: c.channel,
    channelLabel: c.channel_label, last: c.last_msg, time: c.last_time,
    unread: c.unread, tags: JSON.parse(c.tags || '[]'),
    score: c.score, botActive: Boolean(c.bot_active),
    note: c.note, car: c.car,
    assigneeEmail: c.assignee_email, assigneeName: c.assignee_name
  }));

  const msgRows = await all('SELECT * FROM messages ORDER BY id ASC');
  const messagesByConv = {};
  for (const m of msgRows) {
    if (!messagesByConv[m.conversation_id]) messagesByConv[m.conversation_id] = [];
    messagesByConv[m.conversation_id].push({
      id: m.id, type: m.sender_type, text: m.content, time: m.msg_time
    });
  }

  const bookings = (await all('SELECT * FROM bookings ORDER BY id DESC')).map(b => ({
    id: b.id, date: b.booking_date, slot: b.time_slot, car: b.car,
    type: b.service_type, location: b.location, name: b.customer_name,
    phone: b.phone, note: b.note, status: b.status,
    demoPlate: b.demo_plate || '', driverName: b.driver_name || ''
  }));

  const demoFleet = (await all('SELECT * FROM demo_fleet ORDER BY id ASC')).map(f => ({
    id: f.id, carName: f.car_name, plate: f.plate, color: f.color,
    battery: f.battery, odo: f.odo, location: f.location, status: f.status
  }));

  const orders = (await all('SELECT * FROM orders ORDER BY id DESC')).map(o => ({
    id: o.id, code: o.code, customerId: o.customer_id,
    name: o.name, phone: o.phone, address: o.address,
    car: o.car, color: o.color, method: o.method,
    deposit: o.deposit, carPrice: o.car_price, note: o.note,
    date: o.order_date, status: o.status,
    vinCode: o.vin_code || '', pdiStatus: o.pdi_status || 'Chờ kiểm tra PDI',
    discount: o.discount || 0,
    paidAmount: o.paid_amount !== null && o.paid_amount !== undefined ? o.paid_amount : (o.deposit || 15000000),
    saleName: o.sale_name || '',
    paymentStage: o.payment_stage || (o.status === 2 ? 'Đã tất toán 100%' : 'Đã đặt cọc')
  }));

  const tickets = (await all('SELECT * FROM tickets ORDER BY id DESC')).map(t => ({
    id: t.id, name: t.name, phone: t.phone, type: t.req_type,
    topic: t.topic, content: t.content, time: t.created_time, status: t.status
  }));

  return { cars, customerAccounts, staffAccounts, conversations, messagesByConv, bookings, demoFleet, orders, tickets };
}

module.exports = { initDb, all, get, run, getFullState, isPostgres: () => usePg };
