import { and, desc, eq, isNull } from '@twiggy-genie/db';
import { drizzleSql } from '@twiggy-genie/db';
import { carts, cartItems, dishes, orderItems, orderPreviews, orders, restaurants, db } from '@twiggy-genie/db';
import type { CartRecord, CommerceRepository, DishRecord, OrderItemRecord, OrderPreviewRecord, OrderRecord, OrderStatus, RestaurantRecord } from './commerce-types.js';

const toRestaurant = (row: typeof restaurants.$inferSelect): RestaurantRecord => ({
  id: row.id, name: row.name, city: row.city, cuisine: row.cuisine, description: row.description,
  lat: row.lat, lng: row.lng, rating: row.rating, openHours: row.openHours, isOpen: row.isOpen, priceBand: row.priceBand,
});
const toDish = (row: typeof dishes.$inferSelect): DishRecord => ({
  id: row.id, restaurantId: row.restaurantId, name: row.name, vegType: row.vegType, jainFriendly: row.jainFriendly,
  spiceLevel: row.spiceLevel, allergens: row.allergens, price: row.price, prepMinutes: row.prepMinutes, rating: row.rating,
});

async function getCartById(id: string): Promise<CartRecord> {
  const [cart] = await db.select().from(carts).where(eq(carts.id, id)).limit(1);
  const items = await db.select().from(cartItems).where(eq(cartItems.cartId, id));
  return { id: cart.id, userId: cart.userId, restaurantId: cart.restaurantId!, items: items.map((item) => ({ id: item.id, dishId: item.dishId, quantity: item.quantity, unitPrice: item.unitPrice })) };
}

export const commerceRepository: CommerceRepository = {
  async listRestaurants() { return (await db.select().from(restaurants)).map(toRestaurant); },
  async listDishes() { return (await db.select().from(dishes)).map(toDish); },
  async getRestaurant(id) { const [row] = await db.select().from(restaurants).where(eq(restaurants.id, id)).limit(1); return row ? toRestaurant(row) : null; },
  async getDish(id) { const [row] = await db.select().from(dishes).where(eq(dishes.id, id)).limit(1); return row ? toDish(row) : null; },
  async getCart(userId) {
    const [cart] = await db.select().from(carts).where(eq(carts.userId, userId)).limit(1);
    return cart ? getCartById(cart.id) : null;
  },
  async createCart(userId, restaurantId) {
    const [cart] = await db.insert(carts).values({ userId, restaurantId }).onConflictDoNothing({ target: carts.userId }).returning();
    if (!cart) {
      const [existing] = await db.select().from(carts).where(eq(carts.userId, userId)).limit(1);
      return getCartById(existing.id);
    }
    return { id: cart.id, userId: cart.userId, restaurantId: restaurantId, items: [] };
  },
  async clearCart(cartId) {
    await db.delete(carts).where(eq(carts.id, cartId));
  },
  async addCartItem(cartId, dishId, quantity, unitPrice) {
    await db.insert(cartItems).values({ cartId, dishId, quantity, unitPrice }).onConflictDoUpdate({
      target: [cartItems.cartId, cartItems.dishId],
      set: { quantity: drizzleSql`${cartItems.quantity} + ${quantity}`, unitPrice, updatedAt: new Date() },
    });
  },
  async setCartItemQuantity(cartId, dishId, quantity, unitPrice) {
    const [existing] = await db.select().from(cartItems).where(and(eq(cartItems.cartId, cartId), eq(cartItems.dishId, dishId))).limit(1);
    if (!existing) {
      if (quantity > 0) throw new Error('Cart item not found');
      return;
    }
    if (quantity === 0) await db.delete(cartItems).where(eq(cartItems.id, existing.id));
    else await db.update(cartItems).set({ quantity, ...(unitPrice === undefined ? {} : { unitPrice }), updatedAt: new Date() }).where(eq(cartItems.id, existing.id));
  },
  async getOrderPreview(id) {
    const [row] = await db.select().from(orderPreviews).where(eq(orderPreviews.id, id)).limit(1);
    return row ? { id: row.id, userId: row.userId, cartSnapshot: row.cartSnapshot as OrderPreviewRecord['cartSnapshot'], total: row.total, expiresAt: row.expiresAt, usedAt: row.usedAt } : null;
  },
  async getLatestOrderPreview(userId) {
    const [row] = await db.select().from(orderPreviews).where(eq(orderPreviews.userId, userId)).orderBy(desc(orderPreviews.createdAt)).limit(1);
    return row ? { id: row.id, userId: row.userId, cartSnapshot: row.cartSnapshot as OrderPreviewRecord['cartSnapshot'], total: row.total, expiresAt: row.expiresAt, usedAt: row.usedAt } : null;
  },
  async createOrderPreview(input) {
    const [row] = await db.insert(orderPreviews).values(input).returning();
    return { id: row.id, userId: row.userId, cartSnapshot: row.cartSnapshot as OrderPreviewRecord['cartSnapshot'], total: row.total, expiresAt: row.expiresAt, usedAt: row.usedAt };
  },
  async useOrderPreview(id, usedAt) {
    const rows = await db.update(orderPreviews).set({ usedAt }).where(and(eq(orderPreviews.id, id), isNull(orderPreviews.usedAt))).returning({ id: orderPreviews.id });
    return rows.length === 1;
  },
  async createOrder(input) {
    const [order] = await db.insert(orders).values({ userId: input.userId, restaurantId: input.restaurantId, orderPreviewId: input.orderPreviewId, status: input.status, total: input.total, address: input.address, lat: input.lat, lng: input.lng }).returning();
    const insertedItems = [];
    for (const item of input.items) {
      const [inserted] = await db.insert(orderItems).values({ orderId: order.id, dishId: item.dishId, quantity: item.quantity, unitPrice: item.unitPrice, status: item.status }).returning();
      insertedItems.push({ id: inserted.id, dishId: inserted.dishId, quantity: inserted.quantity, unitPrice: inserted.unitPrice, status: inserted.status as OrderStatus });
    }
    return { id: order.id, userId: order.userId, restaurantId: order.restaurantId!, status: order.status as OrderStatus, total: order.total, address: order.address, lat: order.lat, lng: order.lng, items: insertedItems };
  },
  async getOrder(userId, orderId) {
    const [order] = await db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, userId))).limit(1);
    if (!order) return null;
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    return { id: order.id, userId: order.userId, restaurantId: order.restaurantId!, status: order.status as OrderStatus, total: order.total, address: order.address, lat: order.lat, lng: order.lng, createdAt: order.createdAt, items: items.map((item): OrderItemRecord => ({ id: item.id, dishId: item.dishId, quantity: item.quantity, unitPrice: item.unitPrice, status: item.status as OrderStatus })) };
  },
  async updateOrderStatus(userId, orderId, status) {
    const [order] = await db.update(orders).set({ status, updatedAt: new Date() }).where(and(eq(orders.id, orderId), eq(orders.userId, userId))).returning();
    if (!order) return null;
    await db.update(orderItems).set({ status, updatedAt: new Date() }).where(eq(orderItems.orderId, orderId));
    return this.getOrder(userId, orderId);
  },
};
