import { neon } from '@neondatabase/serverless';
import { sendNotification } from 'web-push';
import { resolveAccess, type SessionUser } from './auth.js';
import { normalizeEmail } from './users.js';
import { directoryReminderPeriod } from '../lib/pushSchedule.js';

export type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };
export type Saved = Subscription & { email: string; accessVersion: string | null };
function sql() {
  if (!process.env.DATABASE_URL) throw new Error('Database unavailable');
  return neon(process.env.DATABASE_URL);
}
export function pushConfig() {
  const publicKey = process.env.ATLAS_PUSH_PUBLIC_KEY?.trim();
  const privateKey = process.env.ATLAS_PUSH_PRIVATE_KEY?.trim();
  const subject = process.env.ATLAS_PUSH_SUBJECT?.trim();
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}
export function directoryRecipient() {
  return normalizeEmail(process.env.ATLAS_DIRECTORY_REMINDER_EMAIL);
}
/** Restrict server-side requests to known browser push services, never arbitrary URLs. */
export function validEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && !u.hash &&
      (['web.push.apple.com', 'fcm.googleapis.com', 'updates.push.services.mozilla.com'].includes(u.hostname) ||
        u.hostname.endsWith('.push.apple.com') || u.hostname.endsWith('.notify.windows.com'));
  } catch { return false; }
}
function validKey(value: unknown, bytes: number, prefix?: number): value is string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) return false;
  const decoded = Buffer.from(value, 'base64url');
  return decoded.length === bytes && decoded.toString('base64url') === value &&
    (prefix === undefined || decoded[0] === prefix);
}
export function parseSubscription(input: unknown): Subscription | null {
  if (!input || typeof input !== 'object') return null;
  const value = input as Partial<Subscription>;
  if (!validEndpoint(value.endpoint) || !validKey(value.keys?.p256dh, 65, 4) || !validKey(value.keys?.auth, 16)) return null;
  return { endpoint: value.endpoint, keys: { p256dh: value.keys.p256dh, auth: value.keys.auth } };
}
export async function saveSubscription(user: SessionUser, sub: Subscription) {
  const db = sql();
  const email = normalizeEmail(user.email);
  if (!email) return false;
  const rows = await db`INSERT INTO atlas_push_subscriptions(endpoint,email,access_version,p256dh,auth)
    VALUES (${sub.endpoint},${email},${user.accessVersion ?? null},${sub.keys.p256dh},${sub.keys.auth})
    ON CONFLICT(endpoint) DO UPDATE SET access_version=EXCLUDED.access_version,p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth
    WHERE atlas_push_subscriptions.email=EXCLUDED.email RETURNING endpoint`;
  return rows.length === 1;
}
export async function ownSubscription(user: SessionUser, endpoint: string): Promise<Saved | null> {
  const rows = await sql()`SELECT endpoint,email,access_version,p256dh,auth FROM atlas_push_subscriptions WHERE endpoint=${endpoint} AND email=${normalizeEmail(user.email)}`;
  return rows[0] ? toSaved(rows[0]) : null;
}
function toSaved(row: Record<string, any>): Saved {
  return { endpoint: row.endpoint, email: row.email, accessVersion: row.access_version, keys: { p256dh: row.p256dh, auth: row.auth } };
}
export async function removeSubscription(user: SessionUser, endpoint: string) {
  await sql()`DELETE FROM atlas_push_subscriptions WHERE endpoint=${endpoint} AND email=${normalizeEmail(user.email)}`;
}
async function deleteExpired(sub: Saved) {
  await sql()`DELETE FROM atlas_push_subscriptions WHERE endpoint=${sub.endpoint} AND email=${sub.email}`;
}
async function authorized(sub: Saved, adminOnly = false) {
  const access = await resolveAccess(sub.email);
  return !!access && (!adminOnly || access.role === 'admin') && (access.accessVersion ?? null) === sub.accessVersion && validEndpoint(sub.endpoint);
}
export async function deliver(sub: Saved, kind: 'directory' | 'test') {
  if (!await authorized(sub, kind === 'directory')) return false;
  const config = pushConfig();
  if (!config) throw new Error('Push unavailable');
  const payload = kind === 'directory'
    ? { title: 'Update the ward directory', body: 'Upload or reconcile the current directory in Ward Atlas.', path: '/?setup=directory' }
    : { title: 'Ward Atlas notifications', body: 'Your device is ready to receive Atlas reminders.', path: '/' };
  try {
    await sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(payload),
      { vapidDetails: config, TTL: 3600, urgency: 'normal', timeout: 5000 });
    return true;
  } catch (error) {
    const status = (error as {statusCode?: number}).statusCode;
    if (status === 404 || status === 410) await deleteExpired(sub);
    // Never log push endpoints, keys, addresses or user information.
    return false;
  }
}
export async function deliverMonthly(
  email: string, period: string, subscriptions: Saved[],
  eligible: (sub: Saved) => Promise<boolean>,
  claim: (sub: Saved, period: string) => Promise<boolean>,
  send: (sub: Saved) => Promise<boolean>,
) {
  let sent = 0, failed = 0;
  for(const sub of subscriptions) {
    // The recipient filter is checked in addition to the SQL constraint.
    if(sub.email !== email || !await eligible(sub)) continue;
    if(!await claim(sub,period)) continue;
    if(await send(sub)) sent++; else failed++;
  }
  return {sent,failed,skipped:false};
}
export async function runDirectoryReminder(now = new Date()) {
  const period = directoryReminderPeriod(now);
  const email = directoryRecipient();
  if (!period || !email) return { sent: 0, skipped: true };
  if (!pushConfig()) throw new Error('Push unavailable');
  const db = sql();
  const subscriptions = await db`SELECT endpoint,email,access_version,p256dh,auth FROM atlas_push_subscriptions WHERE email=${email}`;
  return deliverMonthly(email,period,subscriptions.map(toSaved),
    sub=>authorized(sub,true),
    async (sub,month)=>{
      const claimed = await db`INSERT INTO atlas_push_deliveries(endpoint,kind,period)
        VALUES(${sub.endpoint},'directory',${month}) ON CONFLICT DO NOTHING RETURNING endpoint`;
      return claimed.length===1;
    },sub=>deliver(sub,'directory'));
}
export async function claimTest(sub: Saved) {
  const minute = new Date().toISOString().slice(0,16);
  const db=sql();
  const rows=await db`INSERT INTO atlas_push_deliveries(endpoint,kind,period)
    VALUES(${sub.endpoint},'test',${minute}) ON CONFLICT DO NOTHING RETURNING endpoint`;
  // Limit storage of short-lived test claims. Monthly delivery claims remain intact.
  await db`DELETE FROM atlas_push_deliveries WHERE kind='test' AND created_at < now() - interval '1 day'`;
  return rows.length===1;
}
