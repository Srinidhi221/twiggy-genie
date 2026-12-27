import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import type { Profile, ProfilePatch, UserRecord, UserRepository } from '../src/types.js';

function testRepository(): UserRepository {
  const users = new Map<string, UserRecord>();
  return {
    async createUser(input) {
      const user = { id: randomUUID(), email: input.email, passwordHash: input.passwordHash, profile: input.profile };
      users.set(user.id, user);
      return user;
    },
    async findByEmail(email) { return [...users.values()].find((user) => user.email === email) ?? null; },
    async findById(id) { return users.get(id) ?? null; },
    async updateProfile(id, patch: ProfilePatch) {
      const user = users.get(id);
      if (!user) return null;
      user.profile = { ...user.profile, ...patch } as Profile;
      return user;
    },
  };
}

const profile = {
  address: '12 MG Road', lat: 12.9716, lng: 77.5946, city: 'Bengaluru',
  diet: 'veg' as const, allergens: ['peanut'], budget: 500,
};

test('root and health endpoints confirm the API is running', async () => {
  const app = createApp({ repository: testRepository(), jwtSecret: 'test-secret-that-is-long-enough' });
  const root = await request(app).get('/');
  assert.equal(root.status, 200);
  assert.equal(root.body.status, 'ok');
  const health = await request(app).get('/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.status, 'ok');
});

test('health and public eval token support configured CORS while other origins are blocked', async () => {
  const app = createApp({ repository: testRepository(), jwtSecret: 'test-secret-that-is-long-enough', corsOrigins: 'https://genie.example,https://preview.example' });
  const preflight = await request(app).options('/api/eval/token').set('Origin', 'https://genie.example');
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers['access-control-allow-origin'], 'https://genie.example');
  const blocked = await request(app).get('/health').set('Origin', 'https://evil.example');
  assert.equal(blocked.status, 403);
  const evalToken = await request(app).post('/api/eval/token').set('Origin', 'https://genie.example').send({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 500 });
  assert.equal(evalToken.status, 201);
  assert.equal(evalToken.headers['access-control-allow-origin'], 'https://genie.example');
});

test('sign up, get profile, update profile, and log in', async () => {
  const app = createApp({ repository: testRepository(), jwtSecret: 'test-secret-that-is-long-enough' });
  const signup = await request(app).post('/api/auth/signup').send({ email: 'USER@EXAMPLE.COM', password: 'password123', ...profile });
  assert.equal(signup.status, 201);
  assert.equal(signup.body.user.email, 'user@example.com');
  assert.ok(signup.body.token);

  const get = await request(app).get('/api/profile').set('Authorization', `Bearer ${signup.body.token}`);
  assert.equal(get.status, 200);
  assert.equal(get.body.user.city, 'Bengaluru');

  const update = await request(app).patch('/api/profile').set('Authorization', `Bearer ${signup.body.token}`).send({ budget: 900 });
  assert.equal(update.status, 200);
  assert.equal(update.body.user.budget, 900);

  const login = await request(app).post('/api/auth/login').send({ email: 'user@example.com', password: 'password123' });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
});

test('normalizes allergen case, plurals, synonyms, and duplicate values across profile flows', async () => {
  const app = createApp({ repository: testRepository(), jwtSecret: 'test-secret-that-is-long-enough' });
  const signup = await request(app).post('/api/auth/signup').send({
    email: 'allergens@example.com', password: 'password123', ...profile,
    allergens: [' Peanuts ', 'soya', 'tree nuts', 'eggs', 'peanut'],
  });
  assert.equal(signup.status, 201);
  assert.deepEqual(signup.body.user.allergens, ['peanut', 'soy', 'tree_nut', 'egg']);

  const update = await request(app).patch('/api/profile').set('Authorization', `Bearer ${signup.body.token}`).send({ allergens: ['MILK', 'groundnuts'] });
  assert.equal(update.status, 200);
  assert.deepEqual(update.body.user.allergens, ['dairy', 'peanut']);

  const evalToken = await request(app).post('/api/eval/token').send({ diet: 'veg', allergens: ['WHEATS', 'CASHEWS'], city: 'Bengaluru', budget: 500 });
  assert.equal(evalToken.status, 201);
  const evalProfile = await request(app).get('/api/profile').set('Authorization', `Bearer ${evalToken.body.token}`);
  assert.deepEqual(evalProfile.body.user.allergens, ['gluten', 'tree_nut']);
});

test('rejects unknown allergens with a clear message', async () => {
  const app = createApp({ repository: testRepository(), jwtSecret: 'test-secret-that-is-long-enough' });
  const response = await request(app).post('/api/auth/signup').send({ ...profile, email: 'unknown-allergen@example.com', password: 'password123', allergens: ['kiwi'] });
  assert.equal(response.status, 400);
  assert.match(response.body.details[0].message, /Unknown allergen "kiwi"/);
  assert.match(response.body.details[0].message, /Supported allergens/);
});

test('rejects invalid input and protected requests without a token', async () => {
  const app = createApp({ repository: testRepository(), jwtSecret: 'test-secret-that-is-long-enough' });
  const invalid = await request(app).post('/api/auth/signup').send({ email: 'bad', password: 'short' });
  assert.equal(invalid.status, 400);
  const protectedResponse = await request(app).get('/api/profile');
  assert.equal(protectedResponse.status, 401);
});

test('eval token creates a user with a city default location', async () => {
  const app = createApp({ repository: testRepository(), jwtSecret: 'test-secret-that-is-long-enough' });
  const response = await request(app).post('/api/eval/token').send({ diet: 'jain', allergens: [], city: 'Pune', budget: 700 });
  assert.equal(response.status, 201);
  assert.ok(response.body.token);
  const profileResponse = await request(app).get('/api/profile').set('Authorization', `Bearer ${response.body.token}`);
  assert.equal(profileResponse.status, 200);
  assert.equal(profileResponse.body.user.city, 'Pune');
  assert.equal(profileResponse.body.user.lat, 18.5204);
  assert.equal(profileResponse.body.user.lng, 73.8567);
});

test('eval token rejects unsupported cities', async () => {
  const app = createApp({ repository: testRepository(), jwtSecret: 'test-secret-that-is-long-enough' });
  const response = await request(app).post('/api/eval/token').send({ diet: 'veg', allergens: [], city: 'Kolkata', budget: 500 });
  assert.equal(response.status, 422);
});

test('passwords are stored as hashes, never plaintext', async () => {
  const repository = testRepository();
  const app = createApp({ repository, jwtSecret: 'test-secret-that-is-long-enough' });
  await request(app).post('/api/auth/signup').send({ email: 'hash@example.com', password: 'password123', ...profile });
  const user = await repository.findByEmail('hash@example.com');
  assert.ok(user);
  assert.notEqual(user.passwordHash, 'password123');
  assert.equal(await bcrypt.compare('password123', user.passwordHash), true);
});
