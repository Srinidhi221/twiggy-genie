import type { Profile } from './types.js';

export type RestaurantRecord = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
};

export type DishRecord = {
  id: string;
  restaurantId: string;
  name: string;
  vegType: 'veg' | 'egg' | 'nonveg';
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  price: number;
  prepMinutes: number;
  rating: number;
};

export type CartItemRecord = {
  id: string;
  dishId: string;
  quantity: number;
  unitPrice: number;
  dishName?: string;
};

export type CartRecord = {
  id: string;
  userId: string;
  restaurantId: string;
  restaurantName?: string;
  items: CartItemRecord[];
};

export type OrderPreviewRecord = {
  id: string;
  userId: string;
  cartSnapshot: CartSnapshot;
  total: number;
  expiresAt: Date;
  usedAt: Date | null;
};

export type CartSnapshot = {
  restaurantId: string;
  items: Array<{ dishId: string; quantity: number; unitPrice: number }>;
  delivery: { address: string; lat: number; lng: number };
};

export const ORDER_STATUSES = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type OrderItemRecord = {
  id: string;
  dishId: string;
  quantity: number;
  unitPrice: number;
  status: OrderStatus;
};

export type OrderRecord = {
  id: string;
  userId: string;
  restaurantId: string;
  status: OrderStatus;
  total: number;
  address: string;
  lat: number;
  lng: number;
  items: OrderItemRecord[];
  createdAt?: Date;
};

export type CommerceRepository = {
  listRestaurants(): Promise<RestaurantRecord[]>;
  listDishes(): Promise<DishRecord[]>;
  getRestaurant(id: string): Promise<RestaurantRecord | null>;
  getDish(id: string): Promise<DishRecord | null>;
  getCart(userId: string): Promise<CartRecord | null>;
  createCart(userId: string, restaurantId: string): Promise<CartRecord>;
  clearCart(cartId: string): Promise<void>;
  addCartItem(cartId: string, dishId: string, quantity: number, unitPrice: number): Promise<void>;
  setCartItemQuantity(cartId: string, dishId: string, quantity: number, unitPrice?: number): Promise<void>;
  getOrderPreview(id: string): Promise<OrderPreviewRecord | null>;
  getLatestOrderPreview(userId: string): Promise<OrderPreviewRecord | null>;
  createOrderPreview(input: Omit<OrderPreviewRecord, 'id'>): Promise<OrderPreviewRecord>;
  useOrderPreview(id: string, usedAt: Date): Promise<boolean>;
  createOrder(input: Omit<OrderRecord, 'id' | 'items'> & { orderPreviewId?: string; items: OrderItemRecord[] }): Promise<OrderRecord>;
  getOrder(userId: string, orderId: string): Promise<OrderRecord | null>;
  updateOrderStatus(userId: string, orderId: string, status: OrderStatus): Promise<OrderRecord | null>;
};

export type CommerceUser = { id: string; profile: Profile };
