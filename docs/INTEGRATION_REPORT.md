# B-Link commerce integration report (20 Dec 2026)

Built against `BLink_Authoritative_Commerce_Handoff.md`. No migrations, no new RPCs, no Edge Function changes.

## Screens and routes added
| Surface | Routes |
|---|---|
| Commerce hub (also in Drawer, Business hub) | `/commerce` |
| Digital products (browse, detail, buy, seller drafts, private delivery file, purchases) | `/commerce/digital-products`, `/commerce/library` |
| Creator tips (also a gift button on other users' profiles) | `/commerce/tips` |
| Paid communities | `/commerce/communities` |
| Business tool subscriptions | `/commerce/business-tools` |
| Workshops | `/commerce/workshops` |
| Jobs, classifieds, sponsored competitions (tabs) | `/commerce/jobs`, `/commerce/classifieds`, `/commerce/competitions` |
| Create/edit/detail for the six listing types | `/commerce/:module/new`, `/commerce/:module/:id`, `/commerce/:module/:id/edit` |
| Sponsored campaigns, business leads | already existed; linked from the hub |

## How the rules are met
- Every payable action: feature RPC (exact argument names) -> `intent_id` -> existing `CommercePayFlow` (`commerce-pay-start`, `stk_push` / `dynamic_qr`) -> watches the intent row. "Paid" appears only when the intent is `succeeded`.
- No client prices: plan, feature and funding amounts are never shown before the server returns them.
- Listings are inserted by the owner as `draft` or `pending_review` only; featured, funded, seat and sales fields are never written.
- Private files upload to the `digital-products` bucket under `<uid>/<productId>/...` and are registered with `digital_product_set_asset`; object keys are never displayed. Downloads call `commerce-deliver-digital-product` with `{ order_id }` and accept only https links.
- Double taps are blocked (one in-flight request per action).

## Fixes to existing code
- Lead unlock handled `{ unlocked: true }` incorrectly (would open a payment with no intent); now refreshes the view.
- QR returned by `commerce-pay-start` is used immediately.
- Moderation of businesses (approve/reject) now uses `admin_moderate_commerce`; direct-write fallback removed everywhere.
- Sponsored click keys are stable per click, with one retry on the same key. Error messages for expired sessions and timeouts.
- Admin > Monetisation > Backend tab shows which contract functions are reachable.

## Backend gaps (reported, not worked around)
1. `admin_moderate_commerce` does not accept digital products, communities, workshops, jobs, classifieds or competitions. Submitted items stay `pending_review` and cannot be approved in the app.
2. No RPC to submit an existing draft for review. "Submit for review" on a new item inserts it as `pending_review`; on an existing draft it updates `status` to `pending_review`, which depends on RLS allowing it (not verified).
3. No documented tables/columns for memberships, workshop bookings, tool subscriptions or tips. After payment the app shows the confirmed payment only; there are no "my memberships / bookings / subscriptions" lists.
4. `listing_type`, `condition` and `contact_method` on classifieds have no documented allowed values; they are free text.
5. `digital_product_orders` columns are not documented. The purchases list reads `status` and `product_id` defensively and enables Download unless the status is a known not-paid one; the server still refuses unpaid orders.
6. Read column lists include `seats_sold` and `featured_until` as named in the handoff; if a column is missing the query retries with `*`.
7. Business verification, suspension and monetisation settings still use direct admin updates (no RPC exists).

## Tests
108 unit tests pass; production build succeeds; all new screens render under a mocked-backend smoke test. `src/App.test.js` fails to load (Jest cannot resolve `react-router-dom` v7) - pre-existing. **No real Safaricom payment or callback was tested**, so no payment flow is claimed as verified end to end.


---

# Growth & revenue features (21 Dec 2026)

Backend contract: `CHATGPT_GROWTH_BACKEND_HANDOFF.md` (delivered separately). Until each function is deployed the screen shows a
"coming online" state; nothing breaks. Admin > Monetisation > Backend > "Growth and revenue functions" shows what is live.

| Feature | Screens / integration points |
|---|---|
| 1. Cosmetics shop | `/shop` (frames, name styles, themes, badges, chat bubbles, story backgrounds, premium usernames). Applied on profiles (frame, name colour, badge, header theme), both sides of chats (bubbles) and the story composer (`css:` story backgrounds). |
| 2. Promote everywhere | `/promote` (posts, videos, profile, communities, products, workshops, results) + "Promote" on your own community/product/workshop pages. |
| 3. Coin gifts + withdrawals | Gift button on profiles, posts and B-Flash videos; `/gifts` earnings, threshold progress and M-Pesa withdrawal request; admin review in Growth tab. |
| 4. Brand challenges | `/challenges`, `/challenges/:id` (joins via a prefilled post), `/business/challenges` (create, submit, fund), sponsor banners on Discover and News. |
| 5. Premium perks | `/perks`, `/analytics`, `/schedule`; ad-free feed and Discover when the plan includes it. |
| 6. Business bundles | `/business/bundles`. |
| 7. Fees | `/commerce/fees`; admin Settings gained gift fee/value/minimum fields. |

Entry points: Commerce hub, Drawer (Shop, Challenges), own-profile quick actions (Shop, Gifts, Promote, Perks).

## Not included
- A visible "Promoted" label on promoted feed items (needs `is_promoted` from the backend).
- Sponsored placement inside the B-Flash player; client enforcement of longer video limits.
- Admin editors for the cosmetics/gift/package catalogs (seeded by SQL for now).

## Tests
132 unit tests pass (token validation, CSS-injection rejection, exact RPC names/arguments, validation rules); production build succeeds;
the new screens render under a mocked backend, including the "function not deployed" case. No real payment, gift, withdrawal or callback was run.
