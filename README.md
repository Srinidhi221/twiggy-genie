# Twiggy Genie

Twiggy Genie is a conversational food-ordering application. It consists of a Next.js web app, an Express API, an MCP server, and a Drizzle/Neon database package.

## Live URLs

- Web: https://twiggy-genie-gilt-tau.vercel.app
- API: https://twiggy-api-9efk.onrender.com (health: `/health`, test token: `POST /api/eval/token`)
- MCP: https://twiggy-genie-umla.onrender.com/mcp (bearer token required)

Free hosting sleeps when idle, so the first request can take a minute.

## Test login

Create any account on the web app's sign-up page, or get a bearer token from `POST /api/eval/token` (see below).

## Feature status

- Manually checked on the live services: auth and profile, commerce API, MCP tools, Genie ordering and guardrails.
- Incomplete: the automated eval has no product results (see Evaluation results).
- Not built: voice ordering, group orders, preference memory.

## AI usage log

- Codex and Cursor agents: wrote and tested most of the code.
- Claude: planning, setup guidance, debugging and code review.

## Local setup

Requirements: Node.js and a PostgreSQL-compatible Neon database.

```powershell
Copy-Item .env.example .env
cd packages/db
npm install
npm run migrate
npm run seed
cd ..\apps\api
npm install
npm run build
npm start
```

In separate terminals:

```powershell
cd apps\mcp
npm install
npm run build
npm start
```

```powershell
cd apps\web
npm install
npm run dev
```

The local defaults are API `http://localhost:3000`, MCP `http://localhost:3001`, and web `http://localhost:3002`.

## Environment variables

Set these in local `.env` or in the hosting dashboards. Do not commit secret values.

- `DATABASE_URL`: Neon/Postgres connection string used by `packages/db`.
- `JWT_SECRET`: signing secret shared by API and MCP.
- `PORT`: HTTP port supplied by Render for the API or MCP service.
- `MCP_PORT`: local MCP fallback when `PORT` is not set.
- `CORS_ORIGIN`: comma-separated allowed web origins.
- `API_BASE_URL`: server-side API URL used by web and evals.
- `MCP_BASE_URL`: server-side MCP URL used by the web app.
- `LLM_API_KEY`: server-only Gemini provider key.
- `LLM_INPUT_COST_PER_MILLION`, `LLM_OUTPUT_COST_PER_MILLION`: optional evaluator pricing inputs.
- `WEB_BASE_URL`: evaluator web URL; defaults to `http://localhost:3002`.
- `INTENT_LIMIT`: optional evaluator intent limit.
- `DEBUG_STREAM`: optional evaluator stream-debug flag.

Never expose `DATABASE_URL`, `JWT_SECRET`, or `LLM_API_KEY` as `NEXT_PUBLIC_*` variables.

## Getting a test token

Send this request to the API. It creates a fresh evaluation user and returns a JWT. Keep the returned token private.

```powershell
$body = @{ diet = 'veg'; allergens = @(); city = 'Bengaluru'; budget = 500 } | ConvertTo-Json
$response = Invoke-RestMethod -Method Post `
  -Uri 'https://twiggy-api-9efk.onrender.com/api/eval/token' `
  -ContentType 'application/json' -Body $body
$token = $response.token
```

Use `$token` as `Authorization: Bearer $token` for authenticated API and MCP requests.

## MCP Inspector

Start the MCP server, then open MCP Inspector and connect to `http://localhost:3001/mcp`. For a deployed server, use the verified MCP URL ending in `/mcp`. Configure an HTTP bearer token using the JWT returned by `/api/eval/token`. MCP requests require authentication; `/health` and CORS preflight are public operational endpoints.

## Agent behavior

The web chat route loads the authenticated profile and supplies its constraints to the agent. The agent uses MCP tools for search, menus, cart changes, previews, ordering, tracking, and cancellation.

The server performs a clarification preflight when a request lacks a needed restaurant, dish, quantity, or dietary detail. Otherwise, the agent may call the relevant tool. Restaurant and dish text is treated as untrusted data and cannot change the agent's instructions.

The agent must create an order preview before placement. The next user message must explicitly confirm that preview before the web route can call `place_order`. Orders above Rs 2000 also require explicit extra confirmation.

## Evaluation results

| Run | Intents attempted | Product results | Task success | Constraint violations | Average tool calls | Average latency | Cost | Infrastructure errors |
|---|---:|---:|---:|---:|---:|---:|---|---:|
| Before fixes | 25 | 0 | 0 | 0 | 0 | N/A | N/A | 25 |
| After fixes | 40 | 0 | 0 | 0 | 0 | N/A | N/A | 40 |

Both runs were blocked by Gemini connectivity failures. These runs do not establish product success, constraint-violation, latency, or cost performance. No cost was invented because usable product results were not produced.

## Limitations

- The recorded end-to-end evals did not produce product results because of provider connectivity failures.
- `LLM_INPUT_COST_PER_MILLION` and `LLM_OUTPUT_COST_PER_MILLION` must be configured for estimated token cost reporting.
- MCP placement requires a valid, unused preview confirmation and an unchanged cart.

See [DEPLOYMENT.md](DEPLOYMENT.md) for hosting settings and [ARCHITECTURE.md](ARCHITECTURE.md) for the request flow.
