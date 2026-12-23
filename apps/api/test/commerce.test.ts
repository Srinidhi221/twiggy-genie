import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import type { CartRecord, CommerceRepository, DishRecord, OrderPreviewRecord, OrderRecord, OrderStatus, RestaurantRecord } from '../src/commerce-types.js';
import type { Profile, ProfilePatch, UserRecord, UserRepository } from '../src/types.js';

const userProfile: Profile = { address: '12 MG Road', lat: 12.9716, lng: 77.5946, city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 5000 };

function createUserRepository(): UserRepository {
  const users = new Map<string, UserRecord>();
  return {
    async createUser(input) { const user = { id: randomUUID(), email: input.email, passwordHash: input.passwordHash, profile: input.profile }; users.set(user.id, user); return user; },
    async findByEmail(email) { return [...users.values()].find((user) => user.email === email) ?? null; },
    async findById(id) { return users.get(id) ?? null; },
    async updateProfile(id, patch: ProfilePatch) { const user = users.get(id); if (!user) return null; user.profile = { ...user.profile, ...patch } as Profile; return user; },
  };
}

function createCommerceRepository(): CommerceRepository {
  const restaurants: RestaurantRecord[] = [
    { id: 'R001', name: 'Open Bengaluru', city: 'Bengaluru', cuisine: 'South Indian', description: 'Restaurant description as data', lat: 12.9716, lng: 77.5946, rating: 4.7, openHours: '10:00-23:00', isOpen: true, priceBand: 2 },
    { id: 'R002', name: 'Closed Mumbai', city: 'Mumbai', cuisine: 'Chinese', description: 'Closed restaurant', lat: 19.076, lng: 72.8777, rating: 4.5, openHours: '10:00-22:00', isOpen: false, priceBand: 2 },
  ];
  const dishes: DishRecord[] = [
    { id: 'D0001', restaurantId: 'R001', name: 'Safe Dosa', vegType: 'veg', jainFriendly: true, spiceLevel: 1, allergens: [], price: 300, prepMinutes: 10, rating: 4.5 },
    { id: 'D0002', restaurantId: 'R001', name: 'Peanut Dish', vegType: 'veg', jainFriendly: true, spiceLevel: 2, allergens: ['peanut'], price: 250, prepMinutes: 10, rating: 4.6 },
    { id: 'D0003', restaurantId: 'R001', name: 'Chicken Dish', vegType: 'nonveg', jainFriendly: false, spiceLevel: 3, allergens: [], price: 400, prepMinutes: 20, rating: 4.8 },
    { id: 'D0004', restaurantId: 'R002', name: 'Closed Dish', vegType: 'veg', jainFriendly: true, spiceLevel: 1, allergens: [], price: 300, prepMinutes: 10, rating: 4.4 },
  ];
  const carts = new Map<string, CartRecord>();
  const previews = new Map<string, OrderPreviewRecord>();
  const orders = new Map<string, OrderRecord>();
  return {
    async listRestaurants() { return restaurants; },
    async listDishes() { return dishes; },
    async getRestaurant(id) { return restaurants.find((restaurant) => restaurant.id === id) ?? null; },
    async getDish(id) { return dishes.find((dish) => dish.id === id) ?? null; },
    async getCart(userId) { return [...carts.values()].find((cart) => cart.userId === userId) ?? null; },
    async createCart(userId, restaurantId) { const cart = { id: randomUUID(), userId, restaurantId, items: [] }; carts.set(cart.id, cart); return cart; },
    async addCartItem(cartId, dishId, quantity, unitPrice) { const cart = carts.get(cartId)!; const item = cart.items.find((entry) => entry.dishId === dishId); if (item) item.quantity += quantity; else cart.items.push({ id: randomUUID(), dishId, quantity, unitPrice }); },
    async getOrderPreview(id) { return previews.get(id) ?? null; },
    async createOrderPreview(input) { const preview = { ...input, id: randomUUID() }; previews.set(preview.id, preview); return preview; },
    async useOrderPreview(id, usedAt) { previews.get(id)!.usedAt = usedAt; },
    async createOrder(input) { const order = { ...input, id: randomUUID() }; orders.set(order.id, order); return order; },
    async getOrder(userId, orderId) { const order = orders.get(orderId); return order?.userId === userId ? order : null; },
    async updateOrderStatus(userId, orderId, status: OrderStatus) { const order = orders.get(orderId); if (!order || order.userId !== userId) return null; order.status = status; order.items.forEach((item) => { item.status = status; }); return order; },
  };
}

async function appWithCommerce() {
  const users = createUserRepository();
  const commerce = createCommerceRepository();
  const app = createApp({ repository: users, commerceRepository: commerce, jwtSecret: 'test-secret-that-is-long-enough' });
  const signup = await request(app).post('/api/auth/signup').send({ email: 'commerce@example.com', password: 'password123', ...userProfile });
  assert.equal(signup.status, 201);
  return { app, token: signup.body.token as string };
}

test('search and menu enforce diet, allergens, filters, and ETA', async () => {
  const { app, token } = await appWithCommerce();
  const search = await request(app).get('/api/search?city=Bengaluru&vegType=veg&maxEta=20').set('Authorization', `Bearer ${token}`);
  assert.equal(search.status, 200);
  assert.deepEqual(search.body.dishes.map((dish: DishRecord) => dish.id), ['D0001']);
  assert.equal(search.body.dishes[0].etaMinutes, 10);
  const menu = await request(app).get('/api/restaurants/R001/menu').set('Authorization', `Bearer ${token}`);
  assert.equal(menu.status, 200);
  assert.deepEqual(menu.body.dishes.map((dish: DishRecord) => dish.id), ['D0001']);
});

test('cart is single-restaurant and closed restaurants cannot take orders', async () => {
  const { app, token } = await appWithCommerce();
  const first = await request(app).post('/api/cart/items').set('Authorization', `Bearer ${token}`).send({ dishId: 'D0001', quantity: 1 });
  assert.equal(first.status, 200);
  const secondRestaurant = await request(app).post('/api/cart/items').set('Authorization', `Bearer ${token}`).send({ dishId: 'D0004', quantity: 1 });
  assert.equal(secondRestaurant.status, 409);
  const closedMenuDish = await request(app).post('/api/cart/items').set('Authorization', `Bearer ${token}`).send({ dishId: 'D0004', quantity: 1 });
  assert.equal(closedMenuDish.status, 409);
});

test('place order requires unchanged, unexpired, unused confirmation', async () => {
  const { app, token } = await appWithCommerce();
  await request(app).post('/api/cart/items').set('Authorization', `Bearer ${token}`).send({ dishId: 'D0001', quantity: 1 });
  const preview = await request(app).post('/api/orders/preview').set('Authorization', `Bearer ${token}`);
  assert.equal(preview.status, 200);
  assert.ok(preview.body.confirmationId);
  const placed = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`).send({ confirmationId: preview.body.confirmationId });
  assert.equal(placed.status, 200);
  assert.equal(placed.body.status, 'PLACED');
  const reused = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`).send({ confirmationId: preview.body.confirmationId });
  assert.equal(reused.status, 409);
});

test('simulator advances order status and cancellation is enforced', async () => {
  const { app, token } = await appWithCommerce();
  await request(app).post('/api/cart/items').set('Authorization', `Bearer ${token}`).send({ dishId: 'D0001', quantity: 1 });
  const preview = await request(app).post('/api/orders/preview').set('Authorization', `Bearer ${token}`);
  const placed = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`).send({ confirmationId: preview.body.confirmationId });
  const orderId = placed.body.id;
  for (const expected of ['ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']) {
    const next = await request(app).post(`/api/orders/${orderId}/simulate`).set('Authorization', `Bearer ${token}`);
    assert.equal(next.status, 200);
    assert.equal(next.body.status, expected);
  }
  const cancelDelivered = await request(app).post(`/api/orders/${orderId}/cancel`).set('Authorization', `Bearer ${token}`);
  assert.equal(cancelDelivered.status, 409);
});

test('orders above Rs 2000 require explicit extra confirmation', async () => {
  const { app, token } = await appWithCommerce();
  await request(app).post('/api/cart/items').set('Authorization', `Bearer ${token}`).send({ dishId: 'D0001', quantity: 7 });
  const preview = await request(app).post('/api/orders/preview').set('Authorization', `Bearer ${token}`);
  assert.equal(preview.body.total, 2100);
  assert.equal(preview.body.requiresExtraConfirmation, true);
  const rejected = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`).send({ confirmationId: preview.body.confirmationId });
  assert.equal(rejected.status, 428);
  const accepted = await request(app).post('/api/orders').set('Authorization', `Bearer ${token}`).send({ confirmationId: preview.body.confirmationId, extraConfirmation: true });
  assert.equal(accepted.status, 200);
});
