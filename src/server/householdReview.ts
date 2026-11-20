import type { HouseholdReviewSource } from '../lib/householdReview.js';

export async function stageHouseholdReviews(sql: any, records: HouseholdReviewSource[]) {
  const data = records.map(row => ({ ...row, decision: 'pending', reviewNote: '' }));
  const rows = await sql`INSERT INTO atlas_household_review (id, data)
    SELECT item->>'id', item FROM jsonb_array_elements(${JSON.stringify(data)}::jsonb) AS item
    ON CONFLICT (id) DO NOTHING RETURNING id`;
  // Repeated captures preserve source fields and saved decisions. Only fresh pins for the same source address can be filled in.
  await sql`UPDATE atlas_household_review r SET data = r.data || jsonb_build_object('geocode', item->'geocode'), revision = r.revision + 1
    FROM jsonb_array_elements(${JSON.stringify(data)}::jsonb) AS item
    WHERE r.id = item->>'id' AND item ? 'geocode'
      AND r.data->>'address' = item->>'address' AND r.data->>'unit' = item->>'unit'
      AND r.data->>'city' = item->>'city' AND r.data->>'state' = item->>'state'
      AND (item->'geocode'->>'expiresAt')::timestamptz > now()
      AND (NOT COALESCE(r.data->'geocode' ? 'expiresAt', false) OR (r.data->'geocode'->>'expiresAt')::timestamptz < (item->'geocode'->>'expiresAt')::timestamptz)`;
  return { added: rows.length, preserved: records.length - rows.length };
}

// Keep Google-derived response fields within the same 29-day cache window as other atlas locations.
export async function cleanupHouseholdReviewGeocodes(sql: any) {
  const rows = await sql`UPDATE atlas_household_review SET data = jsonb_set(data, '{geocode}',
    jsonb_build_object('provider', 'google_geocoding', 'status', 'expired', 'reason', 'A fresh address lookup is needed.',
      'placeIds', COALESCE(data->'geocode'->'placeIds', '[]'::jsonb))), revision = revision + 1
    WHERE data->'geocode' ? 'expiresAt' AND (data->'geocode'->>'expiresAt')::timestamptz <= now() RETURNING id`;
  return rows.length;
}
