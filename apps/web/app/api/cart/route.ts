import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { retryReadOnlyMcpTool } from '../../../lib/server';

export async function GET() {
  const token = (await cookies()).get('twiggy_token')?.value;
  if (!token) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  try {
    const result = await retryReadOnlyMcpTool<{ cart: { restaurantId: string; items: Array<{ dishId: string }> } | null }>(token, 'view_cart');
    if (!result.cart) return NextResponse.json(result);
    const menu = await retryReadOnlyMcpTool<{ restaurant: { name: string }; dishes: Array<{ id: string; name: string }> }>(token, 'get_menu', { restaurantId: result.cart.restaurantId });
    const names = new Map(menu.dishes.map((dish) => [dish.id, dish.name]));
    return NextResponse.json({ cart: { ...result.cart, restaurantName: menu.restaurant.name, items: result.cart.items.map((item) => ({ ...item, dishName: names.get(item.dishId) ?? 'Dish' })) } });
  }
  catch (error) { return NextResponse.json({ error: error instanceof Error && error.message === 'Waking up the server, please wait...' ? error.message : 'Waking up the server, please wait...' }, { status: 502 }); }
}
