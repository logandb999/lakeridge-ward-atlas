import { randomUUID } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import type { Property } from '../src/types/index';
import { stripCachedLocations } from '../src/lib/propertyLocations';
import { isPropertyRecord } from '../src/lib/propertyImport';

async function main() {
  if (!['https://lakeridge-ward-atlas.vercel.app', 'https://lakeridge-ward-atlas-bullock-os.vercel.app'].includes(process.env.ATLAS_APP_URL?.trim() ?? '')) throw new Error('Unexpected atlas target.');
  const apply = process.argv.includes('--apply');
  const sql = neon(process.env.DATABASE_URL!);
  const [state] = await sql`SELECT revision, data FROM atlas_state WHERE id = 1`;
  if (!state) throw new Error('Atlas state is unavailable.');
  let initialized = 0;
  const properties = (state.data as Property[]).map(property => {
    if (!property.unknownMembers?.some(member => member.residencyStatus === undefined)) return property;
    return { ...property, unknownMembers: property.unknownMembers.map(member => {
      if (member.residencyStatus !== undefined) return member;
      initialized++;
      return { ...member, residencyStatus: 'needs_verification' as const };
    }) };
  });
  if (!properties.every(isPropertyRecord)) throw new Error('Record validation failed.');
  if (apply && initialized) {
    const backupId = randomUUID();
    const saved = await sql`WITH backup AS (
      INSERT INTO atlas_import_backups (id, revision, data)
      SELECT ${backupId}, revision, ${JSON.stringify(stripCachedLocations(state.data, true))}::jsonb
      FROM atlas_state WHERE id = 1 AND revision = ${state.revision} RETURNING id
    ) UPDATE atlas_state SET data = ${JSON.stringify(stripCachedLocations(properties))}::jsonb, revision = revision + 1
      WHERE id = 1 AND revision = ${state.revision} AND EXISTS (SELECT 1 FROM backup) RETURNING revision`;
    if (!saved.length) throw new Error('The atlas changed; rerun to initialize only missing statuses.');
    const [verified] = await sql`SELECT data FROM atlas_state WHERE id = 1`;
    if (verified.data.some(p => p.unknownMembers?.some(member => member.residencyStatus === undefined))) throw new Error('Status initialization could not be verified.');
  }
  console.log(JSON.stringify({ initializedMembers: initialized, applied: apply, existingOutcomesPreserved: true }));
}
main().catch(() => { console.error('Member status initialization failed; check connectivity and the current atlas revision before retrying.'); process.exitCode = 1; });
