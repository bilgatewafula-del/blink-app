# B-Link revenue modules — backend contract, Stage 2
(For ChatGPT. Same ground rules as Stage 1: server-side amounts, `auth.uid()` + `_role_rank(_my_role())>=3` for admins, SECURITY DEFINER + `search_path=public`, revoke from public/anon, `_rate_limit` for abuse, whole-shilling KES, `P0001` user-safe messages, never touch `payments`/legacy Daraja/Tuma.)
Everything below is called by name from `src/lib/marketApi.js`. Missing functions degrade gracefully in the app.

## 0. Money rules shared by all modules
* Fee is carved out of the subtotal (matches `service_orders` CHECK `subtotal = platform_fee + seller_amount`): `platform_fee = round(subtotal × rate/100)` (whole KES), `seller = subtotal − platform_fee`. Snapshot the rate used on the row/ledger metadata.
* Every payable thing creates a `commerce_payment_intents` row (module = `service_order | ticket_order | brand_campaign | sponsored_campaign | business_lead`, `order_id` = the order/campaign/lead id). Activation only after verified payment (Stage 1 §2.4).
* On verified payment, in ONE transaction: ledger (`customer_payment`, `platform_revenue`, `seller_payable`) + `commission_entries` (idempotency key `<module>:<order_id>:<receipt>`), order → `paid`, notifications. Seller funds become `payable` only when the order is `completed`. Reversals = compensating rows, never UPDATE/DELETE.

## 1. Services marketplace
| function | args | returns / rules |
|---|---|---|
| `commerce_create_service_order` | `p_listing_id uuid, p_quantity int, p_description text` | `{order_id, intent_id, amount}`. Listing must be `active` and its business approved+published; reject `pricing_model='quote'` / null price; buyer ≠ seller; qty 1–99; amount = price × qty from DB; fee from `commission.service_order_pct`; creates `service_orders(status='awaiting_payment')`, intent (`created`), event `created`. Reuse an existing open intent for an identical pending order; rate-limit. |
| `service_order_action` | `p_order_id uuid, p_action text, p_note text` | actions & allowed transitions (caller role checked server-side): `cancel` buyer, `awaiting_payment→cancelled` (also cancels the open intent); `accept` seller `paid→accepted`; `start` seller `accepted→in_progress`; `deliver` seller, stays `in_progress` + event `delivered`; `complete` buyer, `in_progress→completed` only after `delivered` (releases seller funds to `payable`, writes ledger/commission, event `completed`). Every call appends `service_order_events`, notifies the other party, returns void. Illegal transition → `P0001`. |
| `seller_balance` | — | `{available, pending, paid, currency}` for `auth.uid()` from commission_entries/ledger (`payable` minus open settlements = available; paid orders not yet completed = pending). |
| `seller_request_settlement` | `p_amount numeric` | creates `seller_settlements(status='pending')` if `p_amount ≤ available`, whole KES, no other open request beyond available. **No automatic payout.** |
| dispute handling | direct INSERT into `commerce_disputes` (already allowed) | add BEFORE INSERT trigger: caller must be buyer/seller of `order_id` for that `module`; order status must be `paid|accepted|in_progress|completed(within N days)`; at most one open dispute per order+user; on insert set order `disputed`, event `disputed`, hold the related `commission_entries` (`held`). Rate-limit. |

## 2. Events & ticketing
| function | args | rules |
|---|---|---|
| `commerce_create_ticket_order` | `p_event_id uuid, p_items jsonb [{ticket_type_id, quantity}], p_attendee_name text, p_idempotency_key text` | `{order_id, intent_id|null, amount}`. In one transaction: lock the ticket-type rows (`FOR UPDATE`); event must be `published` and not ended; each type `active`, inside `sales_start/end`, quantity ≤ remaining; ≤ 10 tickets per order; buyer ≠ organiser; amount/fee computed from DB prices and `commission.ticket_pct`; **reserve inventory by incrementing `quantity_sold`** and create the order `awaiting_payment` with a reservation expiry (15 min; add `expires_at`). Same `p_idempotency_key` returns the same order. Free orders (amount 0): mark `paid`, issue tickets immediately, `intent_id = null`. A scheduled job (or lazy check on next purchase) cancels expired unpaid orders and releases inventory (`quantity_sold -= qty`, status back from `sold_out`). Never allow `quantity_sold > quantity_total` (CHECK already exists). |
| ticket issuance (on verified payment) | — | one `event_tickets` row per ticket (`status='valid'`, `attendee_name`, `attendee_user_id = buyer`), `ticket_code_hash = sha256(code)` where `code = 'BLK1.' || ticket_id || '.' || base64url(HMAC_SHA256(TICKET_SIGNING_SECRET, ticket_id))` (22–43 chars of signature). Secret lives only in server config (new Edge secret **`TICKET_SIGNING_SECRET`**, owner to create). |
| `event_get_ticket_code` | `p_ticket_id uuid` → `{code}` | caller must be the order's buyer or the attendee; ticket `valid`; recomputes the code from the secret (never stored in plain). |
| `event_validate_ticket` | `p_event_id uuid, p_code text, p_device text` → `{result:'accepted'|'already_used'|'invalid'|'cancelled', attendee_name, ticket_type, used_at, message}` | caller must be the event organiser (or admin). Verify format + HMAC in constant time; find ticket by `ticket_code_hash`; ticket's event must equal `p_event_id`; then **atomic** `UPDATE event_tickets SET status='used', used_at=now() WHERE id=… AND status='valid' RETURNING` (so two simultaneous scans cannot both be accepted). Insert an `event_ticket_scans` row for EVERY attempt (accepted/already_used/invalid/cancelled). Rate-limit per caller. |
| `event_sales_report` | `p_event_id uuid` → `{sold, gross, platform_fee, net, checked_in, by_type:[…]}` | organiser/admin only. |
| cancellation/refund | admin action or organiser cancel | cancelling a paid event creates refund intents/ledger reversals per order (compensating entries), tickets → `refunded`. |

## 3. Affiliate
| function | args | rules |
|---|---|---|
| `affiliate_join_program` | `p_program_id uuid` → `{referral_code}` | program `active` and inside its dates; caller ≠ program owner; idempotent per (program, user); code = 8–12 char `[A-Za-z0-9]` random, unique (`affiliate_referrals.referral_code`). Stores the affiliate's base link row. |
| `affiliate_my_links` | — → rows `{program_id, program_name, referral_code, clicks, signups, conversions, pending_commission, approved_commission, currency}` | caller's own only. |
| `affiliate_track_click` | `p_code text, p_landing text` (grant to `anon` + `authenticated`) | validates code format, records a click (`status='clicked'`, `attribution_expires_at = now()+attribution_days`), rate-limited, never reveals the affiliate. |
| `affiliate_attribute_signup` | `p_code text` | caller must be a NEW account (created within e.g. 48h), not the affiliate, not already attributed (unique index on `affiliate_referrals(referred_user_id)` where not null), code unexpired → `status='registered'`. Silently no-ops for ineligible callers (no error leak). |
| `affiliate_program_stats` | `p_program_id uuid` → `{clicks, signups, conversions, pending, approved}` | program owner/admin only. |
| conversion creation | inside payment verification | after a VERIFIED payment for a business-owned order/ticket/service, if the buyer has an unexpired attribution to a program of that business and buyer ≠ affiliate: insert `affiliate_conversions(status='pending', gross=order subtotal, commission by program type, idempotency_key='conv:<module>:<order_id>')`; platform keeps `commission.affiliate_platform_pct` of it. Never for unverified, refunded or disputed orders; reverse on refund (`reversed`). |
| `admin_review_affiliate_conversion` | `p_conversion_id uuid, p_decision ('approve'|'reject'), p_note text` | admin only; approve → `approved` (+ commission entry payable); logs to `admin_logs`. |

## 4. Brand campaigns & creators
| function | args | rules |
|---|---|---|
| `commerce_fund_brand_campaign` | `p_campaign_id uuid` → `{intent_id, amount}` | owner; campaign `open|in_progress`; amount = `budget_total − funded`; module `brand_campaign`. Track funded amount (new column or ledger sum). |
| `brand_application_decide` | `p_application_id uuid, p_decision ('shortlist'|'accept'|'reject'), p_agreed_fee numeric` | campaign owner only; `accept` requires campaign funded ≥ committed + fee, eligibility (`eligibility_rules.min_followers` vs creator's `followers_count`), whole-KES fee; first accept moves campaign `open → in_progress`; notifies creator. Store agreed fee (new column `agreed_fee`). |
| `brand_application_withdraw` | `p_application_id uuid` | creator only; `submitted|shortlisted`. |
| `brand_deliverable_review` | `p_deliverable_id uuid, p_decision ('approve'|'request_revision'|'reject'), p_note text` | campaign owner only; `approve` creates commission entries (`commission.brand_campaign_pct` platform / creator payee) + ledger and makes the creator's share `payable`; when all agreed deliverables are approved mark the application `completed`. |
| `brand_campaign_report` | `p_campaign_id uuid` → `{applications, shortlisted, accepted, deliverables_submitted, deliverables_approved, revisions, funded, committed, paid_out}` | owner/admin. |

## 5. Admin
`admin_resolve_dispute` (refund buyer = compensating ledger + order `refunded`; release to seller = `completed` + payable), `admin_review_settlement` (manual payout reference), `admin_review_affiliate_conversion`, `admin_moderate_commerce` — all log to `admin_logs` and notify the affected user. Kinds already used by the app: `business|campaign|listing|event|brand`.

## 6. Schema additions (forward-only, tested locally first)
`event_ticket_orders.expires_at`; brand funding/commitment tracking + `brand_campaign_applications.agreed_fee`; unique index `affiliate_referrals(referred_user_id) WHERE referred_user_id IS NOT NULL`; indexes on `commerce_payment_intents(module, order_id)`, `event_tickets(order_id)`, `service_orders(buyer_user_id|seller_user_id, created_at)`; dispute-participant trigger; `financial_ledger` append-only trigger (Stage 1); notification inserts need a unique `ref_id` per event.

## 7. Test matrix (backend)
Two buyers racing for the last ticket (one wins, never oversold) · same idempotency key twice → one order · unpaid reservation expires and inventory returns · two simultaneous scans of one ticket → exactly one `accepted` · forged/modified code rejected · scan by a non-organiser rejected · paid-callback retried 3× → one set of tickets/ledger rows · buyer cannot complete before delivery · seller cannot self-complete · settlement > available rejected · dispute freezes payout · self-referral and double-attribution rejected · conversion only after verified payment · expired attribution ignored · creator below `min_followers` cannot be accepted · approval beyond funded budget rejected · RLS isolation between unrelated users on every table.
