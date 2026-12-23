CREATE TYPE "public"."diet" AS ENUM('veg', 'jain', 'eggetarian', 'nonveg');
--> statement-breakpoint
CREATE TYPE "public"."dish_veg_type" AS ENUM('veg', 'egg', 'nonveg');
--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED');
--> statement-breakpoint

CREATE TABLE "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" varchar(320) NOT NULL UNIQUE,
  "password_hash" text NOT NULL,
  "address" text NOT NULL,
  "lat" double precision NOT NULL,
  "lng" double precision NOT NULL,
  "city" varchar(100) NOT NULL,
  "diet" "diet" NOT NULL,
  "allergens" text[] NOT NULL DEFAULT ARRAY[]::text[],
  "budget" integer NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE TABLE "restaurants" (
  "id" varchar(20) PRIMARY KEY,
  "name" text NOT NULL,
  "city" varchar(100) NOT NULL,
  "cuisine" text NOT NULL,
  "description" text NOT NULL,
  "lat" double precision NOT NULL,
  "lng" double precision NOT NULL,
  "rating" real NOT NULL,
  "open_hours" varchar(100) NOT NULL,
  "is_open" boolean NOT NULL,
  "price_band" integer NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE TABLE "dishes" (
  "id" varchar(20) PRIMARY KEY,
  "restaurant_id" varchar(20) NOT NULL REFERENCES "restaurants"("id"),
  "name" text NOT NULL,
  "veg_type" "dish_veg_type" NOT NULL,
  "jain_friendly" boolean NOT NULL,
  "spice_level" integer NOT NULL,
  "allergens" text[] NOT NULL DEFAULT ARRAY[]::text[],
  "price" integer NOT NULL,
  "prep_minutes" integer NOT NULL,
  "rating" real NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE TABLE "carts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "restaurant_id" varchar(20) REFERENCES "restaurants"("id"),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE TABLE "cart_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "cart_id" uuid NOT NULL REFERENCES "carts"("id") ON DELETE CASCADE,
  "dish_id" varchar(20) NOT NULL REFERENCES "dishes"("id"),
  "quantity" integer NOT NULL,
  "unit_price" integer NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE TABLE "order_previews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "cart_snapshot" jsonb NOT NULL,
  "total" integer NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "used_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE TABLE "orders" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "restaurant_id" varchar(20) REFERENCES "restaurants"("id"),
  "order_preview_id" uuid REFERENCES "order_previews"("id"),
  "status" "order_status" NOT NULL DEFAULT 'PLACED',
  "total" integer NOT NULL,
  "address" text NOT NULL,
  "lat" double precision NOT NULL,
  "lng" double precision NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE TABLE "order_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "dish_id" varchar(20) NOT NULL REFERENCES "dishes"("id"),
  "quantity" integer NOT NULL,
  "unit_price" integer NOT NULL,
  "status" "order_status" NOT NULL DEFAULT 'PLACED',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
