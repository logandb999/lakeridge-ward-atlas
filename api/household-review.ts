import type { VercelRequest, VercelResponse } from '@vercel/node';
import { neon } from '@neondatabase/serverless';
import { requireLocationReviewer } from '../src/server/locationReview.js';
import { buildHouseholdReviewUpdate, parseHouseholdReviewUpload } from '../src/lib/householdReview.js';
import { cleanupHouseholdReviewGeocodes, stageHouseholdReviews } from '../src/server/householdReview.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const user = await requireLocationReviewer(req, res);
  if (!user) return;
  if (!['GET', 'POST', 'PATCH'].includes(req.method ?? '')) {
    res.setHeader('Allow', 'GET, POST, PATCH');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  try {
    if (!process.env.DATABASE_URL) throw new Error('Database unavailable');
    const sql = neon(process.env.DATABASE_URL);
    if (req.method === 'GET') {
      await cleanupHouseholdReviewGeocodes(sql);
      const rows = await sql`SELECT id, revision, data FROM atlas_household_review ORDER BY data->>'batchId', data->>'address', id`;
      return res.status(200).json({ records: rows.map(row => ({ ...row.data, id: row.id, revision: row.revision })) });
    }
    if (req.method === 'POST') {
      let records;
      try { records = parseHouseholdReviewUpload(req.body); }
      catch (error) { return res.status(400).json({ error: (error as Error).message }); }
      return res.status(200).json(await stageHouseholdReviews(sql, records));
    }
    let update;
    try { update = buildHouseholdReviewUpdate(req.body, user.email); }
    catch (error) { return res.status(400).json({ error: (error as Error).message }); }
    const rows = await sql`UPDATE atlas_household_review SET data = data || ${JSON.stringify(update.changes)}::jsonb, revision = revision + 1
      WHERE id = ${update.id} AND revision = ${update.revision} RETURNING id, revision, data`;
    if (!rows.length) return res.status(409).json({ error: 'This record changed in another session. Reload the review before saving.' });
    const row = rows[0];
    return res.status(200).json({ record: { ...row.data, id: row.id, revision: row.revision } });
  } catch {
    console.error('Household review request failed');
    return res.status(503).json({ error: 'Household review is unavailable. Check the database migration and try again.' });
  }
}
