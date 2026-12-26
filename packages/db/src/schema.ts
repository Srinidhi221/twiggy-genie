import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';

export const dietEnum = pgEnum('diet', ['veg', 'jain', 'eggetarian', 'nonveg']);
export const dishVegTypeEnum = pgEnum('dish_veg_type', ['veg', 'egg', 'nonveg']);
export const orderStatusEnum = pgEnum('order_status', [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
]);

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: varchar('email', { length: 320 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  address: text('address').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  city: varchar('city', { length: 100 }).notNull(),
  diet: dietEnum('diet').notNull(),
  allergens: text('allergens').array().notNull().default(sql`ARRAY[]::text[]`),
  budget: integer('budget').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const restaurants = pgTable('restaurants', {
  id: varchar('id', { length: 20 }).primaryKey(),
  name: text('name').notNull(),
  city: varchar('city', { length: 100 }).notNull(),
  cuisine: text('cuisine').notNull(),
  description: text('description').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  rating: real('rating').notNull(),
  openHours: varchar('open_hours', { length: 100 }).notNull(),
  isOpen: boolean('is_open').notNull(),
  priceBand: integer('price_band').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const dishes = pgTable('dishes', {
  id: varchar('id', { length: 20 }).primaryKey(),
  restaurantId: varchar('restaurant_id', { length: 20 }).notNull().references(() => restaurants.id),
  name: text('name').notNull(),
  vegType: dishVegTypeEnum('veg_type').notNull(),
  jainFriendly: boolean('jain_friendly').notNull(),
  spiceLevel: integer('spice_level').notNull(),
  allergens: text('allergens').array().notNull().default(sql`ARRAY[]::text[]`),
  price: integer('price').notNull(),
  prepMinutes: integer('prep_minutes').notNull(),
  rating: real('rating').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const carts = pgTable('carts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  restaurantId: varchar('restaurant_id', { length: 20 }).references(() => restaurants.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({ userUnique: uniqueIndex('carts_user_id_unique').on(table.userId) }));

export const cartItems = pgTable('cart_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  cartId: uuid('cart_id').notNull().references(() => carts.id, { onDelete: 'cascade' }),
  dishId: varchar('dish_id', { length: 20 }).notNull().references(() => dishes.id),
  quantity: integer('quantity').notNull(),
  unitPrice: integer('unit_price').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({ dishUnique: uniqueIndex('cart_items_cart_id_dish_id_unique').on(table.cartId, table.dishId) }));

export const orderPreviews = pgTable('order_previews', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  cartSnapshot: jsonb('cart_snapshot').notNull(),
  total: integer('total').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  restaurantId: varchar('restaurant_id', { length: 20 }).references(() => restaurants.id),
  orderPreviewId: uuid('order_preview_id').references(() => orderPreviews.id),
  status: orderStatusEnum('status').notNull().default('PLACED'),
  total: integer('total').notNull(),
  address: text('address').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const orderItems = pgTable('order_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  dishId: varchar('dish_id', { length: 20 }).notNull().references(() => dishes.id),
  quantity: integer('quantity').notNull(),
  unitPrice: integer('unit_price').notNull(),
  status: orderStatusEnum('status').notNull().default('PLACED'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const restaurantRelations = relations(restaurants, ({ many }) => ({ dishes: many(dishes), carts: many(carts), orders: many(orders) }));
export const dishRelations = relations(dishes, ({ one, many }) => ({ restaurant: one(restaurants, { fields: [dishes.restaurantId], references: [restaurants.id] }), cartItems: many(cartItems), orderItems: many(orderItems) }));
export const userRelations = relations(users, ({ many }) => ({ carts: many(carts), orderPreviews: many(orderPreviews), orders: many(orders) }));
export const cartRelations = relations(carts, ({ one, many }) => ({ user: one(users, { fields: [carts.userId], references: [users.id] }), restaurant: one(restaurants, { fields: [carts.restaurantId], references: [restaurants.id] }), items: many(cartItems) }));
export const cartItemRelations = relations(cartItems, ({ one }) => ({ cart: one(carts, { fields: [cartItems.cartId], references: [carts.id] }), dish: one(dishes, { fields: [cartItems.dishId], references: [dishes.id] }) }));
export const orderPreviewRelations = relations(orderPreviews, ({ one, many }) => ({ user: one(users, { fields: [orderPreviews.userId], references: [users.id] }), orders: many(orders) }));
export const orderRelations = relations(orders, ({ one, many }) => ({ user: one(users, { fields: [orders.userId], references: [users.id] }), restaurant: one(restaurants, { fields: [orders.restaurantId], references: [restaurants.id] }), preview: one(orderPreviews, { fields: [orders.orderPreviewId], references: [orderPreviews.id] }), items: many(orderItems) }));
export const orderItemRelations = relations(orderItems, ({ one }) => ({ order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }), dish: one(dishes, { fields: [orderItems.dishId], references: [dishes.id] }) }));
