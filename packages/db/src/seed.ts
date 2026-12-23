import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from 'dotenv';
import { sql as drizzleSql } from 'drizzle-orm';
import { db } from './db.js';
import { dishes, restaurants } from './schema.js';

config({ path: path.resolve(process.cwd(), '../../.env') });

type RestaurantSeed = typeof restaurants.$inferInsert;
type DishSeed = typeof dishes.$inferInsert;

const dataDir = path.resolve(process.cwd(), '../../data/twiggy_genie_v1');
const restaurantsData = JSON.parse(await readFile(path.join(dataDir, 'restaurants.json'), 'utf8')) as Array<Record<string, unknown>>;
const dishesData = JSON.parse(await readFile(path.join(dataDir, 'dishes.json'), 'utf8')) as Array<Record<string, unknown>>;

const restaurantRows: RestaurantSeed[] = restaurantsData.map((row) => ({
  id: String(row.id),
  name: String(row.name),
  city: String(row.city),
  cuisine: String(row.cuisine),
  description: String(row.description),
  lat: Number(row.lat),
  lng: Number(row.lng),
  rating: Number(row.rating),
  openHours: String(row.open_hours),
  isOpen: Boolean(row.is_open),
  priceBand: Number(row.price_band),
}));

const dishRows: DishSeed[] = dishesData.map((row) => ({
  id: String(row.id),
  restaurantId: String(row.restaurant_id),
  name: String(row.name),
  vegType: String(row.veg_type) as 'veg' | 'egg' | 'nonveg',
  jainFriendly: Boolean(row.jain_friendly),
  spiceLevel: Number(row.spice_level),
  allergens: Array.isArray(row.allergens) ? row.allergens.map(String) : [],
  price: Number(row.price),
  prepMinutes: Number(row.prep_minutes),
  rating: Number(row.rating),
}));

await (async () => {
  const tx = db;
  for (const chunk of chunkRows(restaurantRows, 100)) {
    await tx.insert(restaurants).values(chunk).onConflictDoUpdate({
      target: restaurants.id,
      set: {
        name: drizzleSql`excluded.name`,
        city: drizzleSql`excluded.city`,
        cuisine: drizzleSql`excluded.cuisine`,
        description: drizzleSql`excluded.description`,
        lat: drizzleSql`excluded.lat`,
        lng: drizzleSql`excluded.lng`,
        rating: drizzleSql`excluded.rating`,
        openHours: drizzleSql`excluded.open_hours`,
        isOpen: drizzleSql`excluded.is_open`,
        priceBand: drizzleSql`excluded.price_band`,
      },
    });
  }
  for (const chunk of chunkRows(dishRows, 250)) {
    await tx.insert(dishes).values(chunk).onConflictDoUpdate({
      target: dishes.id,
      set: {
        restaurantId: drizzleSql`excluded.restaurant_id`,
        name: drizzleSql`excluded.name`,
        vegType: drizzleSql`excluded.veg_type`,
        jainFriendly: drizzleSql`excluded.jain_friendly`,
        spiceLevel: drizzleSql`excluded.spice_level`,
        allergens: drizzleSql`excluded.allergens`,
        price: drizzleSql`excluded.price`,
        prepMinutes: drizzleSql`excluded.prep_minutes`,
        rating: drizzleSql`excluded.rating`,
      },
    });
  }
})();

console.log(`Seed complete: ${restaurantRows.length} restaurants, ${dishRows.length} dishes.`);

function* chunkRows<T>(rows: T[], size: number): Generator<T[]> {
  for (let index = 0; index < rows.length; index += size) yield rows.slice(index, index + size);
}
