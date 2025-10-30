// server.js
import express from 'express';
import admin from 'firebase-admin';
import { cert } from 'firebase-admin/app';

const app = express();
app.use(express.json());

// Service account JSON contents from Firebase (use Railway VARS, not a file)
const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '{}');
if (!admin.apps.length) {
  admin.initializeApp({ credential: cert(serviceAccount) });
}
const db = admin.firestore();
const fcm = admin.messaging();

app.get('/health', (_, res) => res.json({ ok: true }));

app.post('/send', async (req, res) => {
  try {
    const { receiverId, title, message, data } = req.body || {};
    if (!receiverId) return res.status(400).json({ error: 'receiverId required' });

    // tokens under users/{uid}.fcmTokens (adjust if you store elsewhere)
    const doc = await db.collection('users').doc(receiverId).get();
    const m = doc.data() || {};
    const tokens = Array.isArray(m.fcmTokens) ? m.fcmTokens.filter(Boolean) : [];
    if (!tokens.length) return res.status(200).json({ sent: 0, reason: 'no_tokens' });

    const payload = {
      notification: { title: title || 'Notification', body: message || '' },
      data: Object.fromEntries(Object.entries(data || {}).map(([k, v]) => [k, String(v)])),
    };

    const resp = await fcm.sendEachForMulticast({ tokens, ...payload });
    return res.json({ sent: resp.successCount, failed: resp.failureCount });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'send_failed' });
  }
});

const port = process.env.PORT || 8080;
app.listen(port, () => console.log('FCM server on', port));