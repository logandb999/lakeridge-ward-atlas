import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missingResidentialHomes } from '../src/lib/residentialCoverage';
import { WARD_RESIDENTIAL_ADDRESSES } from '../src/data/wardResidentialAddresses';
import { isPropertyRecord } from '../src/lib/propertyImport';
import type { Property } from '../src/types';

Object.assign(globalThis, { window: new EventTarget(), localStorage: { removeItem() {} } });
const { storageService: store } = await import('../src/services/storageService');
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('first note, visit and follow-up persist a public home once, and reload preserves source identity', async () => {
  let records: Property[] = [];
  let revision = 1;
  let writes = 0;
  globalThis.fetch = (async (url, options) => {
    if (url === '/api/auth/session') return Response.json({ user: { id: 'example', name: 'Example' } });
    if (options?.method === 'PUT') {
      const body = JSON.parse(options.body as string);
      assert.equal(body.revision, revision);
      assert.ok(body.properties.every(isPropertyRecord));
      records = body.properties; writes++;
      return Response.json({ revision: ++revision });
    }
    return Response.json({ properties: structuredClone(records), revision });
  }) as typeof fetch;
  await store.loadPropertiesAsync();
  const candidate = missingResidentialHomes([], WARD_RESIDENTIAL_ADDRESSES, new Date().toISOString())[0];
  assert.equal(writes, 0);
  assert.equal(store.loadProperties().length, 0);
  const created = store.recordPublicHome(candidate, { generalNotes: 'Prefers a phone call', tags: ['Welcome visit'] });
  assert.equal(created.id, candidate.id);
  assert.equal(store.recordPublicHome(candidate).id, created.id);
  await tick();
  assert.equal(writes, 1);
  store.addVisitLog(created.id, { date: '2026-11-19', visitorName: 'Example', visitorRole: 'ward_missionaries', category: 'brief_doorstep', summary: 'Introduced ourselves' });
  store.addFollowUp(created.id, { title: 'Call before visiting', assignedRole: 'ward_missionaries', dueDate: '2026-11-25', status: 'pending', priority: 'normal' });
  await tick();
  await store.reload();
  assert.equal(store.loadProperties().length, 1);
  const saved = store.getPropertyById(candidate.id)!;
  assert.equal(saved.generalNotes, 'Prefers a phone call');
  assert.deepEqual(saved.tags, ['Welcome visit']);
  assert.equal(saved.visitLogs.length, 1);
  assert.equal(saved.followUps[0].propertyId, saved.id);
  assert.equal(missingResidentialHomes([saved], WARD_RESIDENTIAL_ADDRESSES, saved.updatedAt).some(p => p.id === saved.id), false);
});
