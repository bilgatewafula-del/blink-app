# B-Link — Safaricom Daraja integration report (application side)

## Architecture
1. User picks a service → `PaymentModal` → `SafaricomPayFlow` (tabs: **M-Pesa prompt** / **Scan QR code**).
2. Browser inserts ONE ordinary pending row in `public.payments` (no provider, no `safaricom_*`, no activation fields).
3. Browser calls our Edge Function with the user's JWT:
   - `POST /functions/v1/daraja-stk-push`    `{ payment_id, phone }`
   - `POST /functions/v1/daraja-generate-qr` `{ payment_id }`
4. The function reserves the row, talks to Safaricom, stores provider fields. The browser only **watches** the row (Realtime + polling).
5. Service activation stays with the admin confirmation workflow (`admin_confirm_payment`) and the database activation guard.

Safaricom credentials never reach the browser. Callback endpoints are never called by the app.

## Contract assumption (MUST be verified by ChatGPT)
The deployed `daraja-*` function source was not in the repository, so the request/response shapes were **not inspected**.
The client mirrors the verified Tuma contract and is defensive on responses:
- STK request `{ payment_id, phone: "2547XXXXXXXX" }`; success = HTTP 2xx and `success !== false`.
- QR request `{ payment_id }`; QR image read from `qr_code | qrCode | QRCode | qr_code_base64 | qr_image | qr_base64 | image` (also under `data`/`result`), as data-URI or raw base64; otherwise from `payments.safaricom_qr_code`.
- Function CORS must allow headers `authorization, apikey, content-type` (plain fetch is used, as before).
If a field name differs, only `src/lib/safaricomClient.js` needs a one-line change.

## Status handling
`derivePhase()` maps rows to: waiting · received (verified paid, NOT activation) · confirmed (activated) · failed · initfailed (could not start) · unknown.
"Paid" requires `safaricom_status=completed`, `safaricom_result_code=0`, receipt present, `safaricom_transaction_amount = amount_kes` (same rule as the DB guard). Anything else is never shown as success.
Ambiguous outcomes (timeout, network drop, HTTP 5xx/409) never trigger a re-send; the same row is watched. A refresh resumes the same payment (localStorage key per purchase).

## Tuma
Removed: `lib/tumaClient.js`, `components/payment/TumaStkFlow.js`, `pages/payments/StkTestPage.js`, `/stk-test` route, KES 1 test constants/UI.
Kept (data only): admin panel and history read historical `tuma_*` columns and show them as "legacy". No Tuma column, row or Edge Function was touched (`tuma-stk-push` / `tuma-callback` stay deployed server-side; delete later only when you choose).

## Files
Created: `src/lib/safaricomClient.js`, `src/lib/safaricomClient.test.js`, `src/components/payment/SafaricomPayFlow.js`, `src/pages/monetisation/PaymentHistoryPage.js`, this report.
Modified: `src/components/PaymentModal.js`, `src/utils/paymentUtils.js`, `src/pages/admin/PaymentsAdminPanel.js`, `src/pages/monetisation/MonetisationHub.js`, `src/App.js` (route `/payments`).
Deleted: the three Tuma files above.

## Test results
Automated (32 tests, `npx react-scripts test`): all PASS — status mapping, wrong amount / missing receipt never "paid", cancel / wrong PIN / insufficient funds messages, QR parsing (no fake QR, URLs rejected), request contract, no-session rejection, 401/403 vs ambiguous vs definitive errors, insert carries no provider/activation fields, phone validation.

| Test case | Result |
|---|---|
| Authenticated STK reaches backend | Client PASS (unit); live backend NOT tested |
| Unauthenticated STK rejected | Client PASS (blocked before network); server JWT check NOT tested |
| Another user's payment record | Server-side; NOT tested |
| Valid / invalid phone | PASS |
| Valid / incorrect price | Error mapping PASS; DB price guard NOT tested live |
| STK accepted → waiting | PASS (logic) |
| User cancels prompt | PASS (logic, code 1032) |
| STK callback updates correct payment | Backend; NOT tested |
| Duplicate callback | Backend; NOT tested |
| QR generated → real QR displayed | Parsing PASS; on-device rendering NOT tested |
| QR generation fails | Error path implemented; NOT run live |
| QR payment confirmed | Backend; NOT tested |
| Incorrect amount callback | Never "paid" in app PASS; DB guard NOT tested live |
| Missing receipt | PASS |
| Refresh during payment | Implemented; NOT browser-tested |
| Historical Tuma visible | Mapping PASS; not checked against real data |
| Manual payment history | Mapping PASS; not checked against real data |
| Another user's payment | Query scoped by user_id; RLS NOT tested |

No live Safaricom payment has been made.

## Build
`react-scripts build` compiles (run with the ESLint plugin disabled because this sandbox's ESLint config fails to load); new files lint clean. 11 pre-existing lint warnings in untouched code remain.
Repo note: `package-lock.json` is out of sync with `package.json` (missing `web-push`); `npm ci` fails, `npm install` works.
Android: no Capacitor project (`android/`, `@capacitor/*`) exists in this repository, so no Android build was possible or attempted. The web UI uses safe-area padding and a data-URI `<img>` QR (allowed by the CSP), so it needs no native change.

## Outstanding
Backend (ChatGPT): confirm items 1–13 in the contract's section 6; confirm exact field names above; confirm CORS headers; confirm whether a row can be switched between STK and QR (app never switches: a new attempt always uses a new row).
Safaricom: production Daraja go-live for STK and Dynamic QR, C2B validation/confirmation URL registration for the Till, and one real small payment test per method.
Pricing: `COIN_PACKAGES` in the app is unchanged (e.g. coins 100 → KES 50). The handoff lists different coin prices; reconcile against `_payment_price_ok` before launch.
Admin panel: the pre-existing fallback in `handleConfirm` (used only if the RPC is missing) still writes activation fields directly; recommend deleting it now that `admin_confirm_payment` exists. Safaricom rows are blocked from it client-side and by the DB guard.
