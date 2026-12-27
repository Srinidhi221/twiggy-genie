import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildProfilePatch } from '../lib/profile';

test('profile patch excludes id/email and uses coordinates for the selected city', () => {
  const payload = buildProfilePatch({ id: 'user-1', email: 'user@example.com', address: 'MG Road', city: 'Hyderabad', lat: 0, lng: 0, diet: 'veg', allergens: 'peanuts, soy', budget: 900 });
  assert.deepEqual(payload, { address: 'MG Road', city: 'Hyderabad', lat: 17.385, lng: 78.4867, diet: 'veg', allergens: ['peanuts', 'soy'], budget: 900 });
  assert.equal('id' in payload, false);
  assert.equal('email' in payload, false);
});
