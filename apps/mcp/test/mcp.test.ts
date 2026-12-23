import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcpServer } from '../src/server.js';
import { createMcpApp } from '../src/http.js';
import { signToken } from '../../api/src/auth.js';
import type { CartRecord, CommerceRepository, DishRecord, OrderPreviewRecord, OrderRecord, OrderStatus, RestaurantRecord } from '../../api/src/commerce-types.js';
import type { Profile, ProfilePatch, UserRecord, UserRepository } from '../../api/src/types.js';

const secret = 'test-secret-that-is-long-enough';
const user: UserRecord = {
  id: 'user-1', email: 'mcp@example.com', passwordHash: 'not-used',
  profile: { address: '12 MG Road', lat: 12.9716, lng: 77.5946, city: 'Bengaluru', diet: 'veg', allergens: [], budget: 5000 },
};

function users(): UserRepository {
  return {
    async createUser(input) { return { ...input, id: randomUUID() }; },
    async findByEmail(email) { return email === user.email ? user : null; },
    async findById(id) { return id === user.id ? user : null; },
    async updateProfile(id, patch: ProfilePatch) { return id === user.id ? { ...user, profile: { ...user.profile, ...patch } as Profile } : null; },
  };
}

function commerce(): CommerceRepository {
  const restaurant: RestaurantRecord = { id: 'R001', name: 'Test Kitchen', city: 'Bengaluru', cuisine: 'South Indian', description: 'Text data only', lat: 12.9716, lng: 77.5946, rating: 4.7, openHours: '10:00-23:00', isOpen: true, priceBand: 2 };
  const dish: DishRecord = { id: 'D0001', restaurantId: 'R001', name: 'Safe Dosa', vegType: 'veg', jainFriendly: true, spiceLevel: 1, allergens: [], price: 300, prepMinutes: 10, rating: 4.5 };
  const carts = new Map<string, CartRecord>(); const previews = new Map<string, OrderPreviewRecord>(); const orders = new Map<string, OrderRecord>();
  return {
    async listRestaurants() { return [restaurant]; }, async listDishes() { return [dish]; },
    async getRestaurant(id) { return id === restaurant.id ? restaurant : null; }, async getDish(id) { return id === dish.id ? dish : null; },
    async getCart(userId) { return [...carts.values()].find((cart) => cart.userId === userId) ?? null; },
    async createCart(userId, restaurantId) { const cart = { id: randomUUID(), userId, restaurantId, items: [] }; carts.set(cart.id, cart); return cart; },
    async addCartItem(cartId, dishId, quantity, unitPrice) { carts.get(cartId)!.items.push({ id: randomUUID(), dishId, quantity, unitPrice }); },
    async getOrderPreview(id) { return previews.get(id) ?? null; },
    async createOrderPreview(input) { const preview = { ...input, id: randomUUID() }; previews.set(preview.id, preview); return preview; },
    async useOrderPreview(id, usedAt) { previews.get(id)!.usedAt = usedAt; },
    async createOrder(input) { const order = { ...input, id: randomUUID() }; orders.set(order.id, order); return order; },
    async getOrder(userId, orderId) { const order = orders.get(orderId); return order?.userId === userId ? order : null; },
    async updateOrderStatus(userId, orderId, status: OrderStatus) { const order = orders.get(orderId); if (!order || order.userId !== userId) return null; order.status = status; return order; },
  };
}

async function connectedClient() {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createMcpServer(user.id, users(), commerce());
  await server.connect(serverTransport);
  const client = new Client({ name: 'mcp-test-client', version: '1.0.0' });
  await client.connect(clientTransport);
  return client;
}

test('registers all commerce tools and enforces preview before placing orders', async () => {
  const client = await connectedClient();
  const listed = await client.listTools();
  assert.deepEqual(listed.tools.map((tool) => tool.name), ['search_restaurants', 'get_menu', 'add_to_cart', 'view_cart', 'preview_order', 'place_order', 'track_order', 'cancel_order']);

  const withoutPreview = await client.callTool({ name: 'place_order', arguments: { confirmationId: randomUUID() } });
  assert.equal(withoutPreview.isError, true);

  const added = await client.callTool({ name: 'add_to_cart', arguments: { dishId: 'D0001', quantity: 1 } });
  assert.equal(added.isError, undefined);
  const preview = await client.callTool({ name: 'preview_order', arguments: {} });
  assert.equal(preview.isError, undefined);
  const confirmationId = (preview.structuredContent as { confirmationId: string }).confirmationId;
  const placed = await client.callTool({ name: 'place_order', arguments: { confirmationId } });
  assert.equal(placed.isError, undefined);
  const trackedId = (placed.structuredContent as { id: string }).id;
  const tracked = await client.callTool({ name: 'track_order', arguments: { orderId: trackedId } });
  assert.equal((tracked.structuredContent as { status: string }).status, 'PLACED');
  await client.close();
});

test('requires a bearer token for every Streamable HTTP request', async () => {
  const app = createMcpApp({ jwtSecret: secret, users: users(), commerce: commerce() });
  const initialize = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } } };
  const missing = await request(app).post('/mcp').send(initialize);
  assert.equal(missing.status, 401);
  const invalid = await request(app).post('/mcp').set('Authorization', 'Bearer invalid').send(initialize);
  assert.equal(invalid.status, 401);
  const valid = await request(app).post('/mcp').set('Authorization', `Bearer ${signToken(user.id, secret)}`).set('Accept', 'application/json, text/event-stream').send(initialize);
  assert.equal(valid.status, 200);
});
