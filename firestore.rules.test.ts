import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));
const rules = fs.readFileSync('firestore.rules', 'utf8');

function validateAgainstBlueprint(entityName: string, payload: Record<string, unknown>): boolean {
  const def = blueprint.entities[entityName];
  if (!def) return false;
  const props = def.properties as Record<string, { type: string; enum?: unknown[]; maxLength?: number; pattern?: string }>;
  const req = (def.required || []) as string[];
  for (const key of req) {
    if (!(key in payload) || payload[key] === undefined || payload[key] === null) return false;
  }
  for (const key of Object.keys(payload)) {
    if (!props[key]) return false;
    const spec = props[key];
    const val = payload[key];
    if (spec.type === 'string') {
      if (typeof val !== 'string') return false;
      if (spec.maxLength && val.length > spec.maxLength) return false;
      if (spec.pattern && !new RegExp(spec.pattern).test(val)) return false;
    } else if (spec.type === 'number') {
      if (typeof val !== 'number' || Number.isNaN(val)) return false;
    } else if (spec.type === 'boolean') {
      if (typeof val !== 'boolean') return false;
    }
    if (spec.enum && !spec.enum.includes(val)) return false;
  }
  return true;
}

test('firestore.rules includes default deny safety net and verified admin check', () => {
  assert.match(rules, /rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /isValidId\(id\)/);
});

test('every collection in firebase-blueprint.json has a matching rules block', () => {
  const collections = Object.keys(blueprint.firestore).map((p) => p.split('/')[1]);
  for (const col of collections) {
    assert.ok(rules.includes(`match /${col}/`), `Missing rules match block for /${col}`);
  }
});

test('Dirty Dozen payload guards reject shadow fields, invalid IDs, and oversized strings', () => {
  const validReq = {
    id: 'req-seed-1',
    requestCode: 'MR-2026-0001',
    ownerUid: 'uid-admin-1',
    caseType: 'self',
    applicantName: 'สมชาย วัฒนากูล',
    maskedNationalId: '1-1017-XXXXX-01-3',
    reasonId: 'treatment',
    feeBaht: 50,
    deliveryMethod: 'self',
    status: 'ready',
    createdAt: '2026-12-13T00:00:00Z',
    updatedAt: '2026-12-13T00:00:00Z',
  };
  assert.equal(validateAgainstBlueprint('MedicalRequestRecord', validReq), true);
  // Shadow Ghost Field Injection
  assert.equal(
    validateAgainstBlueprint('MedicalRequestRecord', { ...validReq, isVerifiedByAdmin: true }),
    false
  );
  // Resource Poisoning (oversized applicantName)
  assert.equal(
    validateAgainstBlueprint('MedicalRequestRecord', { ...validReq, applicantName: 'A'.repeat(201) }),
    false
  );
  // Path ID poisoning
  assert.equal(
    validateAgainstBlueprint('MedicalRequestRecord', { ...validReq, id: '../evil' }),
    false
  );
});
