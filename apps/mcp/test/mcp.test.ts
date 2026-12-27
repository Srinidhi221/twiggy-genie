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
  profile: { address: '12 MG Road', lat: 12.9716, lng: 77.5946, city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 5000 },
};
const otherUser: UserRecord = {
  id: 'user-2', email: 'other-mcp@example.com', passwordHash: 'not-used',
  profile: { address: '99 MG Road', lat: 12.9716, lng: 77.5946, city: 'Bengaluru', diet: 'veg', allergens: [], budget: 5000 },
};

function users(): UserRepository {
  return {
    async createUser(input) { return { ...input, id: randomUUID() }; },
    async findByEmail(email) { return email === user.email ? user : email === otherUser.email ? otherUser : null; },
    async findById(id) { return id === user.id ? user : id === otherUser.id ? otherUser : null; },
    async updateProfile(id, patch: ProfilePatch) {
      const target = id === user.id ? user : id === otherUser.id ? otherUser : null;
      if (!target) return null;
      target.profile = { ...target.profile, ...patch } as Profile;
      return target;
    },
  };
}

function commerce(): CommerceRepository & { restaurant: RestaurantRecord; dish: DishRecord; dishes: DishRecord[]; previews: Map<string, OrderPreviewRecord> } {
  const restaurant: RestaurantRecord = { id: 'R001', name: 'Test Kitchen', city: 'Bengaluru', cuisine: 'South Indian', description: 'Text data only', lat: 12.9716, lng: 77.5946, rating: 4.7, openHours: '10:00-23:00', isOpen: true, priceBand: 2 };
  const dish: DishRecord = { id: 'D0001', restaurantId: 'R001', name: 'Safe Dosa', vegType: 'veg', jainFriendly: true, spiceLevel: 1, allergens: [], price: 300, prepMinutes: 10, rating: 4.5 };
  const dishes = [dish, { ...dish, id: 'D0002', name: 'Peanut Dosa', allergens: ['peanut'] }, { ...dish, id: 'D0003', name: 'Chicken Dish', vegType: 'nonveg' as const, jainFriendly: false }];
  const carts = new Map<string, CartRecord>(); const previews = new Map<string, OrderPreviewRecord>(); const orders = new Map<string, OrderRecord>();
  return {
    restaurant, dish, dishes, previews,
    async listRestaurants() { return [restaurant]; }, async listDishes() { return dishes; },
    async getRestaurant(id) { return id === restaurant.id ? restaurant : null; }, async getDish(id) { return dishes.find((item) => item.id === id) ?? null; },
    async getCart(userId) { return [...carts.values()].find((cart) => cart.userId === userId) ?? null; },
    async createCart(userId, restaurantId) { const cart = { id: randomUUID(), userId, restaurantId, items: [] }; carts.set(cart.id, cart); return cart; },
    async clearCart(cartId) { carts.delete(cartId); },
    async addCartItem(cartId, dishId, quantity, unitPrice) { const cart = carts.get(cartId)!; const item = cart.items.find((entry) => entry.dishId === dishId); if (item) item.quantity += quantity; else cart.items.push({ id: randomUUID(), dishId, quantity, unitPrice }); },
    async setCartItemQuantity(cartId, dishId, quantity) { const cart = carts.get(cartId)!; const item = cart.items.find((entry) => entry.dishId === dishId); if (item && quantity === 0) cart.items = cart.items.filter((entry) => entry !== item); else if (item) item.quantity = quantity; },
    async getOrderPreview(id) { return previews.get(id) ?? null; },
    async createOrderPreview(input) { const preview = { ...input, id: randomUUID() }; previews.set(preview.id, preview); return preview; },
    async getLatestOrderPreview(userId) { return [...previews.values()].filter((preview) => preview.userId === userId).sort((a, b) => b.expiresAt.getTime() - a.expiresAt.getTime())[0] ?? null; },
    async useOrderPreview(id, usedAt) { const preview = previews.get(id); if (!preview || preview.usedAt) return false; preview.usedAt = usedAt; return true; },
    async createOrder(input) { const order = { ...input, id: randomUUID(), createdAt: new Date() }; orders.set(order.id, order); return order; },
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
  assert.deepEqual(listed.tools.map((tool) => tool.name), ['search_restaurants', 'get_menu', 'add_to_cart', 'clear_cart', 'view_cart', 'set_cart_item_quantity', 'preview_order', 'place_order', 'track_order', 'cancel_order']);

  const withoutPreview = await client.callTool({ name: 'place_order', arguments: { confirmationId: randomUUID() } });
  assert.equal(withoutPreview.isError, true);

  const added = await client.callTool({ name: 'add_to_cart', arguments: { dishId: 'D0001', quantity: 1 } });
  assert.equal(added.isError, undefined);
  const preview = await client.callTool({ name: 'preview_order', arguments: {} });
  assert.equal(preview.isError, undefined);
  const confirmationId = (preview.structuredContent as { confirmationId: string }).confirmationId;
  const placed = await client.callTool({ name: 'place_order', arguments: { confirmationId } });
  assert.equal(placed.isError, undefined);
  assert.equal('createdAt' in (placed.structuredContent as object), false);
  const trackedId = (placed.structuredContent as { id: string }).id;
  const tracked = await client.callTool({ name: 'track_order', arguments: { orderId: trackedId } });
  assert.equal((tracked.structuredContent as { status: string }).status, 'PLACED');
  assert.equal('createdAt' in (tracked.structuredContent as object), false);
  const cancelled = await client.callTool({ name: 'cancel_order', arguments: { orderId: trackedId } });
  assert.equal(cancelled.isError, undefined);
  assert.equal((cancelled.structuredContent as { status: string }).status, 'CANCELLED');
  assert.equal('createdAt' in (cancelled.structuredContent as object), false);
  const cleared = await client.callTool({ name: 'clear_cart', arguments: {} });
  assert.equal((cleared.structuredContent as { cart: unknown }).cart, null);
  await client.close();
});

test('MCP tools enforce diet, allergens, high-value confirmation, and rechecks before placement', async () => {
  const repository = commerce();
  const client = await (async () => {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const server = createMcpServer(user.id, users(), repository);
    await server.connect(serverTransport);
    const connected = new Client({ name: 'guardrail-test-client', version: '1.0.0' });
    await connected.connect(clientTransport);
    return connected;
  })();

  assert.equal((await client.callTool({ name: 'add_to_cart', arguments: { dishId: 'D0002', quantity: 1 } })).isError, true);
  assert.equal((await client.callTool({ name: 'add_to_cart', arguments: { dishId: 'D0003', quantity: 1 } })).isError, true);
  const search = await client.callTool({ name: 'search_restaurants', arguments: {} });
  assert.equal((search.structuredContent as { restaurants: Array<{ description: string }> }).restaurants[0].description, 'Text data only');
  assert.equal((await client.callTool({ name: 'add_to_cart', arguments: { dishId: 'D0001', quantity: 7 } })).isError, undefined);
  const highPreview = await client.callTool({ name: 'preview_order', arguments: {} });
  const highConfirmation = (highPreview.structuredContent as { confirmationId: string }).confirmationId;
  assert.equal((await client.callTool({ name: 'place_order', arguments: { confirmationId: highConfirmation } })).isError, true);
  const placed = await client.callTool({ name: 'place_order', arguments: { confirmationId: highConfirmation, extraConfirmation: true } });
  assert.equal(placed.isError, undefined);
  await client.close();

  const recheckRepository = commerce();
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createMcpServer(user.id, users(), recheckRepository);
  await server.connect(serverTransport);
  const recheckClient = new Client({ name: 'recheck-test-client', version: '1.0.0' });
  await recheckClient.connect(clientTransport);
  await recheckClient.callTool({ name: 'add_to_cart', arguments: { dishId: 'D0001', quantity: 1 } });
  const recheckPreview = await recheckClient.callTool({ name: 'preview_order', arguments: {} });
  const recheckConfirmation = (recheckPreview.structuredContent as { confirmationId: string }).confirmationId;
  recheckRepository.dish.allergens = ['peanut'];
  assert.equal((await recheckClient.callTool({ name: 'place_order', arguments: { confirmationId: recheckConfirmation } })).isError, true);
  recheckRepository.dish.allergens = [];
  const closedPreview = await recheckClient.callTool({ name: 'preview_order', arguments: {} });
  const closedConfirmation = (closedPreview.structuredContent as { confirmationId: string }).confirmationId;
  recheckRepository.restaurant.isOpen = false;
  assert.equal((await recheckClient.callTool({ name: 'place_order', arguments: { confirmationId: closedConfirmation } })).isError, true);
  await recheckClient.close();
});

test('MCP tools isolate users and reject expired or changed confirmations', async () => {
  const repository = commerce();
  const [firstTransport, firstServerTransport] = InMemoryTransport.createLinkedPair();
  const firstServer = createMcpServer(user.id, users(), repository);
  await firstServer.connect(firstServerTransport);
  const first = new Client({ name: 'first-user', version: '1.0.0' });
  await first.connect(firstTransport);
  await first.callTool({ name: 'add_to_cart', arguments: { dishId: 'D0001', quantity: 1 } });
  const preview = await first.callTool({ name: 'preview_order', arguments: {} });
  const confirmationId = (preview.structuredContent as { confirmationId: string }).confirmationId;
  repository.previews.get(confirmationId)!.expiresAt = new Date(Date.now() - 1);
  assert.equal((await first.callTool({ name: 'place_order', arguments: { confirmationId } })).isError, true);
  await first.close();

  const [secondTransport, secondServerTransport] = InMemoryTransport.createLinkedPair();
  const secondServer = createMcpServer(otherUser.id, users(), repository);
  await secondServer.connect(secondServerTransport);
  const second = new Client({ name: 'second-user', version: '1.0.0' });
  await second.connect(secondTransport);
  const otherCart = await second.callTool({ name: 'view_cart', arguments: {} });
  assert.equal((otherCart.structuredContent as { cart: unknown }).cart, null);
  assert.equal((await second.callTool({ name: 'place_order', arguments: { confirmationId } })).isError, true);
  await second.close();

  const changedRepository = commerce();
  const [changedTransport, changedServerTransport] = InMemoryTransport.createLinkedPair();
  const changedServer = createMcpServer(user.id, users(), changedRepository);
  await changedServer.connect(changedServerTransport);
  const changedClient = new Client({ name: 'changed-cart-user', version: '1.0.0' });
  await changedClient.connect(changedTransport);
  await changedClient.callTool({ name: 'add_to_cart', arguments: { dishId: 'D0001', quantity: 1 } });
  const changedPreview = await changedClient.callTool({ name: 'preview_order', arguments: {} });
  const changedConfirmation = (changedPreview.structuredContent as { confirmationId: string }).confirmationId;
  await changedClient.callTool({ name: 'add_to_cart', arguments: { dishId: 'D0001', quantity: 1 } });
  assert.equal((await changedClient.callTool({ name: 'place_order', arguments: { confirmationId: changedConfirmation } })).isError, true);
  await changedClient.close();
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

test('MCP health and CORS preflight are public, but MCP requests remain authenticated', async () => {
  const app = createMcpApp({ jwtSecret: secret, users: users(), commerce: commerce(), corsOrigins: 'https://genie.example' });
  const health = await request(app).get('/health').set('Origin', 'https://genie.example');
  assert.equal(health.status, 200);
  assert.equal(health.headers['access-control-allow-origin'], 'https://genie.example');
  const preflight = await request(app).options('/mcp').set('Origin', 'https://genie.example');
  assert.equal(preflight.status, 204);
  const missing = await request(app).post('/mcp').set('Origin', 'https://genie.example').send({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } } });
  assert.equal(missing.status, 401);
});
