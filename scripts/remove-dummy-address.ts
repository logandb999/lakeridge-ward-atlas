import { randomUUID } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { stripCachedLocations } from '../src/lib/propertyLocations';

async function main() {
  if (!process.env.DATABASE_URL || process.env.ATLAS_APP_URL?.trim() !== 'https://lakeridge-ward-atlas.vercel.app' ||
    process.env.ATLAS_ALLOWED_EMAIL?.trim().toLowerCase() !== 'loganb999@gmail.com') throw new Error('Production settings do not match the atlas owner.');
  const sql = neon(process.env.DATABASE_URL);
  const rows = await sql`SELECT revision, data FROM atlas_state WHERE id = 1`;
  const current = rows[0];
  if (!Array.isArray(current?.data)) throw new Error('Atlas records could not be loaded.');
  const real = current.data.filter(p => p.importIdentity?.source === 'lcr-lakeridge-3rd-ward-2026-11-08');
  if (real.length !== 156) throw new Error('Expected 156 imported ward households; no changes made.');
  const dummyAddresses = new Set(['12345 asdf pdf', '12345 asdf asdf']);
  const dummy = current.data.filter(p => dummyAddresses.has(p.address.trim().toLowerCase().replace(/\s+/g, ' ')) && !p.importIdentity);
  if (dummy.length > 1) throw new Error('Multiple dummy matches; no changes made.');
  if (!dummy.length) {
    if (current.data.length !== real.length) throw new Error('The dummy address did not match. Other non-imported records remain; no changes made.');
    console.log(JSON.stringify({ dummyRemoved: 0, alreadyAbsent: true, wardHouseholdsPreserved: real.length }));
    return;
  }
  const kept = current.data.filter(p => p.id !== dummy[0].id);
  const backupId = randomUUID();
  const saved = await sql`WITH backup AS (
    INSERT INTO atlas_import_backups (id, revision, data)
    SELECT ${backupId}, revision, ${JSON.stringify(stripCachedLocations(current.data, true))}::jsonb
    FROM atlas_state WHERE id = 1 AND revision = ${current.revision} RETURNING id
  ) UPDATE atlas_state SET data = ${JSON.stringify(stripCachedLocations(kept))}::jsonb, revision = revision + 1
    WHERE id = 1 AND revision = ${current.revision} AND EXISTS (SELECT 1 FROM backup) RETURNING revision`;
  if (!saved.length) throw new Error('Records changed during cleanup; reload and rerun.');
  const verified = await sql`SELECT data FROM atlas_state WHERE id = 1`;
  if (verified[0].data.some(p => p.id === dummy[0].id) || real.some(p => !verified[0].data.some(v => v.id === p.id))) throw new Error('Cleanup verification failed; inspect the saved backup.');
  console.log(JSON.stringify({ dummyRemoved: 1, wardHouseholdsPreserved: real.length, totalRecords: verified[0].data.length, backupCreated: true }));
}
main().catch(error => {
  console.error(JSON.stringify({ cleanupComplete: false, errorType: error.name,
    guidance: error.name === 'Error' ? error.message : 'Production database connection failed. Run this command from your Mac Terminal.' }));
  process.exitCode = 1;
});
