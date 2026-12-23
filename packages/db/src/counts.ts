import path from 'node:path';
import { config } from 'dotenv';
import { sql } from 'drizzle-orm';
import { db } from './db.js';

config({ path: path.resolve(process.cwd(), '../../.env') });

const result = await db.execute(sql`
  select
    (select count(*)::int from restaurants) as restaurants,
    (select count(*)::int from dishes) as dishes,
    (select count(*)::int from users) as users,
    (select count(*)::int from carts) as carts,
    (select count(*)::int from cart_items) as cart_items,
    (select count(*)::int from order_previews) as order_previews,
    (select count(*)::int from orders) as orders,
    (select count(*)::int from order_items) as order_items
`);

console.log(JSON.stringify(result.rows[0]));
