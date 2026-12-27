import crypto from 'node:crypto';
import type { CommerceRepository, CommerceUser, CartRecord, CartSnapshot, DishRecord, OrderRecord, OrderStatus, RestaurantRecord } from './commerce-types.js';
import { normalizeAllergens } from './allergens.js';

const TRAVEL_SPEED_KMH = 25;
const PREVIEW_TTL_MS = 10 * 60 * 1000;
const STATUS_FLOW: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
export const ORDER_STATUS_STEP_MS = 60_000;

export function orderStatusFromPlacement(createdAt: Date, now = Date.now(), stepMs = ORDER_STATUS_STEP_MS): OrderStatus {
  const elapsed = Math.max(0, now - createdAt.getTime());
  return STATUS_FLOW[Math.min(Math.floor(elapsed / stepMs), STATUS_FLOW.length - 1)];
}

export function effectiveOrderStatus(current: OrderStatus, createdAt: Date | undefined, now = Date.now()): OrderStatus {
  if (current === 'CANCELLED' || !createdAt) return current;
  const derived = orderStatusFromPlacement(createdAt, now);
  const currentRank = STATUS_FLOW.indexOf(current);
  return STATUS_FLOW.indexOf(derived) > currentRank ? derived : current;
}

export class CommerceError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(bLat - aLat); const dLng = radians(bLng - aLng);
  const value = Math.sin(dLat / 2) ** 2 + Math.cos(radians(aLat)) * Math.cos(radians(bLat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export function travelMinutes(user: CommerceUser, restaurant: RestaurantRecord): number {
  return Math.ceil(distanceKm(user.profile.lat, user.profile.lng, restaurant.lat, restaurant.lng) / TRAVEL_SPEED_KMH * 60);
}

function permittedDish(user: CommerceUser, dish: DishRecord): boolean {
  const dietAllowed = user.profile.diet === 'nonveg'
    || (user.profile.diet === 'eggetarian' && dish.vegType !== 'nonveg')
    || (user.profile.diet === 'veg' && dish.vegType === 'veg')
    || (user.profile.diet === 'jain' && dish.vegType === 'veg' && dish.jainFriendly);
  const allergens = new Set(normalizeAllergens(user.profile.allergens));
  return dietAllowed && !normalizeAllergens(dish.allergens).some((item) => allergens.has(item));
}

function snapshot(cart: CartRecord): CartSnapshot {
  throw new Error('snapshot requires delivery context');
}

function sameSnapshot(a: CartSnapshot, b: CartSnapshot): boolean {
  if (a.restaurantId !== b.restaurantId || a.items.length !== b.items.length || a.delivery.address !== b.delivery.address || a.delivery.lat !== b.delivery.lat || a.delivery.lng !== b.delivery.lng) return false;

  const normalizeItems = (items: CartSnapshot['items']) => [...items]
    .map(({ dishId, quantity, unitPrice }) => ({ dishId, quantity, unitPrice }))
    .sort((left, right) => left.dishId.localeCompare(right.dishId));

  const left = normalizeItems(a.items);
  const right = normalizeItems(b.items);
  return left.every((item, index) => {
    const other = right[index];
    return item.dishId === other.dishId
      && item.quantity === other.quantity
      && item.unitPrice === other.unitPrice;
  });
}

function publicOrder(order: OrderRecord) {
  const { createdAt: _createdAt, orderPreviewId: _orderPreviewId, ...result } = order as OrderRecord & { orderPreviewId?: string };
  return result;
}

export class CommerceService {
  constructor(private readonly repository: CommerceRepository, private readonly users: { findById(id: string): Promise<CommerceUser | null> }, private readonly clock = () => Date.now()) {}

  private async user(userId: string): Promise<CommerceUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new CommerceError(404, 'User not found');
    return user;
  }

  private async decorateCart(cart: CartRecord | null): Promise<CartRecord | null> {
    if (!cart) return null;
    const restaurant = await this.repository.getRestaurant(cart.restaurantId);
    const items = await Promise.all(cart.items.map(async (item) => ({ ...item, dishName: (await this.repository.getDish(item.dishId))?.name })));
    return { ...cart, restaurantName: restaurant?.name, items };
  }

  async search(userId: string, filters: { city?: string; cuisine?: string; vegType?: DishRecord['vegType']; price?: number; rating?: number; maxEta?: number }) {
    const user = await this.user(userId);
    const restaurants = await this.repository.listRestaurants();
    const dishes = await this.repository.listDishes();
    const priceLimit = filters.price ?? user.profile.budget;
    const requestedCity = filters.city ?? user.profile.city;
    const results = dishes.filter((dish) => permittedDish(user, dish) && (!filters.vegType || dish.vegType === filters.vegType) && dish.price <= priceLimit && (!filters.rating || dish.rating >= filters.rating));
    const restaurantResults = restaurants.filter((restaurant) => restaurant.isOpen && restaurant.city.toLowerCase() === requestedCity.toLowerCase() && (!filters.cuisine || restaurant.cuisine.toLowerCase() === filters.cuisine.toLowerCase()) && (!filters.rating || restaurant.rating >= filters.rating)).map((restaurant) => {
      const eligible = results.filter((dish) => dish.restaurantId === restaurant.id);
      const etaMinutes = eligible.length ? Math.min(...eligible.map((dish) => dish.prepMinutes + travelMinutes(user, restaurant))) : null;
      return { ...restaurant, etaMinutes, minPrice: eligible.length ? Math.min(...eligible.map((dish) => dish.price)) : null };
    }).filter((restaurant) => restaurant.etaMinutes !== null && (!filters.maxEta || restaurant.etaMinutes <= filters.maxEta));
    const dishResults = results.map((dish) => {
      const restaurant = restaurants.find((item) => item.id === dish.restaurantId)!;
      return { ...dish, restaurantName: restaurant.name, etaMinutes: dish.prepMinutes + travelMinutes(user, restaurant) };
    }).filter((dish) => { const restaurant = restaurants.find((item) => item.id === dish.restaurantId); return restaurant?.isOpen && restaurant.city.toLowerCase() === requestedCity.toLowerCase() && (!filters.cuisine || restaurant.cuisine.toLowerCase() === filters.cuisine.toLowerCase()) && (!filters.maxEta || dish.etaMinutes <= filters.maxEta); });
    return { restaurants: restaurantResults, dishes: dishResults };
  }

  async getMenu(userId: string, restaurantId: string) {
    const user = await this.user(userId);
    const restaurant = await this.repository.getRestaurant(restaurantId);
    if (!restaurant) throw new CommerceError(404, 'Restaurant not found');
    const dishes = (await this.repository.listDishes()).filter((dish) => dish.restaurantId === restaurantId && permittedDish(user, dish)).map((dish) => ({ ...dish, etaMinutes: dish.prepMinutes + travelMinutes(user, restaurant) }));
    return { restaurant, dishes };
  }

  async addToCart(userId: string, dishId: string, quantity: number, replaceCart = false) {
    const user = await this.user(userId);
    const dish = await this.repository.getDish(dishId);
    if (!dish) throw new CommerceError(404, 'Dish not found');
    if (!permittedDish(user, dish)) throw new CommerceError(422, 'Dish violates the user diet or allergen restrictions');
    const existingCart = await this.repository.getCart(userId);
    const existingLine = existingCart?.restaurantId === dish.restaurantId ? existingCart.items.find((item) => item.dishId === dish.id) : undefined;
    if ((existingLine?.quantity ?? 0) + quantity > 99) throw new CommerceError(422, 'A cart line cannot exceed 99 items');
    const restaurant = await this.repository.getRestaurant(dish.restaurantId);
    if (!restaurant) throw new CommerceError(404, 'Restaurant not found');
    if (!restaurant.isOpen) throw new CommerceError(409, 'Closed restaurants cannot take orders');
    const cart = existingCart;
    if (cart && cart.items.length > 0 && cart.restaurantId !== restaurant.id) {
      if (!replaceCart) throw new CommerceError(409, 'Your cart contains another restaurant. Confirm that you want to replace it before adding this dish.');
      await this.repository.clearCart(cart.id);
    }
    if (cart && cart.items.length === 0 && cart.restaurantId !== restaurant.id) await this.repository.clearCart(cart.id);
    const activeCart = (cart && cart.restaurantId === restaurant.id) ? cart : await this.repository.createCart(userId, restaurant.id);
    await this.repository.addCartItem(activeCart.id, dish.id, quantity, dish.price);
    return this.decorateCart(await this.repository.getCart(userId));
  }

  async clearCart(userId: string) {
    await this.user(userId);
    const cart = await this.repository.getCart(userId);
    if (cart) await this.repository.clearCart(cart.id);
    return null;
  }

  async getCart(userId: string) {
    await this.user(userId);
    return this.decorateCart(await this.repository.getCart(userId));
  }

  async setCartItemQuantity(userId: string, dishId: string, quantity: number) {
    const user = await this.user(userId);
    const cart = await this.repository.getCart(userId);
    if (!cart) throw new CommerceError(404, 'Cart not found');
    const dish = await this.repository.getDish(dishId);
    if (!dish || dish.restaurantId !== cart.restaurantId) throw new CommerceError(404, 'Dish is not in this cart restaurant');
    if (quantity > 0) {
      if (!permittedDish(user, dish)) throw new CommerceError(422, 'Dish violates the user diet or allergen restrictions');
      const restaurant = await this.repository.getRestaurant(cart.restaurantId);
      if (!restaurant || !restaurant.isOpen) throw new CommerceError(409, 'Closed restaurants cannot take orders');
    }
    const existingLine = cart.items.find((item) => item.dishId === dishId);
    if (!existingLine && quantity > 0) throw new CommerceError(404, 'Cart item not found');
    await this.repository.setCartItemQuantity(cart.id, dishId, quantity, quantity > 0 ? dish.price : undefined);
    return this.decorateCart(await this.repository.getCart(userId));
  }

  private async validateOrderCart(user: CommerceUser, cart: CartRecord) {
    const restaurant = await this.repository.getRestaurant(cart.restaurantId);
    if (!restaurant || !restaurant.isOpen) throw new CommerceError(409, 'Closed restaurants cannot take orders');
    for (const item of cart.items) {
      const dish = await this.repository.getDish(item.dishId);
      if (!dish || dish.restaurantId !== cart.restaurantId) throw new CommerceError(409, 'Cart contains an unavailable dish');
      if (!permittedDish(user, dish)) throw new CommerceError(422, 'Cart contains a dish that violates the user diet or allergen restrictions');
      if (dish.price !== item.unitPrice) throw new CommerceError(409, 'Cart item price changed; update the cart and create a new confirmation');
    }
    return restaurant;
  }

  async previewOrder(userId: string) {
    const user = await this.user(userId);
    const cart = await this.repository.getCart(userId);
    if (!cart || cart.items.length === 0) throw new CommerceError(409, 'Cart is empty');
    await this.validateOrderCart(user, cart);
    const total = cart.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const cartSnapshot = { restaurantId: cart.restaurantId, items: cart.items.map(({ dishId, quantity, unitPrice }) => ({ dishId, quantity, unitPrice })), delivery: { address: user.profile.address, lat: user.profile.lat, lng: user.profile.lng } };
    const preview = await this.repository.createOrderPreview({ userId, cartSnapshot, total, expiresAt: new Date(Date.now() + PREVIEW_TTL_MS), usedAt: null });
    return { confirmationId: preview.id, total, expiresAt: preview.expiresAt, requiresExtraConfirmation: total > 2000, user: { id: user.id } };
  }

  async placeOrder(userId: string, confirmationId: string, extraConfirmation: boolean) {
    const user = await this.user(userId);
    const preview = await this.repository.getOrderPreview(confirmationId);
    if (!preview || preview.userId !== userId) throw new CommerceError(404, 'Confirmation not found');
    const latest = await this.repository.getLatestOrderPreview(userId);
    if (!latest || latest.id !== preview.id) throw new CommerceError(409, 'Only the latest order confirmation can be used');
    if (preview.usedAt) throw new CommerceError(409, 'Confirmation has already been used');
    if (preview.expiresAt.getTime() <= Date.now()) throw new CommerceError(409, 'Confirmation has expired');
    if (preview.total > 2000 && !extraConfirmation) throw new CommerceError(428, 'Extra confirmation is required for orders above Rs 2000');
    const cart = await this.repository.getCart(userId);
    if (!cart || !sameSnapshot({ restaurantId: cart.restaurantId, items: cart.items.map(({ dishId, quantity, unitPrice }) => ({ dishId, quantity, unitPrice })), delivery: { address: user.profile.address, lat: user.profile.lat, lng: user.profile.lng } }, preview.cartSnapshot)) throw new CommerceError(409, 'Cart or delivery location changed after preview; create a new confirmation');
    await this.validateOrderCart(user, cart);
    const claimed = await this.repository.useOrderPreview(preview.id, new Date());
    if (!claimed) throw new CommerceError(409, 'Confirmation has already been used');
    const order = await this.repository.createOrder({ userId, restaurantId: cart.restaurantId, orderPreviewId: preview.id, status: 'PLACED', total: preview.total, address: user.profile.address, lat: user.profile.lat, lng: user.profile.lng, items: cart.items.map((item) => ({ id: crypto.randomUUID(), dishId: item.dishId, quantity: item.quantity, unitPrice: item.unitPrice, status: 'PLACED' })) });
    await this.repository.clearCart(cart.id);
    return publicOrder(order);
  }

  async trackOrder(userId: string, orderId: string) {
    const order = await this.repository.getOrder(userId, orderId);
    if (!order) throw new CommerceError(404, 'Order not found');
    const status = effectiveOrderStatus(order.status, order.createdAt, this.clock());
    const synced = status === order.status ? order : await this.repository.updateOrderStatus(userId, orderId, status);
    return publicOrder(synced!);
  }

  async simulateOrder(userId: string, orderId: string) {
    const order = await this.trackOrder(userId, orderId);
    const next = STATUS_FLOW[STATUS_FLOW.indexOf(order.status) + 1];
    if (!next) throw new CommerceError(409, 'Order cannot advance from its current status');
    const updated = await this.repository.updateOrderStatus(userId, orderId, next);
    return publicOrder(updated!);
  }

  async cancelOrder(userId: string, orderId: string) {
    const order = await this.trackOrder(userId, orderId);
    if (order.status === 'DELIVERED' || order.status === 'CANCELLED') throw new CommerceError(409, 'Order cannot be cancelled in its current status');
    const updated = await this.repository.updateOrderStatus(userId, orderId, 'CANCELLED');
    return publicOrder(updated!);
  }
}
