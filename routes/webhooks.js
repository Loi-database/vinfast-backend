const express = require('express');
const omni = require('../services/omnichannel');

module.exports = function createWebhookRouter(io) {
  const router = express.Router();

  // 1. WEB CHAT (Từ Widget trên Website Khách hàng)
  router.post('/web', (req, res) => {
    const { name, phone, text, car = '', useBot = true } = req.body;
    if (!text) return res.status(400).json({ error: 'Missing text' });
    const result = omni.handleIncomingChannelMessage(io, {
      name: name || 'Khách Web',
      phone: phone || '0901234567',
      channel: 'web',
      channelLabel: 'Web Chat',
      text,
      car,
      useBot
    });
    res.json({ ok: true, convId: result.conv.id, botReply: result.botReply });
  });

  // 2. FACEBOOK MESSENGER WEBHOOK (Chuẩn Meta Developers)
  router.get('/facebook', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expected = process.env.FB_VERIFY_TOKEN || 'vinfast_omnichannel_2026';
    if (mode === 'subscribe' && token === expected) {
      return res.status(200).send(challenge);
    }
    return res.sendStatus(403);
  });

  router.post('/facebook', (req, res) => {
    const body = req.body;
    if (body.object === 'page' && Array.isArray(body.entry)) {
      for (const entry of body.entry) {
        for (const event of (entry.messaging || [])) {
          if (event.message && event.message.text) {
            omni.handleIncomingChannelMessage(io, {
              name: event.sender?.name || 'Khách Facebook',
              phone: event.sender?.phone || '',
              channel: 'fb',
              channelLabel: 'Fanpage',
              text: event.message.text,
              externalSenderId: event.sender?.id || ''
            });
          }
        }
      }
      return res.status(200).send('EVENT_RECEIVED');
    }
    // Hỗ trợ payload test đơn giản
    if (body.text) {
      const r = omni.handleIncomingChannelMessage(io, {
        name: body.name || 'Khách Facebook',
        phone: body.phone || '',
        channel: 'fb',
        channelLabel: 'Fanpage',
        text: body.text
      });
      return res.json({ ok: true, convId: r.conv.id });
    }
    res.sendStatus(400);
  });

  // 3. ZALO OA WEBHOOK
  router.post('/zalo', (req, res) => {
    const body = req.body;
    const text = body?.message?.text || body?.text;
    if (!text) return res.status(400).json({ error: 'Missing text' });
    const r = omni.handleIncomingChannelMessage(io, {
      name: body?.sender?.name || body?.name || 'Khách Zalo OA',
      phone: body?.phone || '',
      channel: 'zalo',
      channelLabel: 'Zalo OA',
      text,
      externalSenderId: body?.sender?.id || ''
    });
    res.json({ ok: true, convId: r.conv.id, botReply: r.botReply });
  });

  // 4. SÀN TMĐT (SHOPEE / LAZADA / TIKTOK SHOP)
  router.post('/shopee', (req, res) => {
    const { buyerName, phone, text, shopOrderSn } = req.body;
    if (!text) return res.status(400).json({ error: 'Missing text' });
    const content = shopOrderSn ? `[Đơn sàn ${shopOrderSn}] ${text}` : text;
    const r = omni.handleIncomingChannelMessage(io, {
      name: buyerName || 'Khách Sàn TMĐT',
      phone: phone || '',
      channel: 'shop',
      channelLabel: 'Sàn TMĐT',
      text: content
    });
    res.json({ ok: true, convId: r.conv.id, botReply: r.botReply });
  });

  // 5. TELEGRAM BOT WEBHOOK (Test tin nhắn thật từ điện thoại)
  router.post('/telegram', (req, res) => {
    const msg = req.body?.message;
    if (!msg || !msg.text) return res.sendStatus(200);
    const fullName = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ') || 'Khách Telegram';
    omni.handleIncomingChannelMessage(io, {
      name: fullName,
      phone: '',
      channel: 'zalo',
      channelLabel: 'Telegram',
      text: msg.text,
      externalSenderId: String(msg.chat?.id || '')
    });
    res.sendStatus(200);
  });

  return router;
};
