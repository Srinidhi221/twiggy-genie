# BUGS

## How to use this file (for the coding agent)

- These are suspected bugs. Reproduce each with a failing test before fixing it.
- Fix in this order: High, Medium, Low.
- After a fix passes its tests, move the entry to **Fixed** with the cause and the fix.
- If it is not a real bug, move it to **Not a bug** with the reason.
- Add new failures from the intent runs under **Open**. Do not add duplicates.
- Never change expected outcomes, hardcode answers for intents, or commit secrets.
- Before adding unique constraints, check for duplicate rows. Ask before deleting data.
- Transaction fixes need a driver with interactive transactions (`neon-http` does not support them).

## Open

### Confirmation and safety

- [ ] **B01 (High) "Yes" authorizes other requests.** Expected: only a clear confirmation with no cart change can place. Actual: ambiguous replies could pass the web gate. Likely cause: broad confirmation regex.
- [ ] **B02 (High) Any extra reply kills the preview.** Expected: latest clear acceptance can place when cart is unchanged; later cancellation/change invalidates it. Actual: the old gate required exactly one reply. Likely cause: reply-count check.
- [ ] **B03 (High) One "yes" can place two previews.** Expected: only the latest unused preview can be placed. Actual: older confirmations were not explicitly rejected. Likely cause: no latest-preview check.
- [ ] **B04 (High) The model can pass the Rs 2000 check itself.** Expected: server rejects absent extra confirmation. Actual: model-controlled flag reaches the server. Likely cause: model tool argument is trusted without a separate user gate.
- [ ] **B05 (High) The same preview can be placed twice.** Expected: one unused confirmation produces at most one order. Actual: preview claim and order creation are separate operations. Likely cause: no atomic claim/order transaction with neon-http.
- [ ] **B06 (High) The cart stays after placing an order.** Expected: cart is empty after placement. Actual: cart was not cleared by the service. Likely cause: missing cleanup.
- [ ] **B07 (High) Preview does not cover delivery address.** Expected: changed address or coordinates invalidate preview. Actual: snapshot contained only cart contents. Likely cause: incomplete snapshot.

### Orders/cart

- [ ] **B08 (High) Cancelled order can return to PLACED.** Expected: terminal orders cannot advance. Actual: requires regression coverage. Likely cause: simulator transition guard was implicit.
- [ ] **B09 (Medium) Item status stays PLACED.** Expected: order and item statuses advance together. Actual: database update changed only orders. Likely cause: missing order_items update.
- [ ] **B10 (High) Users can have several carts.** Expected: one cart per user. Actual: database had no unique user constraint. Likely cause: missing unique index.
- [ ] **B11 (High) Dish can appear twice.** Expected: one line per cart/dish. Actual: database had no unique composite constraint. Likely cause: missing unique index/upsert.
- [ ] **B12 (Medium) Changed price never refreshed.** Expected: quantity changes use current dish price. Actual: set-quantity retained the old unit price. Likely cause: repository did not update unit price.
- [ ] **B13 (Medium) 99 limit per request not per line.** Expected: accumulated line quantity cannot exceed 99. Actual: only request quantity was validated. Likely cause: no existing-line check.
- [ ] **B14 (Medium) Empty cart blocks other restaurants.** Expected: empty cart behaves as no cart. Actual: restaurant id remained authoritative after last item removal. Likely cause: empty-cart handling.
- [ ] **B15 (Low) Set quantity missing item 500.** Expected: missing item returns 404; quantity zero is a no-op. Actual: repository error could become 500. Likely cause: missing service-level existence check.

### Search/profile

- [ ] **B16 (High) Closed restaurants offered.** Expected: closed restaurants are excluded from search. Actual: search returned them. Likely cause: missing open-status filter.
- [ ] **B17 (Medium) Users can order another city.** Expected: search/checkout stay in profile city. Actual: explicit city query could override profile city. Likely cause: request filter trusted.
- [ ] **B18 (Medium) Profile budget ignored.** Expected: budget is the default price limit; explicit request may override. Actual: absent price filter had no limit. Likely cause: no default budget.
- [ ] **B19 (High) Assistant does not see saved profile.** Expected: agent receives profile context and server enforces it. Actual: agent prompt lacked saved profile context. Likely cause: web chat did not load profile context.
- [ ] **B20 (High) Signup saves Bengaluru coordinates every city.** Expected: supported city gets its own default coordinates. Actual: web sent Bengaluru defaults for every city. Likely cause: server trusted client coordinates.
- [ ] **B21 (Medium) Profile save 400.** Expected: allowed profile fields including coordinates save. Actual: requires regression coverage. Likely cause: client/server shape mismatch.

### Web

- [ ] **B22 (Medium) Failed cart load looks empty.** Expected: keep prior cart and show an error. Actual: refresh replaced cart with null. Likely cause: catch handler cleared state.
- [ ] **B23 (Low) Ineligible dishes labelled Dish.** Expected: cart resolves dish names directly. Actual: unresolved ids fell back to “Dish”. Likely cause: name lookup dependency.
- [ ] **B24 (High) Previous account cart/chat can appear after login.** Expected: new account starts with its own cart and chat. Actual: old client state could survive account change. Likely cause: state not remounted/cleared on identity change.
- [ ] **B25 (Medium) Tool status wrong.** Expected: failed/blocked actions show failure; “Order placed” only follows an order result. Actual: status presentation needs regression coverage. Likely cause: output state was treated as success.
- [ ] **B26 (Low) Raw JSON/internal ids crowd chat.** Expected: collapsed human-readable tool lines with names. Actual: raw tool payloads were displayed. Likely cause: direct JSON rendering.
- [ ] **B27 (High) Chat “An error occurred”.** Expected: helpful rate-limit/network message. Actual: generic error was shown. Likely cause: provider/MCP errors were not mapped consistently.

## Fixed

## Not a bug
