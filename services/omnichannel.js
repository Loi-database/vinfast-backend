const db = require('../db');

const KNOWLEDGE_BASE = [
  {
    keys: ['thuê pin', 'pin', 'gói pin'],
    reply: '🔋 <strong>Chính sách Thuê Pin:</strong><br>• Gói Tiết kiệm: Từ 900.000đ/tháng (&lt;1.500 km).<br>• Gói Cố định: Không giới hạn số km.<br>• Miễn phí đổi pin mới trọn đời khi dung lượng dưới 70%.'
  },
  {
    keys: ['bảo hành', 'cứu hộ', 'bảo dưỡng'],
    reply: '🛡️ <strong>Bảo hành 10 Năm:</strong><br>• Bảo hành xe &amp; pin lên tới 10 năm hoặc 200.000 km.<br>• Cứu hộ 24/7 &amp; Mobile Service sửa chữa lưu động tận nhà.'
  },
  {
    keys: ['trạm sạc', 'v-green', 'sạc'],
    reply: '🔌 <strong>Trạm sạc V-Green:</strong><br>• Hơn 150.000 cổng sạc phủ khắp 63 tỉnh thành.<br>• Sạc nhanh DC 10-70% chỉ trong 25-35 phút.'
  },
  {
    keys: ['trả góp', 'lăn bánh', 'vay', 'ngân hàng'],
    reply: '💳 <strong>Trả góp &amp; Lăn bánh:</strong><br>• Xe điện được miễn <strong>100% lệ phí trước bạ</strong>.<br>• Hỗ trợ vay ngân hàng tối đa 80% giá trị xe, thời hạn tới 8 năm.'
  },
  {
    keys: ['lái thử', 'showroom', 'đặt lịch'],
    reply: '🚗 <strong>Đăng ký Lái thử:</strong><br>Showroom hỗ trợ mang xe lái thử tận nhà hoặc tại Showroom. Bạn để lại SĐT để nhân viên giữ lịch ngay nhé!'
  }
];

function normalizePhone(p) {
  return String(p || '').replace(/\D/g, '');
}

function nowTime() {
  const d = new Date();
  return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
}

function nowFullDate() {
  const d = new Date();
  const dd = d.getDate().toString().padStart(2, '0');
  const mm = (d.getMonth() + 1).toString().padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()} ${nowTime()}`;
}

function formatMoney(n) {
  return new Intl.NumberFormat('vi-VN').format(Math.round(n || 0)) + ' VNĐ';
}

const EXTRA_CAR_ALIASES = [
  { keys: ['mpv 7', 'mpv7', 'vf mpv'], name: 'VinFast MPV 7', segment: 'MPV 7 Chỗ', price: 819000000, range: '450 km', power: '150 kW', engine: 'dien' },
  { keys: ['limo green', 'limogreen'], name: 'VinFast Limo Green', segment: 'MPV Dịch vụ 7 Chỗ', price: 749000000, range: '450 km', power: '150 kW', engine: 'dien' },
  { keys: ['minio green', 'minio'], name: 'VinFast Minio Green', segment: 'Mini City Car', price: 269000000, range: '170 km', power: '20 kW', engine: 'dien' },
  { keys: ['herio green', 'herio'], name: 'VinFast Herio Green', segment: 'SUV Dịch vụ Hạng A', price: 499000000, range: '326 km', power: '100 kW', engine: 'dien' },
  { keys: ['nerio green', 'nerio'], name: 'VinFast Nerio Green', segment: 'SUV Dịch vụ Hạng C', price: 668000000, range: '318 km', power: '110 kW', engine: 'dien' },
  { keys: ['e34', 'vf e34'], name: 'VinFast VF e34', segment: 'SUV Hạng C', price: 710000000, range: '318 km', power: '110 kW', engine: 'dien' }
];

async function analyzeBotMessage(text) {
  const lower = String(text || '').toLowerCase();
  const cars = await db.all('SELECT * FROM cars');
  const matchedCar = cars.find(c => {
    const short = c.name.toLowerCase().replace('vinfast ', '');
    return lower.includes(short) || lower.includes(short.replace(/\s+/g, ''));
  });
  const phoneMatch = String(text || '').match(/(0\d{8,10})/);

  if (matchedCar) {
    return {
      intent: 'CAR_INFO',
      car: matchedCar.name,
      phone: phoneMatch ? phoneMatch[1] : null,
      handover: false,
      reply: `🚗 <strong>${matchedCar.name}</strong> (${matchedCar.segment}):<br>• Giá niêm yết: <strong>${formatMoney(matchedCar.price)}</strong><br>• Tầm hoạt động / Công suất: ${matchedCar.range_km} · ${matchedCar.power}<br>• ${matchedCar.engine === 'dien' ? 'Miễn 100% lệ phí trước bạ!' : 'Hỗ trợ trả góp lãi suất ưu đãi.'}`
    };
  }
  const matchedExtra = EXTRA_CAR_ALIASES.find(e => e.keys.some(k => lower.includes(k)));
  if (matchedExtra) {
    return {
      intent: 'CAR_INFO',
      car: matchedExtra.name,
      phone: phoneMatch ? phoneMatch[1] : null,
      handover: false,
      reply: `🚗 <strong>${matchedExtra.name}</strong> (${matchedExtra.segment}):<br>• Giá tham khảo: <strong>${formatMoney(matchedExtra.price)}</strong><br>• Tầm hoạt động / Công suất: ${matchedExtra.range} · ${matchedExtra.power}<br>• Tư vấn viên sẽ gửi báo giá lăn bánh &amp; ưu đãi mới nhất cho anh/chị ngay ạ!`
    };
  }
  for (const item of KNOWLEDGE_BASE) {
    if (item.keys.some(k => lower.includes(k))) {
      return { intent: item.keys[0], car: null, phone: phoneMatch ? phoneMatch[1] : null, handover: false, reply: item.reply };
    }
  }
  if (phoneMatch) {
    return {
      intent: 'PHONE_LEAD',
      car: null,
      phone: phoneMatch[1],
      handover: true,
      reply: `✅ Em đã lưu SĐT <strong>${phoneMatch[1]}</strong> và chuyển hồ sơ sang Chuyên viên tư vấn. Anh/chị đợi trong giây lát nhé!`
    };
  }
  return {
    intent: 'HANDOVER',
    car: null,
    phone: null,
    handover: true,
    reply: `🔄 Em đã chuyển câu hỏi này tới <strong>Nhân viên tư vấn trực tuyến</strong> trong Hộp thư hợp nhất để hỗ trợ chi tiết cho anh/chị ạ!`
  };
}

async function upsertConversationAndStitch({ name, phone, channel = 'web', channelLabel = 'Web Chat', car = '', last = '', scoreBoost = 5, tag = '', externalSenderId = '' }) {
  const clean = normalizePhone(phone);
  const allConvs = await db.all('SELECT * FROM conversations');
  let conv = null;

  if (clean) {
    conv = allConvs.find(c => normalizePhone(c.phone) === clean);
  }
  if (!conv && externalSenderId) {
    conv = allConvs.find(c => c.external_sender_id === externalSenderId);
  }

  const time = nowTime();
  if (conv) {
    let label = conv.channel_label || channelLabel;
    if (!label.includes(channelLabel)) label += ' + ' + channelLabel;
    const tags = JSON.parse(conv.tags || '[]');
    if (tag && !tags.includes(tag)) tags.unshift(tag);
    if (conv.channel !== channel && !tags.includes('Đã gộp kênh')) {
      tags.push('Đã gộp kênh');
      await db.run('INSERT INTO messages (conversation_id, sender_type, content, msg_time) VALUES (?,?,?,?)', [
        conv.id, 'system', `🔗 Identity Stitching: Tự động gộp tin nhắn từ ${channelLabel} qua SĐT ${phone}`, time
      ]);
    }

    const newScore = Math.min(100, (conv.score || 15) + scoreBoost);
    const nextCar = car || conv.car || '';
    await db.run(
      "UPDATE conversations SET channel_label=?, last_msg=?, last_time=?, unread=unread+1, score=?, car=?, tags=?, external_sender_id=COALESCE(NULLIF(?,''), external_sender_id) WHERE id=?",
      [label, last || conv.last_msg, time, newScore, nextCar, JSON.stringify(tags), externalSenderId, conv.id]
    );
    return await db.get('SELECT * FROM conversations WHERE id=?', [conv.id]);
  }

  const tags = [tag || 'Khách mới'];
  const res = await db.run(
    'INSERT INTO conversations (name, phone, channel, channel_label, last_msg, last_time, unread, tags, score, bot_active, note, car, assignee_email, assignee_name, external_sender_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    [
      name || 'Khách hàng',
      phone || 'Chưa có SĐT',
      channel,
      channelLabel,
      last || 'Bắt đầu cuộc trò chuyện',
      time,
      1,
      JSON.stringify(tags),
      Math.min(100, 10 + scoreBoost),
      1,
      '',
      car || '',
      'sale@vinfast.vn',
      'Trần Thị Bích',
      externalSenderId
    ]
  );
  return await db.get('SELECT * FROM conversations WHERE id=?', [res.lastInsertRowid]);
}

function stripHtmlForMessenger(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

async function fetchFacebookProfileName(psid) {
  const token = process.env.FB_PAGE_ACCESS_TOKEN;
  if (!token || !psid) return psid ? `Khách FB (${String(psid).slice(-4)})` : 'Khách Facebook';
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(psid)}?fields=first_name,last_name,name&access_token=${encodeURIComponent(token)}`);
    if (!res.ok) return `Khách FB (${String(psid).slice(-4)})`;
    const data = await res.json();
    const full = data.name || [data.last_name, data.first_name].filter(Boolean).join(' ');
    return full || `Khách FB (${String(psid).slice(-4)})`;
  } catch (err) {
    return `Khách FB (${String(psid).slice(-4)})`;
  }
}

async function sendFacebookMessage(recipientId, text) {
  const token = process.env.FB_PAGE_ACCESS_TOKEN;
  if (!token || !recipientId || !text) return { sent: false, skipped: true };
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/me/messages?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: { id: String(recipientId) },
        messaging_type: 'RESPONSE',
        message: { text: stripHtmlForMessenger(text) }
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('Facebook Send API error:', res.status, errText);
      return { sent: false, status: res.status, error: errText };
    }
    return { sent: true };
  } catch (err) {
    console.error('Facebook Send API exception:', err.message);
    return { sent: false, error: err.message };
  }
}

async function handleIncomingChannelMessage(io, { name, phone, channel, channelLabel, text, car = '', externalSenderId = '', useBot = true }) {
  const analysis = await analyzeBotMessage(text);
  const effectivePhone = analysis.phone || phone || '';
  const detectedCar = analysis.car || car || '';
  const boost = detectedCar ? 15 : (analysis.intent !== 'HANDOVER' ? 10 : 5);
  const autoTag = detectedCar ? `Quan tâm ${detectedCar.replace('VinFast ', '')}` : '';
  const conv = await upsertConversationAndStitch({
    name,
    phone: effectivePhone,
    channel,
    channelLabel,
    car: detectedCar,
    last: text,
    scoreBoost: boost,
    tag: autoTag,
    externalSenderId
  });

  const t = nowTime();
  await db.run('INSERT INTO messages (conversation_id, sender_type, content, msg_time) VALUES (?,?,?,?)', [conv.id, 'in', text, t]);

  let botReply = null;
  if (useBot && conv.bot_active) {
    botReply = analysis.reply;
    await db.run('INSERT INTO messages (conversation_id, sender_type, content, msg_time) VALUES (?,?,?,?)', [conv.id, 'bot', botReply, t]);
    const cleanLast = stripHtmlForMessenger(botReply).slice(0, 60) + '...';
    const nextBot = analysis.handover ? 0 : 1;
    await db.run('UPDATE conversations SET last_msg=?, bot_active=? WHERE id=?', [cleanLast, nextBot, conv.id]);
    if (analysis.handover) {
      await db.run('INSERT INTO messages (conversation_id, sender_type, content, msg_time) VALUES (?,?,?,?)', [conv.id, 'system', '🔄 Đã chuyển tiếp sang Hộp thư hợp nhất (CRM)', t]);
    }
    if (conv.external_sender_id && (channel === 'fb' || conv.channel === 'fb' || (conv.channel_label || '').includes('Fanpage'))) {
      await sendFacebookMessage(conv.external_sender_id, botReply);
    }
  }

  if (io) {
    io.emit('state:updated', { type: 'NEW_INCOMING_MSG', convId: conv.id, phone: conv.phone });
  }
  return { conv, botReply };
}

module.exports = {
  normalizePhone,
  nowTime,
  nowFullDate,
  formatMoney,
  analyzeBotMessage,
  upsertConversationAndStitch,
  handleIncomingChannelMessage,
  fetchFacebookProfileName,
  sendFacebookMessage
};
