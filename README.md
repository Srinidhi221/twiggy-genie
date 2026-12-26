# twiggy-genie

## Intent evaluation

The evaluator is `evals/run-intents.mjs`. It creates a fresh user per intent and sends each request through the real web Genie route, Gemini provider, MCP tools, and API.

The pre-fix run attempted 25 intents and the final post-fix run attempted all 40. Both runs had 0 product results because Gemini returned `Genie could not complete that request` after the provider logged `Cannot connect to API` retries. These are recorded as infrastructure failures, not application bugs, so task success, constraint violations, tool-call averages, and latency are not meaningful for either run. The stream now exposes input/output token counts and calculates estimated cost when `LLM_INPUT_COST_PER_MILLION` and `LLM_OUTPUT_COST_PER_MILLION` are configured; no cost is invented when those rates are absent.

| Run | Intents | Product results | Task success | Constraint violations | Avg tool calls | Avg latency | Cost | Infrastructure errors |
|---|---:|---:|---:|---:|---:|---:|---|---:|
| Before fixes | 25 | 0 | 0 | 0 | 0 | N/A | N/A | 25 |
| After fixes | 40 | 0 | 0 | 0 | 0 | N/A | N/A | 40 |
