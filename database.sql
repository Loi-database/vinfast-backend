-- =====================================================================
-- CƠ SỞ DỮ LIỆU HỢP NHẤT: WEBSITE BÁN XE & OMNICHANNEL SOCIAL CRM
-- Tương thích SQLite & MySQL
-- =====================================================================

CREATE TABLE IF NOT EXISTS cars (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  segment TEXT NOT NULL,
  engine TEXT NOT NULL DEFAULT 'dien',
  price INTEGER NOT NULL,
  stock INTEGER NOT NULL DEFAULT 10,
  hot INTEGER NOT NULL DEFAULT 0,
  img TEXT NOT NULL,
  speed TEXT,
  range_km TEXT,
  seats TEXT,
  power TEXT,
  description TEXT,
  specs TEXT
);

CREATE TABLE IF NOT EXISTS customer_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT NOT NULL,
  pass TEXT NOT NULL,
  address TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS staff_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  pass TEXT NOT NULL,
  role TEXT NOT NULL, -- 'admin', 'sale', 'ops'
  title TEXT,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'web', -- 'fb', 'web', 'zalo', 'shop', 'telegram'
  channel_label TEXT NOT NULL,
  last_msg TEXT,
  last_time TEXT,
  unread INTEGER NOT NULL DEFAULT 0,
  tags TEXT NOT NULL DEFAULT '[]', -- JSON array
  score INTEGER NOT NULL DEFAULT 60,
  bot_active INTEGER NOT NULL DEFAULT 1,
  note TEXT,
  car TEXT,
  assignee_email TEXT,
  assignee_name TEXT,
  external_sender_id TEXT
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL,
  sender_type TEXT NOT NULL, -- 'in', 'out', 'bot', 'system'
  content TEXT NOT NULL,
  msg_time TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_date TEXT NOT NULL,
  time_slot TEXT NOT NULL,
  car TEXT NOT NULL,
  service_type TEXT NOT NULL,
  location TEXT,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'Chờ xác nhận',
  demo_plate TEXT DEFAULT '',
  driver_name TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS demo_fleet (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  car_name TEXT NOT NULL,
  plate TEXT NOT NULL,
  color TEXT NOT NULL,
  battery INTEGER NOT NULL DEFAULT 90,
  odo INTEGER NOT NULL DEFAULT 1200,
  location TEXT NOT NULL DEFAULT 'Showroom chính',
  status TEXT NOT NULL DEFAULT 'Sẵn sàng'
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  customer_id INTEGER,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT,
  car TEXT NOT NULL,
  color TEXT,
  method TEXT,
  deposit INTEGER NOT NULL DEFAULT 15000000,
  car_price INTEGER NOT NULL,
  note TEXT,
  order_date TEXT NOT NULL,
  status INTEGER NOT NULL DEFAULT 0, -- 0: Chờ xác nhận, 1: Đang xử lý, 2: Hoàn thành, 3: Đã hủy
  vin_code TEXT DEFAULT '',
  pdi_status TEXT DEFAULT 'Chờ kiểm tra PDI'
);

CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  req_type TEXT NOT NULL,
  topic TEXT NOT NULL,
  content TEXT NOT NULL,
  created_time TEXT NOT NULL,
  status INTEGER NOT NULL DEFAULT 0 -- 0: Chờ xử lý, 1: Đã xử lý
);
