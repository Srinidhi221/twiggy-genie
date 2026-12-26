import { createMcpApp } from './http.js';

const port = Number(process.env.PORT ?? process.env.MCP_PORT ?? 3001);
createMcpApp().listen(port, () => console.log(`Twiggy Genie MCP server listening on http://localhost:${port}/mcp`));
