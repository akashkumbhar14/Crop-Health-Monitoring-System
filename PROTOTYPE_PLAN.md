# AgroAssist working prototype

Local dual sign-in preview is available. [Email setup and rollout](backend/EMAIL_LOGIN.md) remain pending for Render.

**Current priority — [email login and farmer experience](FARMER_EXPERIENCE_PLAN.md), starting with E1.** 3C passed [local checks](mobile/README.md#test-the-application-locally) on Android and desktop web. [PLAN.md](PLAN.md) retains the original milestones.

- [x] Check staging configuration offline with mocked startup and confirm disabled OTP rejects both endpoints. All 65 backend tests passed.
- [x] Deploy commit `3747eca` to Render and verify HTTPS health from PowerShell and a physical phone browser.
- [x] Verify Expo loads the staging origin from the local, ignored mobile environment file.
- [x] Inspect the Android production JavaScript export for the Render URL and compare against configured local backend secrets. Check the local Blueprint preserves the dashboard OTP choice.
- [ ] Publish the reviewed Blueprint and confirm OTP_PROVIDER on Render. Check SMS abuse controls before testing one authorized number.
- [ ] Replace debug signing in the generated Android release configuration with a persistent private release key, then verify the installed standalone APK without Metro.
- [ ] Confirm Atlas user scope, startup indexes, cold starts and an API request from the Android app.
- [ ] Resolve login for full testing. Public Twilio requests may incur charges. Verify physical-device access, live integrations and scan memory use.

Phase 3C passed 64 backend, 34 mobile and 2 offline mail tests on 2026-12-26. The implementation commits are `4366b72` (2C), `6b4bb35` (3A–3B) and `76b4ed8` (3C). No automatic schedule or live delivery is enabled.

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
| [Mobile API](mobile/src/constants/api.js) defaults to the Android emulator host on Android. [Expo config](mobile/app.json) pins the package ID. | [USB phone setup](mobile/README.md) still needs a device run. | 3A |
| [Auth context](mobile/src/context/AuthContext.js) and the API now share [session storage](mobile/src/services/sessionStore.js). | Android migration and logout passed. Browser storage and server-side revocation remain separate risks. | 3B |
| Map buttons require zoom 13 for imagery and 15 for pins. Several failures share one generic message. | A disabled control can look broken. The farmer needs an explanation and a recovery action. | 4A |
| Manual NDVI checks now share an expiring reservation. The separate map preview remains on demand. | Verify real contention and provider behavior before scheduled checks. | 2C, 4B–4C |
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
- [x] **2C — offline checks** [Overlapping manual checks](backend/tests/test_refresh.py) went from two fake provider calls to one with a three-minute MongoDB claim. Verified cache races, independent fields, owner isolation, timeout, cancellation, retry, expiry, stale writes and boundary edits with mongomock. Preserved the 12-hour cache, newest 60 distinct dates and 3–64 corners. [Boundary tests](backend/tests/test_monitoring.py) cover crossing edges, repeated corners and invalid coordinates. Expo exported Android, iOS and web. A stubbed mobile check verified 423 feedback separately from 409.
- [ ] **2C follow-up** Verify simultaneous API processes and expiry on isolated real MongoDB with synchronized clocks and a fake provider. Confirm the in-progress message on devices in 3C. An abandoned request can incur another provider call after expiry. Existing Starlette test client and auth UTC deprecation warnings remain for maintenance.

### 3. Get Android and authentication working reliably

- [x] **3A — native Android emulator** Clean Expo prebuild and x86_64 debug APK installed as `com.agroassist.crophealth` on AgroAssist_Preview. Verified phone and numeric OTP input, local simulated API via 10.0.2.2, location denial and foreground grant, camera capture, gallery cancellation and PNG selection. [Build and phone instructions](mobile/README.md) and [configuration tests](mobile/tests/android.test.mjs) added. All 22 mobile tests and three platform exports passed.
- [ ] **3A follow-up** Verify USB reverse and actual FastAPI connectivity on a physical phone. Confirm a GPS fix and recovery with Google Location Accuracy disabled. The emulator requested this extra setting after foreground permission was granted. Verify unavailable-camera and missing-photo translations on a device in 3C. Keep signed standalone installation in 7B.
- [x] **3B — local authentication** SecureStore migration and cleanup passed with synthetic credentials on AgroAssist_Preview. The debug app used real FastAPI auth routes with mongomock. Verified local console OTP, signup, profile completion, restart, expired access recovery (401 → refresh 200 → profile 200), logout and a signed-out restart. [Backend tests](backend/tests/test_otp_setup.py) verified wrong, expired and reused codes, resend throttling, token types and simulated delivery and verification outages (503). [Session tests](mobile/tests/session.test.mjs) cover rejection cleanup and concurrent logout. All three workspace exports passed.
- [ ] **3B follow-up** Only with explicit permission and credit, verify one live OTP. Check an in-place upgrade from an older signed APK on a physical phone, iOS Keychain behavior and browser sessions. Review browser localStorage, JWT revocation and the startup experience when storage or the network is unavailable. Local logout does not revoke other copies of issued tokens.
- [x] **3C — local UI checks** Desktop Chrome and an Android emulator passed navigation in English, Marathi and Hindi, light and dark. Checked dashboard, alerts, community, market, profile and scanner controls. Desktop also verified profile edits, 21 distinct paginated farms, selection, boundary persistence, simulated HTTP 423, alert preview, community submission, offline-payment checkout, receipt history, logout and failed-request recovery. Location denial displayed recovery on both platforms. The local [preview server](backend/preview.py) passed a health check and a [disposable database test](backend/tests/test_preview.py).
- [x] **3C — reproduced and fixed** In Android AI Assistant, focus the message field and type. The keyboard covered Send and tapping it made no request. After the layout fix, Send stayed visible and the request reached FastAPI. In desktop dark mode the advisor retained a pale background. The theme background now renders. Sending a question in local mode previously showed “Advisor Online” alongside the disabled notice. The neutral heading and translated error now agree. Added translated labels for Send and back arrows.
- [ ] **3C follow-up** Repeat on a physical phone, including small screens, larger text, missing camera, result navigation and live provider errors. Only selected interactions were tested per language and theme. Test real tiles, weather, news, AI, satellite, SMS and persistent MongoDB separately. Live services were excluded from this run.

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
