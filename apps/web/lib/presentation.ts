const hiddenKeys = new Set(['id', 'userId', 'restaurantId', 'dishId', 'confirmationId']);

export function redactToolOutput(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactToolOutput);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !hiddenKeys.has(key))
    .map(([key, item]) => [key, redactToolOutput(item)]));
}

export function toolSummary(name: string, state?: string, output?: unknown): string {
  if (state !== 'output-available') return 'Working…';
  if (output && typeof output === 'object' && ('isError' in output || 'blocked' in output || 'error' in output)) return `! ${name.replaceAll('_', ' ')} blocked`;
  const summaries: Record<string, string> = {
    add_to_cart: '✓ Added to cart',
    clear_cart: '✓ Cart cleared',
    set_cart_item_quantity: '✓ Cart updated',
    view_cart: '✓ Cart loaded',
    search_restaurants: '✓ Restaurants found',
    get_menu: '✓ Menu loaded',
    preview_order: '✓ Order preview ready',
    place_order: '✓ Order placed',
    track_order: '✓ Order status loaded',
    cancel_order: '✓ Order cancelled',
  };
  return summaries[name] ?? `✓ ${name.replaceAll('_', ' ')}`;
}

export function toolDetails(name: string, value: unknown): string {
  const result = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  if (typeof result.message === 'string') return result.message;
  if (typeof result.error === 'string') return result.error;
  if (name === 'search_restaurants') {
    const restaurants = Array.isArray(result.restaurants) ? result.restaurants as Array<Record<string, unknown>> : [];
    return restaurants.length ? restaurants.slice(0, 5).map((item) => `${String(item.name ?? 'Restaurant')} · ${String(item.city ?? '')}`).join(' | ') : 'No matching restaurants found.';
  }
  if (name === 'get_menu') {
    const restaurant = result.restaurant as Record<string, unknown> | undefined;
    const dishes = Array.isArray(result.dishes) ? result.dishes as Array<Record<string, unknown>> : [];
    return `${String(restaurant?.name ?? 'Restaurant')}: ${dishes.slice(0, 6).map((item) => `${String(item.name ?? 'Dish')} ₹${String(item.price ?? '')}`).join(', ') || 'No eligible dishes found.'}`;
  }
  if (name === 'preview_order') return `Total ₹${String(result.total ?? '')}${result.requiresExtraConfirmation ? ' · Extra confirmation required' : ''}`;
  if (name === 'place_order') return `Order placed successfully · Status: ${String(result.status ?? 'PLACED')}${result.total ? ` · Total ₹${String(result.total)}` : ''}`;
  if (name === 'track_order' || name === 'cancel_order') return `Status: ${String(result.status ?? 'updated')}${result.total ? ` · Total ₹${String(result.total)}` : ''}`;
  if (name === 'view_cart' || name === 'add_to_cart' || name === 'set_cart_item_quantity') {
    const cart = result.cart as Record<string, unknown> | null | undefined;
    const items = Array.isArray(cart?.items) ? cart.items.length : 0;
    return cart ? `${items} item${items === 1 ? '' : 's'} in the cart.` : 'The cart is empty.';
  }
  return 'Completed successfully.';
}
