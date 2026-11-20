import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { neon } from '@neondatabase/serverless';
import { parseUnknownMembers, planUnknownMembers } from '../src/lib/unknownMembers';
import { parsePropertyImport } from '../src/lib/propertyImport';
import { stripCachedLocations } from '../src/lib/propertyLocations';

async function main() {
  const apply = process.argv.includes('--apply');
  const offline = process.argv.includes('--offline');
  if (apply && offline) throw new Error('Offline mode cannot update production.');
  const members = parseUnknownMembers(JSON.parse(await fs.readFile('.private/unknown-members-source.json', 'utf8')));
  if (members.length !== 48 || new Set(members.map(m => m.sourceRow)).size !== 48) throw new Error('Expected all 48 source members.');
  const sql = offline ? null : neon(process.env.DATABASE_URL!);
  const state = offline
    ? { revision: -1, data: JSON.parse(await fs.readFile('.private/ward-import-2026-11-08/households-ready-to-import.json', 'utf8')) }
    : (await sql!`SELECT revision, data FROM atlas_state WHERE id = 1`)[0];
  if (!state) throw new Error('The atlas is not initialized.');
  const plan = planUnknownMembers(state.data, members);
  parsePropertyImport(JSON.stringify(plan.properties));
  await fs.writeFile('.private/unknown-members-preview.json', JSON.stringify(plan, null, 2), { mode: 0o600 });
  if (apply) {
    const url = new URL(process.env.ATLAS_APP_URL!.trim());
    if (!['lakeridge-ward-atlas.vercel.app', 'lakeridge-ward-atlas-bullock-os.vercel.app'].includes(url.hostname)) throw new Error('Unexpected production atlas.');
    if (!isDeepStrictEqual(state.data, plan.properties)) {
      const backupId = randomUUID();
      const rows = await sql!`WITH backup AS (
        INSERT INTO atlas_import_backups (id, revision, data)
        SELECT ${backupId}, revision, ${JSON.stringify(stripCachedLocations(state.data, true))}::jsonb
        FROM atlas_state WHERE id = 1 AND revision = ${state.revision} RETURNING id
      ) UPDATE atlas_state SET data = ${JSON.stringify(stripCachedLocations(plan.properties))}::jsonb, revision = revision + 1
        WHERE id = 1 AND revision = ${state.revision} AND EXISTS (SELECT 1 FROM backup) RETURNING revision`;
      if (!rows.length) throw new Error('The atlas changed. Refresh the preview and retry.');
    }
    const saved = (await sql!`SELECT data FROM atlas_state WHERE id = 1`)[0].data;
    const actual = saved.flatMap(p => p.unknownMembers ?? []).sort((a, b) => a.sourceRow - b.sourceRow);
    if (!isDeepStrictEqual(actual, members)) throw new Error('Saved member verification failed. Inspect the atlas before retrying.');
  }
  console.log(JSON.stringify({ sourceMembers: members.length, linkedMembers: plan.linked, newHouseholds: plan.added,
    withoutMapLocation: plan.properties.filter(p => p.unknownMembers?.length && !p.coordinates).length,
    offlinePreview: offline, applied: apply }));
}

main().catch(() => { console.error('Unknown members import failed. Existing data is preserved on validation, backup, connection, or revision errors.'); process.exitCode = 1; });
