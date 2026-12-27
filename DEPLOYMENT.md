# Deployment

The API and MCP services are deployed as separate Render Web Services. The Next.js app is deployed as a Vercel project with root directory `apps/web`.

## Render API service

- Root directory: leave blank (repository root; the service needs `packages/db`)
- Build command: `cd packages/db && npm install --include=dev && npm run build && cd ../../apps/api && npm install --include=dev && npm run build`
- Start command: `cd apps/api && npm start`
- Health check path: `/health`
- Environment variables: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`
- Render supplies `PORT`; the API binds to it automatically.

## Render MCP service

- Root directory: leave blank (repository root; the service needs `packages/db`)
- Build command: `cd packages/db && npm install --include=dev && npm run build && cd ../../apps/mcp && npm install --include=dev && npm run build`
- Start command: `cd apps/mcp && npm start`
- Health check path: `/health`
- Environment variables: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`
- Render supplies `PORT`; MCP now prefers it and keeps `MCP_PORT` as a local fallback.

Set `CORS_ORIGIN` on both services to the exact Vercel origin, for example `https://your-genie.vercel.app`. Add comma-separated origins only when you intentionally support more than one web origin.

## Vercel web project

- Root directory: `apps/web`
- Framework preset: `Next.js`
- Build command: `npm run build`
- Output directory: leave default
- Environment variables: `API_BASE_URL=https://your-api.onrender.com`, `MCP_BASE_URL=https://your-mcp.onrender.com`, `LLM_API_KEY`

The API's public eval endpoint is `POST https://your-api.onrender.com/api/eval/token`. The MCP endpoint is `https://your-mcp.onrender.com/mcp` and requires `Authorization: Bearer <JWT>` on every request.

Never put `DATABASE_URL`, `JWT_SECRET`, or `LLM_API_KEY` in committed files or `NEXT_PUBLIC_*` variables.
