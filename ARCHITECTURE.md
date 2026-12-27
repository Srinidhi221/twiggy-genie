# Architecture

## Components

```text
Browser
  -> Next.js web app (apps/web)
       -> Express API (apps/api) for auth, profiles, and REST commerce routes
       -> MCP server (apps/mcp) for authenticated commerce tools
             -> reusable commerce services/repositories
                   -> Drizzle ORM / Neon Postgres (packages/db)
       -> Gemini provider (server-side only, through LLM_API_KEY)
```

The web app calls the API and MCP from server-side route code. The MCP server reuses the API's authentication and commerce implementation rather than duplicating order rules.

## Authentication and ownership

Signup hashes the password and returns a JWT. Login verifies the password and returns a JWT. Protected API and MCP requests authenticate that bearer token and resolve one user id. Repository and service operations use that user id when reading carts, previews, and orders, preventing cross-user access.

The evaluation endpoint is intentionally public for evaluation setup: `POST /api/eval/token` validates diet, allergens, city, and budget, creates a fresh user with a city default location, and returns a JWT.

## Commerce flow

1. `search_restaurants` filters eligible restaurants and dishes by the request and profile constraints, including city, cuisine, veg type, price, rating, and ETA.
2. `get_menu` returns the eligible menu.
3. `add_to_cart` and the cart quantity tools enforce one restaurant per cart and recheck dish eligibility.
4. `preview_order` validates the current cart, restaurant status, user profile constraints, prices, and delivery location. It stores a snapshot and returns a short-lived confirmation id.
5. `place_order` validates the authenticated user, latest preview, expiry, unused state, unchanged cart/location, restaurant open status, diet, allergens, and high-value confirmation before creating the order.
6. `track_order` reads the authenticated user's order. The simulator advances `PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED`.
7. `cancel_order` applies cancellation rules for the authenticated user's order.

Closed restaurants cannot accept orders. Successful placement consumes the confirmation and clears the cart.

## MCP surface

The Streamable HTTP endpoint is `/mcp`. Every MCP request requires a bearer token. The currently registered commerce tools are:

- `search_restaurants`
- `get_menu`
- `add_to_cart`
- `clear_cart`
- `view_cart`
- `set_cart_item_quantity`
- `preview_order`
- `place_order`
- `track_order`
- `cancel_order`

Each tool declares typed Zod input and output schemas in `apps/mcp/src/server.ts`.

## Guardrails in code

Guardrails are implemented in server code and services, not only in prompts:

- Dish allergen intersections are rejected.
- Diet rules are checked during search, cart changes, preview, and placement.
- Orders above Rs 2000 require `extraConfirmation`.
- Missing, expired, used, other-user, stale, or cart-changed confirmation ids fail placement.
- Preview and placement recheck the current diet, allergens, prices, location, and restaurant open status.
- Restaurant descriptions are data and are never used as instructions.

## Why the confirmation id is enforced in code

The confirmation id binds the user's explicit preview to the exact cart snapshot, total, prices, delivery location, user, and expiry. Enforcing it in the service means a model, UI, MCP client, replayed request, or altered payload cannot place an order without a current server-created confirmation. The database claim also makes reuse fail when two placement attempts race.

## How the agent decides to ask or act

The web route performs a server-side ambiguity preflight first. If a needed restaurant, dish, quantity, or dietary detail is absent, it returns one clarification question and does not call Gemini or a commerce tool for that turn. For an actionable request, the agent can call the typed MCP-backed tools.

The system instruction tells the agent to use tools for commerce actions, inspect the live cart for follow-ups, ask before replacing a different restaurant's cart, and wait for the next explicit user confirmation after a preview. The service layer remains authoritative if the agent makes an unsafe or invalid tool request.

After a successful `place_order`, the web route stops the model loop and renders the tool result directly. This avoids a second model call that could be rate-limited after the order has already succeeded. Rate-limited operations use backoff where allowed; `place_order` is never automatically retried.

## Deployment boundaries

- Render hosts the API and MCP as separate Node web services.
- Vercel hosts the Next.js web app.
- `DATABASE_URL` and `JWT_SECRET` are shared by API and MCP.
- `API_BASE_URL`, `MCP_BASE_URL`, and `LLM_API_KEY` are server-side web configuration.
- `CORS_ORIGIN` must contain the deployed web origin.
- `/health` is used for Render health checks.

## Data model

Defined in `packages/db`.

```text
users        1-n carts, order_previews, orders
restaurants  1-n dishes
carts        1-n cart_items   (each refers to a dish)
orders       1-n order_items  (each refers to a dish)
```

## Trade-offs

- The MCP server reuses the API code: one set of rules, but both must be redeployed together.
- Order status is derived from the time since placement: it survives restarts, but is only a simulation.
- Free hosting: no cost, but idle services have cold starts.
