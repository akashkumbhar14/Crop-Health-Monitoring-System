# AgroAssist working prototype

**Next — 2C, shared refresh claims and concurrency.** The 2A and 2B restored-database checks remain open. This is the active checklist. [PLAN.md](PLAN.md) retains the original milestones. See [README.md](README.md) for setup.

Phase 2B passed 49 backend and 19 mobile tests. The two offline mail tests last passed in Phase 1. No automatic schedule or live delivery is enabled.

**Finish line** — A farmer on Android can sign in, return after restarting, map a distant sugarcane field, check dated satellite observations, receive an in-app alert when applicable, scan a leaf and revisit a private report. A second farmer cannot see the first farmer’s data. Weather, advice, checkout and community screens work or explain why a service is unavailable. Run the same core journey on desktop web.

## Verified baseline

Reviewed at source commit `9cb849f`. Checks below describe exactly what was observed. They do not certify live providers or model accuracy.

- [x] **B1** Backend suite passed, 38 tests across auth, farm ownership, monitoring, orders, community and related logic.
- [x] **B2** Mobile suite passed, 19 tests across session, dashboard, crop, corner, satellite and alert helpers.
- [x] **B3** Earlier Android preview displayed login and the numeric keypad after changing emulator handwriting settings.
- [x] **B4** Earlier native debug APK compiled. It used a temporary package setting. Installation and a standalone release remain open.
- [x] **B5** Reviewed folder structure, database access, map controls, scan handling and order flow. Recorded findings below.

## Findings that determine the order of work

| Evidence in this checkout | Why it matters | Task |
|---|---|---|
| [Farm routes](backend/app/api/v1/routes/farms.py) now delegate data access and monitoring. [FieldMonitor](mobile/src/screens/farms/FieldMonitor.jsx) now delegates editing, search and requests. | Verify gestures on a device in 4A. | 1A–1C |
| [Order repository](backend/app/repositories/orders.py) now reads legacy strings and ObjectIds, and writes ObjectIds. | Old API instances cannot see new receipts. Avoid mixed writers and verify a real snapshot before rollout. | 2A |
| Legacy list endpoints have fixed limits or return all farms. New screens use pages of 20. | Deploy the API before the mobile update. | 2B |
| [Mobile API](mobile/src/constants/api.js) defaults to localhost. [Expo config](mobile/app.json) lacks a permanent Android package ID. | A clean Android build and physical phone connection need explicit setup. | 3A |
| [Auth context](mobile/src/context/AuthContext.js) uses AsyncStorage on native. | Move session credentials to OS-protected storage and test upgrade and logout. | 3B |
| Map buttons require zoom 13 for imagery and 15 for pins. Several failures share one generic message. | A disabled control can look broken. The farmer needs an explanation and a recovery action. | 4A |
| Satellite checks are manual. Concurrent requests can both reach the provider before the cache is updated. | No automatic alert schedule and possible duplicate quota usage. | 4B–4C |
| [Market screen](mobile/src/screens/market/MarketScreen.jsx) and order routes both hardcode prices. | The server rejects mismatches, but a stale client can still block checkout. | 6A |

## Implementation checklist

Complete each item in order. Keep changes small enough to review and revert individually. Fix any newly reproduced loss of data, unauthorized access or crash before continuing.

### 1. Establish the architecture

Keep one FastAPI application and one MongoDB database. Extract the farm workflow first, then apply proven patterns to scans and orders. No new infrastructure is needed for this refactor.

```text
backend/app/
  api/v1/routes/       HTTP input, authentication and response codes
  schemas/             request and response formats
  services/            business rules and workflows
  repositories/        owner-scoped database operations
  integrations/        Copernicus now, Twilio and Groq adapters planned
  ai/ml/               preprocessing and inference
  jobs/                queue primitives now, scheduler and worker loops planned
  core/ and db/        configuration, security, connections and indexes
workers/mail/          Node.js Nodemailer transport, translations and offline tests
mobile/src/
  screens/farms/       screen, map controls, search and boundary editor
  screens/dashboard/   summaries and dashboard state
  services/            API client, session handling and device adapters
  components/          reusable controls
  context/             shared app state
```

- [x] **1A** Farm contract tests cover create, switch, list, save, stale edit, cross-account access and unavailable imagery. All 39 backend tests passed before moving code.
- [x] **1B** Extracted farm schemas, repository, monitoring service and Copernicus adapter. The same 39 tests passed after the split using mocked providers.
- [x] **1C** Split the farm screen into FieldMap (gestures and tiles), BoundaryEditor (draft and undo), LocationSearch (GPS and places), VegetationTrend (chart) and useFieldRequests (imagery, persistence and request state). The editor unmounts on close to discard drafts. Coordinate math remains in corners.js. Renamed the predictions module and verified both prediction paths in FastAPI OpenAPI. All 62 tests passed and Expo exported Android, iOS and web bundles. Device interaction and live database startup remain separate checks.

**AI inventory** — The active prediction route loads the sugarcane predictor. Chat uses conversation memory. Keep the separate agent graph, RAG and training modules intact until their entry points and dependencies have dedicated tests.

### 2. Improve data structures and MongoDB reliability

- [x] **2A.1** [Documented the database](backend/DATABASE.md), added compatible order history and retries, and rehearsed a synthetic conversion and rollback on a disposable copy. All 45 backend tests passed. No existing data was changed.
- [ ] **2A.2** Before deployment, audit a real backup offline, review conflicts and verify counts, retries and rollback against an isolated MongoDB restore. No backup was available in the backend folder. Never migrate live data during a folder refactor.
- [x] **2B.1** Added four paged endpoints and Load more controls. Tests covered tied timestamps, pinned farms, scan scope, mixed owner types and community visibility. Expo exports passed for Android, iOS and web. Manual interaction checks remain in 3C.
- [ ] **2B.2** Compare [candidate indexes](backend/app/db/page_indexes.py) against existing indexes on a restored MongoDB copy. No local MongoDB was listening on port 27017. No live indexes changed.
- [ ] **2C** Keep the existing date-keyed map and 60-reading limit. Test duplicate observations, stale boundary writes and concurrent refreshes. Add a short-lived per-field refresh claim with expiry and recovery. Two concurrent requests should produce one provider call. Keep the existing small polygon limit and test crossing edges, repeated corners and invalid coordinates.

### 3. Get Android and authentication working reliably

- [ ] **3A** Store a stable package ID and document clean build, emulator and physical-phone API settings. Install a native build and verify camera, gallery, location permissions and keyboard. A preview in Expo Go is insufficient for native modules.
- [ ] **3B** Protect native session tokens. Verify local terminal OTP, invalid/expired/reused codes, resend limits, signup, restart, refresh and logout. Test a separate live OTP only with permission and available credit. Document provider failure separately from local success.
- [ ] **3C** Test desktop and Android in English, Marathi and Hindi, light and dark. Record each broken button with screen, steps and expected result. Fix blocked actions, untranslated errors, clipped content and keyboard overlap. Check denied permissions and a lost connection.

### 4. Prove the farm monitoring workflow

- [ ] **4A** Search far from the phone, zoom to the field, add four pins, drag, undo, save and reopen. Show zoom requirements and distinguish missing imagery, missing credentials and network failure. Compare saved points with the supplied four-corner example privately. Keep personal coordinates out of Git.
- [ ] **4B** Check one permitted live field against dated Sentinel observations. Verify image alignment, cloud masking, coverage and a known NDVI sample. Switching farms must refresh weather, readings and history. Clearly distinguish unavailable data from low vegetation.
- [ ] **4C** Add a scheduled check for opted-in farms, a persisted in-app inbox and retry handling. Use a unique event key based on farm, boundary revision, observation date and rule. Test the existing 0.15 decline threshold, opt-out, insufficient data, repeat runs and restart. Show last successful check. Keep SMS off by default.

### Daily reporting architecture for 4C

At **10:00 AM India time** the server begins checking every eligible mapped farm, including those outside the currently selected farm. This is the start time, not a promise of a fresh image or exact email arrival. Send **one private summary per farmer per day**, listing each farm separately. Daily email and threshold alerts are independent preferences.

```text
10:00 IST scheduler -> MongoDB ndvi_jobs -> Python monitoring workers -> dated farm results
                                                                           |
                                          owner + day completion check <---+
                                                      |
                                      MongoDB mail_jobs -> Nodemailer -> SMTP
```

- [x] **J1** [MongoDB queue primitives](backend/app/jobs/queue.py) use separate collections, one unique ID per subject and local date, atomic claims, five-minute leases and bounded retries. Mock database tests cover the time gate, replay, lease recovery and retry exhaustion.
- [x] **J2** [Nodemailer adapter](workers/mail/digest.js) prepares plain-text reports in English, Marathi, Hindi, Kannada and Telugu. Offline tests verify one recipient and multiple farms without sending. It needs a trusted caller to supply verified addresses, authorized readings and the decline decision.
- [ ] **J3** Add email verification, unsubscribe, language synchronization and per-farm monitoring consent. Changing an address clears verification. Never expose SMTP credentials to the app. Keep local runs offline.
- [ ] **J4** Run a separate scheduler on an always-on host, outside API startup. Page through eligible farms, persist the daily roster, enqueue once per field and catch up after a same-day restart. Add indexes on state, due time and ID. Test overlapping schedulers on real test MongoDB.
- [ ] **J5** Connect NDVI workers to refresh_field. Recheck ownership, consent and boundary version, apply rate limits and share the refresh claim with manual checks. Ensure the 12-hour cache cannot hide a new reporting day. Persist each result before acknowledging. Distinguish old readings, cloud cover, no data, disabled service and temporary errors. Never interpret missing data as healthy.
- [ ] **J6** When all results arrive or at 11:00 IST, reconcile each roster into one mail job per owner. Include partial results and reasons for unavailable farms. Rerun reconciliation safely after crashes. Test two users with multiple farms and a delayed result. No cross-owner content.
- [ ] **J7** Connect the mail worker to the queue and SMTP using private server settings. Recheck recipient, consent and language immediately before dispatch. Retry temporary failures after 1, 5, 15 and 60 minutes, then stop. Reject invalid recipients immediately. Record provider acceptance separately from confirmed delivery. Quarantine ambiguous SMTP outcomes for review before retrying. Queue uniqueness cannot guarantee exactly-once SMTP delivery.
- [ ] **J8** Monitor queue depth, oldest pending job, failed jobs, last successful check and delivery outcomes without logging private payloads. Add authorized replay, expiry and a daily sending cap. Test worker shutdown, stale jobs, provider outage, unsubscribe and a single approved live delivery. Keep scheduling disabled until these checks pass.

SMTP retries must never trigger another NDVI request. Use existing MongoDB for both queues initially. Consider a dedicated broker only if measured backlog or contention warrants it. Daily operation needs a running server, available Copernicus quota and an SMTP account.

### 5. Validate leaf screening and advice

- [ ] **5A** Reproduce the reported photo locally if available. Test healthy, red rot, red rust, unsupported plants, corrupt images and uncertain results. Record model version and confidence. Do not lower the threshold just to force a label.
- [ ] **5B** Evaluate on held-out labeled field photos. Publish sample counts, per-class precision, recall, F1, confusion matrix and uncertain rate. If labels are unavailable, mark accuracy unverified. Verify private report history after restart and farm switching.
- [ ] **5C** Test advisor responses in all three languages, quota failures and missing data. Show observation dates, distinguish advice from diagnosis and exclude other farmers’ context.

### 6. Finish existing secondary workflows

- [ ] **6A** Serve products and prices from one catalog. Test updated prices, invalid quantities, double taps, interrupted checkout, private receipts, cancellation and offline payment status. Preserve the existing request ID protection. Label stock and dispatch as unavailable until implemented.
- [ ] **6B** Verify community submission and expert moderation with separate accounts. Add expert corrections with an audit history and dated report export. Confirm unauthorized users cannot review or download private reports.

### 7. Release a repeatable prototype

- [ ] **7A** Automate both suites in CI. Test clean setup, backup restoration, weak networks and concurrent monitoring. Record device, build, response times and remaining failures. Check no credentials, private photos or local ZIPs enter Git.
- [ ] **7B** Build a standalone signed Android test release. Run the finish-line journey on a physical phone without Metro and on desktop web. Provide installation instructions, a short demo script, service limits and a list of any simulated steps. Keep signing keys private.

## How to maintain this tracker

Run from the repository root in PowerShell.

```powershell
Push-Location backend
.\.venv\Scripts\python.exe -m unittest discover -s tests
Pop-Location
Push-Location mobile
node --test tests/*.test.mjs
Pop-Location
Push-Location workers/mail
npm.cmd ci
npm.cmd test
Pop-Location
```

Only tick an item when its pass condition is demonstrated. Record the test result, device or commit under the item. Leave blocked checks open. Report **Done / Remaining / Next / Blocked** after each working session and update the current step above. Count tasks separately from test totals. The tasks vary in size.

**Deferred until the core journey passes** — voice assistant, retrieval over reviewed documents, predictive health scores, yield models, IoT, full inventory and dispatch, advanced offline sync and an admin portal. Revisit each with evidence of farmer need, data availability and cost.
