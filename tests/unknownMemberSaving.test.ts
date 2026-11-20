import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_FICTIONAL_PROPERTIES } from '../src/data/mockProperties';
import { isPropertyRecord } from '../src/lib/propertyImport';

Object.assign(globalThis, { window: new EventTarget(), localStorage: { removeItem() {} } });
const { storageService: store } = await import('../src/services/storageService');

test('individual updates save through the shared API, survive reload and preserve conflicts for recovery', async () => {
  let properties = [{ ...structuredClone(SAMPLE_FICTIONAL_PROPERTIES[0]), unknownMembers: [{ sourceRow: 2, name: 'Example Person', address: '', email: '', phone: '', confirmed: true, notes: '', assignedTo: '' }] }];
  let revision = 1;
  let conflict = false;
  globalThis.fetch = (async (url, options) => {
    if (url === '/api/auth/session') return Response.json({ user: { id: 'reviewer', name: 'Example Reviewer' } });
    if (options?.method === 'PUT') {
      assert.equal(options.credentials, 'same-origin');
      const body = JSON.parse(options.body as string);
      assert.equal(body.revision, revision);
      assert.ok(body.properties.every(isPropertyRecord));
      if (conflict) return Response.json({}, { status: 409 });
      properties = structuredClone(body.properties);
      return Response.json({ revision: ++revision });
    }
    return Response.json({ properties: structuredClone(properties), revision });
  }) as typeof fetch;
  const saved = () => new Promise<void>(resolve => {
    let started = false;
    const listener = () => {
      const status = store.getSyncState().status;
      if (status === 'saving') started = true;
      if (started && ['saved', 'conflict', 'error'].includes(status)) { window.removeEventListener('atlas-storage-update', listener); resolve(); }
    };
    window.addEventListener('atlas-storage-update', listener);
  });
  await store.loadPropertiesAsync();
  const done = saved();
  store.updateUnknownMember(properties[0].id, 2, { residencyStatus: 'confirmed_here', email: '', phone: '', notes: 'Verified today', assignedTo: 'Reviewer' });
  await done;
  await store.reload();
  const member = store.loadProperties()[0].unknownMembers![0];
  assert.equal(member.residencyStatus, 'confirmed_here');
  assert.equal(member.notes, 'Verified today');
  assert.equal(member.updatedBy, 'Example Reviewer');
  conflict = true;
  const rejected = saved();
  store.updateUnknownMember(properties[0].id, 2, { residencyStatus: 'moved', email: '', phone: '', notes: 'Unsaved draft', assignedTo: 'Reviewer' });
  await rejected;
  assert.equal(store.getSyncState().status, 'conflict');
  assert.equal(store.hasUnsavedChanges(), true);
  assert.equal(properties[0].unknownMembers[0]['residencyStatus'], 'confirmed_here');
  assert.match(store.exportData(), /Unsaved draft/);
});
