import { randomBytes, createHash } from 'node:crypto';

const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_KEY;
const APP_URL = process.env.APP_URL || 'https://orbitum.trade';
const LINK_TTL_MS = 10 * 60 * 1000;

function headers(extra = {}) {
  return {
    apikey: SB_KEY,
    Authorization: `Bearer ${SB_KEY}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...extra,
  };
}

async function verifyUser(token) {
  if (!token || !SB_URL || !SB_KEY) return null;
  const response = await fetch(`${SB_URL}/auth/v1/user`, {
    headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` },
  });
  if (!response.ok) return null;
  const user = await response.json().catch(() => null);
  return user?.id ? user : null;
}

async function db(path, options = {}) {
  const response = await fetch(`${SB_URL}/rest/v1/${path}`, {
    ...options,
    headers: headers(options.headers || {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || data?.hint || `Database error ${response.status}`);
  return data;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', APP_URL);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  if (!SB_URL || !SB_KEY || !process.env.TELEGRAM_BOT_TOKEN)
    return res.status(503).json({ ok: false, error: 'Telegram integration is not configured' });

  const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const user = await verifyUser(bearer).catch(() => null);
  if (!user) return res.status(401).json({ ok: false, error: 'Please sign in again' });

  const action = String(req.body?.action || '');
  try {
    if (action === 'status') {
      const rows = await db(`profiles?id=eq.${user.id}&select=tg_linked,tg_username`);
      const profile = rows?.[0] || {};
      return res.status(200).json({ ok: true, linked: !!profile.tg_linked, username: profile.tg_username || null });
    }

    if (action === 'unlink') {
      await db(`profiles?id=eq.${user.id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          tg_linked: false,
          tg_chat_id: null,
          tg_username: null,
          tg_link_token_hash: null,
          tg_link_expires_at: null,
        }),
      });
      return res.status(200).json({ ok: true, linked: false });
    }

    if (action === 'begin') {
      const token = randomBytes(24).toString('base64url');
      const tokenHash = createHash('sha256').update(token).digest('hex');
      const expiresAt = new Date(Date.now() + LINK_TTL_MS).toISOString();

      await db(`profiles?id=eq.${user.id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ tg_link_token_hash: tokenHash, tg_link_expires_at: expiresAt }),
      });

      const botResponse = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/getMe`);
      const botData = await botResponse.json().catch(() => ({}));
      if (!botResponse.ok || !botData.ok || !botData.result?.username)
        return res.status(502).json({ ok: false, error: 'Could not resolve Telegram bot username' });

      return res.status(200).json({
        ok: true,
        deepLink: `https://t.me/${botData.result.username}?start=link_${token}`,
        expiresAt,
      });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action' });
  } catch (error) {
    console.error('[telegram-link]', error);
    return res.status(500).json({ ok: false, error: 'Could not update Telegram connection' });
  }
}
