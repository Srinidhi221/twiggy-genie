CREATE UNIQUE INDEX IF NOT EXISTS "carts_user_id_unique" ON "carts" ("user_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "cart_items_cart_id_dish_id_unique" ON "cart_items" ("cart_id", "dish_id");
