import { Router, type Response } from 'express';
import { ZodError } from 'zod';
import { authMiddleware, type AuthenticatedRequest } from './auth.js';
import { CommerceError, CommerceService } from './commerce-service.js';
import { addCartItemSchema, placeOrderSchema, searchQuerySchema, setCartItemSchema } from './commerce-validation.js';
import type { CommerceRepository } from './commerce-types.js';
import type { UserRepository } from './types.js';

function handler(action: (req: AuthenticatedRequest) => Promise<unknown>) {
  return async (req: AuthenticatedRequest, res: Response, next: (error?: unknown) => void) => {
    try { res.json(await action(req)); } catch (error) { next(error); }
  };
}

export function commerceRouter(repository: CommerceRepository, users: UserRepository, jwtSecret: string) {
  const router = Router();
  const service = new CommerceService(repository, users);
  router.use(authMiddleware(jwtSecret, users));

  router.get('/search', handler(async (req) => service.search(req.userId!, searchQuerySchema.parse(req.query))));
  router.get('/restaurants', handler(async (req) => (await service.search(req.userId!, searchQuerySchema.parse(req.query))).restaurants));
  router.get('/dishes', handler(async (req) => (await service.search(req.userId!, searchQuerySchema.parse(req.query))).dishes));
  router.get('/restaurants/:restaurantId/menu', handler(async (req) => service.getMenu(req.userId!, String(req.params.restaurantId))));
  router.post('/cart/items', handler(async (req) => { const input = addCartItemSchema.parse(req.body); return service.addToCart(req.userId!, input.dishId, input.quantity, input.replaceCart); }));
  router.delete('/cart', handler(async (req) => service.clearCart(req.userId!)));
  router.patch('/cart/items', handler(async (req) => { const input = setCartItemSchema.parse(req.body); return service.setCartItemQuantity(req.userId!, input.dishId, input.quantity); }));
  router.get('/cart', handler(async (req) => service.getCart(req.userId!)));
  router.post('/orders/preview', handler(async (req) => service.previewOrder(req.userId!)));
  router.post('/orders', handler(async (req) => { const input = placeOrderSchema.parse(req.body); return service.placeOrder(req.userId!, input.confirmationId, input.extraConfirmation); }));
  router.get('/orders/:orderId', handler(async (req) => service.trackOrder(req.userId!, String(req.params.orderId))));
  router.post('/orders/:orderId/simulate', handler(async (req) => service.simulateOrder(req.userId!, String(req.params.orderId))));
  router.post('/orders/:orderId/cancel', handler(async (req) => service.cancelOrder(req.userId!, String(req.params.orderId))));
  return router;
}

export function commerceErrorHandler(error: unknown, _req: unknown, res: Response, next: (error?: unknown) => void) {
  if (error instanceof CommerceError) { res.status(error.status).json({ error: error.message }); return; }
  if (error instanceof ZodError) { res.status(400).json({ error: 'Invalid input', details: error.issues.map(({ path, message }) => ({ path, message })) }); return; }
  next(error);
}
