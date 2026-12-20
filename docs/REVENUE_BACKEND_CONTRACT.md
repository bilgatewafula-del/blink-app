# B-Link revenue modules — backend contract (Stage 1)

Owner of this document's implementation: ChatGPT (database, RPCs, Edge Functions).
Consumer: the React app (`src/lib/commerceApi.js`). Every function below is called by name from that one file.
The app already degrades gracefully if a function is missing (`PGRST202` → "being enabled on the server").

Ground rules (from the approved plan)
* Do not touch `payments`, `zz_payments_insert_guard`, `_payment_price_ok`, or any Tuma/legacy Daraja behaviour.
* Amounts, fees, commissions and budgets are computed on the server only. The app never sends an amount.
* Authorisation uses `auth.uid()` and `_role_rank(_my_role()) >= 3` for admins. Never JWT metadata.
* All RPCs: `SECURITY DEFINER`, `set search_path = public`, `revoke all … from public, anon`, `grant execute … to authenticated`.
* Rate-limit with the existing `_rate_limit(bucket, max)`; raise `54000` when exceeded.
* Raise `P0001` with a short, user-safe message for business-rule failures (the app shows it verbatim).
* Whole shillings only for anything sent to M-Pesa.

## 1. Settings keys (table `monetisation_settings`, `setting_value = {"value": <number>}`)
Seed these defaults (admin edits them from the app; the backend must read them at transaction time and snapshot the rate used on each order/entry):

| key | default | meaning |
|---|---|---|
| commission.service_order_pct | 10 | % of service order subtotal kept by B-Link |
| commission.ticket_pct | 5 | % of ticket order subtotal |
| commission.brand_campaign_pct | 15 | % of brand fee |
| commission.affiliate_platform_pct | 20 | platform share of an affiliate commission |
| ads.cpm_kes | 150 | KES per 1,000 impressions |
| ads.cpc_kes | 8 | KES per click |
| ads.min_budget_kes | 500 | minimum funded budget |
| leads.price_kes | 50 | KES to unlock one lead |
| limits.enquiries_per_day | 10 | max `business_leads` inserts per user per UTC day |

## 2. Commerce payment path (new Edge Function + one additive hand-off)

### 2.1 `commerce-pay-start` (Edge Function, JWT required)
Request `POST { "intent_id": uuid, "method": "stk_push" | "dynamic_qr", "phone"?: "2547XXXXXXXX" }`
Rules
1. `auth.uid()` must equal `commerce_payment_intents.user_id`; status must be `created` (else HTTP 409).
2. Amount/currency are read from the intent row only. Reject non-whole KES.
3. `stk_push`: requires `phone`; use the **commerce** STK callback URL (`commerce-stk-callback`, token-authenticated like the existing one).
   `dynamic_qr`: generate the Safaricom QR with `RefNo` = a unique reference stored in `provider_reference`.
4. On success set `status='pending'` and merge into `provider_payload`:
   `{ "method": "stk_push"|"dynamic_qr", "checkout_request_id"?, "merchant_request_id"?, "qr_code"?: "<base64 PNG or data URI>", "started_at": iso }`.
5. Responses: `200 { "success": true }`. Definitive failures `4xx { "error": "…" }` (nothing started). Unknown outcomes → `5xx`/timeout; the app then only watches the row and never resends.
6. Never start twice for one intent (idempotent on `status <> 'created'`).

### 2.2 `commerce-stk-callback` (no JWT, callback-token auth, same pattern as `daraja-stk-callback`)
### 2.3 Hand-off inside `daraja-c2b-confirmation` (approved, strictly additive)
Before the existing logic: look up `commerce_payment_intents` by the incoming `BillRefNumber` = `provider_reference` with `status in ('created','pending')`. If a row matches → handle as commerce and return the normal Safaricom ACK. If no match → fall through to today's code unchanged. Must be tested in isolation and shown for approval before deploy.

### 2.4 Verification and activation (shared by 2.2 and 2.3), one transaction
Require all of: result code 0; receipt present; paid amount == `intent.amount` exactly; currency KES; shortcode/till matches config; intent still `created|pending`.
Then atomically: store `provider_payload.receipt|amount_paid|paid_at|result_desc|callback_received=true`; set `status='succeeded'`, `paid_at`; activate the order for `module`; write `financial_ledger` + `commission_entries` (idempotency key `rcpt:<receipt>`; the unique key also rejects duplicate receipts; also reject receipts already present in `payments.safaricom_transaction_id`).
Failures (non-zero code, wrong amount, missing receipt) → record in `provider_payload.result_desc`; `failed`/`cancelled` only for definitive provider failures; a wrong-amount payment stays unactivated and is flagged for admin review. Duplicate callbacks are no-ops returning the same ACK.
`financial_ledger` must be append-only (trigger that rejects UPDATE/DELETE for every role). Reversals are compensating rows.

## 3. RPCs required for Stage 1

| function | args | returns | rules |
|---|---|---|---|
| `commerce_fund_sponsored_campaign` | `p_campaign_id uuid` | `{intent_id uuid, amount numeric}` | caller owns campaign; status in `approved|paused|active`; amount = `total_budget − already funded` (≥ `ads.min_budget_kes` for first funding); creates `commerce_payment_intents(module='sponsored_campaign', order_id=campaign id, idempotency_key=…)`; reuses an existing open `created` intent instead of creating another. |
| `sponsored_campaign_resume` | `p_campaign_id uuid` | campaign row | owner; only `paused → active`; requires funded budget remaining > 0 and not past `ends_at`. Returns the updated `sponsored_campaigns` row. |
| `sponsored_campaign_stats` | `p_campaign_id uuid` | `{impressions,clicks,leads,conversions,spent,funded}` | owner or admin; numbers from events + spend ledger. |
| `sponsored_get_placements` | `p_placement text, p_limit int` | rows: `{id,title,description,creative_url,destination_url,business_name,business_slug,logo_url,business_verified}` | only `active` campaigns inside schedule, funded, under daily cap, business approved+published; rotate fairly; never exposes owner ids or budgets. Callable by `authenticated`. |
| `sponsored_record_event` | `p_campaign_id uuid, p_event_type text, p_event_key text` | `{recorded bool}` | inserts into `sponsored_campaign_events` (unique `(campaign_id,event_key)` = dedupe); computes cost from `ads.cpm_kes/ads.cpc_kes`; **stops delivery and sets `completed` when budget is exhausted**; rejects events from the campaign owner and for non-active campaigns; per-user rate limit. |
| `business_lead_set_status` | `p_lead_id uuid, p_status text` | void | caller owns the lead's business; status in the existing CHECK list. |
| `commerce_unlock_lead` | `p_lead_id uuid` | `{intent_id uuid, amount numeric}` | caller owns the business; creates intent `module='business_lead'`, amount `leads.price_kes`. Unlock state must persist (e.g. `lead_unlocks`). |
| `admin_moderate_commerce` | `p_kind text, p_id uuid, p_decision text, p_note text` | void | admin only; kinds: `business|campaign|listing|event|brand`; decisions `approve|reject`; writes `admin_logs`; notifies the owner (server-side notification insert). The app falls back to a direct admin UPDATE only while this function is missing. |
| `admin_review_settlement` | `p_settlement_id, p_decision ('approved'|'rejected'), p_payout_reference, p_note` | void | admin only; records manual payout; **no automatic M-Pesa payout**. |
| `admin_resolve_dispute` | `p_dispute_id, p_resolution ('refund_buyer'|'release_to_seller'), p_note` | void | admin only; refunds use compensating ledger/commission entries. |
| `admin_revenue_summary` | — | `{gross,commission,pending_settlements,open_disputes}` | admin only. |

## 4. Schema additions needed (forward-only migrations, tested locally first)
1. `sponsored_campaigns`: funded/spent tracking (e.g. `funded_amount`, `spent_amount` or a spend ledger table) — budget enforcement is impossible without it. Events carry no cost today.
2. Paid leads: unlock table + a way to hide `lead_email`/`lead_phone` from the owner until unlocked. The app treats a lead with both fields `null` as "locked" and offers Unlock.
3. Append-only trigger on `financial_ledger`.
4. Optional: `ON INSERT` rate-limit trigger on `business_leads` using `limits.enquiries_per_day`, and a "no enquiries to your own business" check.
5. Notifications: server inserts must set a valid `from_user_id` and a unique `ref_id` per event (unique index on `(user_id, from_user_id, type, ref_id)`).

## 5. What the app already relies on (current RLS, verified from the export)
Owner CRUD on `business_profiles`, `sponsored_campaigns` (statuses `draft|pending_review|paused|cancelled` only), leads INSERT by any signed-in user with consent, owner SELECT of own leads/campaign events/intents, admin UPDATE on moderated tables, admin ALL on `monetisation_settings`, public SELECT of approved+published profiles. No change is needed for these.

## 6. Test matrix to run before deploy (backend side)
Non-owner cannot fund/resume/read stats · self-approval blocked · budget exhaustion stops spend and delivery · duplicate `event_key` ignored · intent amount cannot be changed by the client · wrong-amount / missing-receipt / duplicate-receipt callbacks never activate · callback retried 3× creates one ledger set · legacy `payments` flows and `daraja-c2b-confirmation` fall-through behave exactly as before · RLS isolation between two unrelated users.
