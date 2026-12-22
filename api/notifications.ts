import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireSession } from '../src/server/auth.js';
import { directoryRecipient, claimTest, deliver, ownSubscription, parseSubscription, pushConfig, removeSubscription, runDirectoryReminder, saveSubscription, validEndpoint } from '../src/server/pushNotifications.js';
import { isReviewCleanupAuthorized } from '../src/server/reviewCleanup.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.query?.cron === '1') {
    if (req.method !== 'GET' || !isReviewCleanupAuthorized(req.headers.authorization)) return res.status(401).json({ error: 'Unauthorized' });
    try { return res.status(200).json(await runDirectoryReminder()); }
    catch { return res.status(503).json({ error: 'Reminder service unavailable' }); }
  }
  if (!['GET','POST','DELETE'].includes(req.method ?? '')) return res.status(405).json({ error: 'Method not allowed' });
  const user = await requireSession(req,res);
  if (!user) return;
  try {
    if (req.method === 'GET') return res.status(200).json({
      publicKey: pushConfig()?.publicKey ?? null,
      directoryReminder: user.role === 'admin' && user.email.toLowerCase() === directoryRecipient(),
    });
    if (!pushConfig()) return res.status(503).json({ error: 'Notifications are not configured.' });
    if (req.method === 'DELETE' || ['test','status'].includes(req.body?.action)) {
      if (!validEndpoint(req.body?.endpoint)) return res.status(400).json({ error: 'Invalid subscription' });
      if (req.method === 'DELETE') { await removeSubscription(user,req.body.endpoint); return res.status(204).end(); }
      const sub = await ownSubscription(user,req.body.endpoint);
      if (req.body?.action === 'status') return res.status(200).json({ enabled: !!sub && (user.accessVersion ?? null) === sub.accessVersion });
      if (!sub) return res.status(404).json({ error: 'Enable notifications on this device first.' });
      if (!await claimTest(sub)) return res.status(429).json({ error: 'Wait a minute before sending another test.' });
      // No arbitrary destination or payload; only a test to this user's own subscription.
      return await deliver(sub,'test') ? res.status(200).json({ ok: true }) : res.status(503).json({ error: 'Test notification could not be sent. Try enabling notifications again.' });
    }
    const subscription = parseSubscription(req.body);
    if (!subscription) return res.status(400).json({ error: 'Invalid subscription' });
    if (!await saveSubscription(user,subscription)) return res.status(409).json({ error: 'This device is registered to another Atlas account. Remove and re-add the app before enabling notifications for this account.' });
    return res.status(204).end();
  } catch { return res.status(503).json({ error: 'Notification settings are unavailable.' }); }
}
