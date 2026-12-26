import { z } from 'zod';
import { ORDER_STATUSES } from './commerce-types.js';

export const searchQuerySchema = z.object({
  city: z.string().trim().min(2).max(100).optional(),
  cuisine: z.string().trim().min(2).max(100).optional(),
  vegType: z.enum(['veg', 'egg', 'nonveg']).optional(),
  price: z.coerce.number().int().positive().max(1_000_000).optional(),
  rating: z.coerce.number().min(0).max(5).optional(),
  maxEta: z.coerce.number().int().nonnegative().max(24 * 60).optional(),
}).strict();

export const addCartItemSchema = z.object({
  dishId: z.string().trim().min(1).max(20),
  quantity: z.number().int().positive().max(99),
  replaceCart: z.boolean().optional().default(false),
}).strict();

export const setCartItemSchema = z.object({
  dishId: z.string().trim().min(1).max(20),
  quantity: z.number().int().nonnegative().max(99),
}).strict();

export const placeOrderSchema = z.object({
  confirmationId: z.string().uuid(),
  extraConfirmation: z.boolean().optional().default(false),
}).strict();

export const orderStatusSchema = z.enum(ORDER_STATUSES);
