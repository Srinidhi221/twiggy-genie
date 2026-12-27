# BUGS

## Fixed: allergen matching was exact-string only

Allergens are now normalized to a canonical set on signup, profile updates, evaluation-token creation, profile reads for legacy users, and every dish eligibility check. Case differences, plurals, and common synonyms such as `peanuts`/`groundnuts` and `soya` are handled consistently; unknown allergens return a clear validation error.

## How to use this file (for the coding agent)

- Suspected bugs must be reproduced with a failing test before fixing.
- Fix High, then Medium, then Low.
- Move passing fixes to **Fixed** with their cause and fix.
- Move false reports to **Not a bug** with the reason.
- Keep rate-limit and network failures separate from product bugs.
- Never change expected outcomes, hardcode intent answers, or commit secrets.
- Do not delete duplicate data to add constraints without approval.
- `neon-http` does not support interactive transactions.

## Open

None. The 25-intent pre/post runs were blocked entirely by Gemini connectivity and therefore produced no product failures to add here.

## Fixed

- **B01 High:** Broad confirmation matching accepted ambiguous replies. Replaced it with an exact confirmation allowlist and rejected cart-change/cancellation language.
- **B02 High:** The gate required exactly one reply. It now evaluates the latest user reply and invalidates later cart mutations or cancellations.
- **B03 High:** Older previews could be used. Placement now requires the latest preview for that user.
- **B04 High:** High-value placement trusted a model-supplied flag. The server-side web gate now requires explicit confirmation of the total for orders above Rs 2000; the API still rejects missing `extraConfirmation`.
- **B05 High:** Preview reuse was race-prone. Placement conditionally claims an unused preview before creating the order, making a second placement fail.
- **B06 High:** Placement left the cart behind. Successful placement clears the cart.
- **B07 High:** Delivery location was absent from the snapshot. Address and coordinates are stored in the preview and rechecked at placement.
- **B08 High:** Terminal simulator transitions lacked explicit regression coverage. Simulation now has no next state after DELIVERED/CANCELLED, with tests.
- **B09 Medium:** Database status updates changed only orders. Order items now receive the same status update.
- **B10 High:** Multiple carts per user were possible. Added a checked unique database index and conflict-safe cart creation.
- **B11 High:** Duplicate cart lines were possible. Added a checked composite unique index and conflict-safe quantity upsert.
- **B12 Medium:** Quantity updates retained stale prices. Current dish price is written during quantity updates and checked at preview/order time.
- **B13 Medium:** The 99-item limit was per request. Existing line quantity is included in the limit.
- **B14 Medium:** Empty carts retained their old restaurant. Empty carts are cleared/reused as no cart.
- **B15 Low:** Missing quantity updates could become 500. The service now returns 404 and treats quantity zero as a no-op.
- **B16 High:** Closed restaurants appeared in search. Search now excludes closed restaurants.
- **B17 Medium:** Search city could override the profile city. Search is constrained to the authenticated user’s city.
- **B18 Medium:** Budget was ignored by default. The profile budget is now the default price limit.
- **B19 High:** Genie lacked saved profile context. The server loads and injects authenticated profile constraints; MCP/API still enforce them.
- **B20 High:** Signup could save Bengaluru coordinates for another city. Supported city coordinates are normalized server-side.
- **B21 Medium:** Profile updates sent immutable `id` and `email` fields, which the API rejected. Profile saves now send only editable profile fields, update coordinates when the city changes, show success/errors under the profile form, and include regression coverage.
- **B29 Medium:** Sleeping API/MCP services could expose raw HTML or gateway errors. Read-only calls now show `Waking up the server, please wait...` and retry with backoff for up to 60 seconds; cart mutations and order placement are never automatically retried.
- **B22 Medium:** Cart-load failure replaced the cart with empty state. Previous cart state is preserved and an error is shown.
- **B23 Low:** Cart items fell back to generic “Dish”. Cart responses now include dish and restaurant names.
- **B24 High:** Old account UI state could survive login. Login/logout clears chat and cart UI state and uses the authenticated chat id.
- **B25 Medium:** Failed tools looked successful. Tool rendering now shows blocked/error status and details.
- **B26 Low:** Raw JSON/internal ids crowded chat. Tool output is collapsed and rendered as human-readable summaries/details.
- **B27 High:** Chat errors were generic. provider/network/rate-limit failures now map to helpful server-generated messages.
- **B28 Medium:** Ambiguous first-turn requests relied only on the model prompt to ask a clarification. The Web chat route now performs a server-side ambiguity preflight and returns exactly one clarification before any model or tool call.

## Not a bug

None.
