# AgroAssist development guide for VS Code

> Historical notes. Follow [PLAN.md](PLAN.md) for the current work order and [TECHNICAL_SETUP.md](TECHNICAL_SETUP.md) for installation.

Open the repository root containing both backend and mobile. Use [PLAN.md](PLAN.md) for current priorities. This guide explains how to work through it and review each change. [README.md](README.md) covers setup and [DATABASE.md](backend/DATABASE.md) covers data compatibility.

## Paste this into Codex in VS Code

```text
Read CODEX_HANDOFF.md and PROTOTYPE_PLAN.md. Start with Phase 2C only if it is still open. Check git status and recent commits first. Preserve my edits. Explain the problem in plain English with a farmer example and show me the files you expect to change. Then reproduce the problem with a test, implement the smallest fix, run the relevant checks and review the diff. Update the checklist and append a dated entry to the change log in CODEX_HANDOFF.md. Give me clickable file links, before and after behavior, why you chose this design, test results, how I can verify the change and what remains. Stop for my review before the next task. Do not commit, push, migrate data, contact live services or send notifications unless I ask.
```

For later sessions replace “Phase 2C” with the next open task ID. If the task is already complete, report the evidence and suggest the next one. For review without edits ask “Explain the current Git diff file by file with one example and flag any risks. Do not modify anything.”

## Starting point

The last reviewed commit was [7e6502d](https://github.com/akashkumbhar14/Crop-Health-Monitoring-System/commit/7e6502d) on main. Recheck the checkout each session. The last run at that commit passed 49 backend, 19 mobile and 2 offline mail tests. These are historical results. A passing bundle export does not verify device behavior.

The app uses React Native and Expo, FastAPI, MongoDB, Copernicus and a separate Node.js Nodemailer module. Keep secrets in private environment files. Leave local ZIPs, credentials, personal photos and farm coordinates out of commits. Use mocks or disposable data by default. The queue primitives and translated mail templates exist. No daily scheduler or live email delivery is running as part of this code.

## Phase 2C — implemented and verified offline

**Farmer example.** A farmer taps Check vegetation on two devices just after the 12-hour cache expires. Previously both could spend satellite quota. A conditional reservation now lets one refresh proceed while the second device gets a completed reading or an in-progress message. The following steps describe the review criteria.

1. Trace the [farm endpoint](backend/app/api/v1/routes/farms.py), [monitoring service](backend/app/services/monitoring.py), [farm repository](backend/app/repositories/farms.py), [provider adapter](backend/app/integrations/copernicus.py) and [monitoring tests](backend/tests/test_monitoring.py).
2. Write a deterministic test that pauses a fake provider while the second request arrives. Record the call count before the fix. Avoid timed sleeps and live credentials.
3. Keep the fresh-cache path fast. Use one atomic MongoDB update to reserve a refresh for the authenticated owner, field and current version. Check freshness again in that update. Use a unique token and an expiry, so separate processes coordinate and a stopped worker cannot block the farm forever.
4. If another request holds the reservation, recheck for a completed result. Otherwise return a documented in-progress response the app understands. Never label an old reading as fresh. Preserve existing API contracts where possible. Update mobile error handling and translations if the response changes.
5. Save only if the same token and boundary version still match. Release only the caller's reservation on failure. A replaced or expired worker must never overwrite newer data. Boundary edits must not leave an obsolete reservation blocking the new field. Keep the existing 60-date limit and manual 12-hour cache. Leave scheduled freshness rules to J5.
6. Prove one provider call for simultaneous checks, independent progress for different farms, ownership isolation, cache hits, retry after failure, recovery after expiry, stale-write rejection, duplicate dates and history trimming. Check the polygon cases listed in 2C. Distinguish mock evidence from real database tests.

## Sequence after 2C

| Order | Checklist IDs | What should be demonstrable |
|---|---|---|
| 1 | 3A → 3B → 3C | Install the Android app, sign in, restart, log out and use key screens in every supported UI language and theme. |
| 2 | 4A → 4B | Draw and reopen a distant field. Verify the imagery date, field alignment and missing-data messages. |
| 3 | J3 → J4 → J5 | Verify email preferences and monitoring consent. Simulate 10 AM India time and process each eligible mapped farm once, including non-selected farms. |
| 4 | J6 → J7 → J8 → 4C | Combine results into one daily email per owner in their language. Test partial reports, retries, opt-out and in-app alerts. A mail retry must not rerun NDVI. |
| 5 | 5A → 5B → 5C | Reproduce uncertain scans, measure accuracy on labeled photos and verify farm-specific advice. |
| 6 | 6A → 6B | Verify offline-payment orders, moderation and private reports. |
| 7 | 7A → 7B | Automate checks and demonstrate a standalone build on a real phone and web. |

**Open database work.** Run 2A.2 and 2B.2 as soon as an authorized isolated restore is available, before deployment. Verify rollback, owner counts, order retries and query plans. Never use the live database as a substitute. Deploy the API before the paginated client and avoid mixing old and new order writers.

## Review each change in VS Code

1. Open Source Control with Ctrl+Shift+G. Note existing files before starting. Click a changed file to compare old and new lines. Open untracked files separately because a normal Git diff omits them.
2. Read the new test first. Ask what would have failed previously. Follow the behavior from screen or API to service, repository and test. Check that unrelated files stayed untouched.
3. Open the terminal at the project root. Run the relevant suites below after dependencies are installed. Check the result of each command. For UI edits, also export and manually try the affected flow.

```powershell
git status --short
git diff --stat
git diff --check
Push-Location backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
Pop-Location
Push-Location mobile
node --test tests/*.test.mjs
Pop-Location
Push-Location workers/mail
npm.cmd test
Pop-Location
```

4. Review the updated task in PROTOTYPE_PLAN.md. A checked item needs evidence. Leave missing provider, database or device checks explicit. When satisfied, request a commit for that task only. Use git show --stat HEAD to see what was committed. Request a push separately or together with the commit.

## Change log

Append one entry per work session using the actual local date and time with time zone. Use Git history for exact commit times. Only link a commit once it exists.

| Date from Git | Commit | What changed | Why |
|---|---|---|---|
| 2026-12-23 | [9cb849f](https://github.com/akashkumbhar14/Crop-Health-Monitoring-System/commit/9cb849f) | Map pins, vegetation trends and clearer uncertain scan results | Help farmers edit fields and understand inconclusive scans. |
| 2026-12-26 | [7e23b86](https://github.com/akashkumbhar14/Crop-Health-Monitoring-System/commit/7e23b86) | Split farm modules and added queue and mail foundations | Allow independent testing of monitoring and delivery. |
| 2026-12-26 | [7e6502d](https://github.com/akashkumbhar14/Crop-Health-Monitoring-System/commit/7e6502d) | Compatible order IDs and paginated lists | Keep older receipts accessible and limit initial downloads. |

### 2026-12-26 13:29 IST — 2C implemented, offline verification passed

- **Before and after** — [A paused fake provider](backend/tests/test_refresh.py) reproduced two calls for two simultaneous checks before the fix. The same test now observes one call, HTTP 423 for the second request and a cached result on retry.
- **Design** — [Farm repository](backend/app/repositories/farms.py) conditionally reserves the current owner, farm and version, checks freshness again and protects publication and cleanup with a token. [Monitoring service](backend/app/services/monitoring.py) preserves 12-hour caching and 60 unique dates, with a 120-second provider timeout and three-minute recovery window. [Database guide](backend/DATABASE.md) documents rollout and clock assumptions.
- **Client** — [Route](backend/app/api/v1/routes/farms.py) distinguishes 423 from 409. [Request hook](mobile/src/screens/farms/useFieldRequests.js) and [translations](mobile/src/constants/translations.json) explain retries in English, Marathi and Hindi.
- **Evidence** — 60 backend tests including [geometry and schema checks](backend/tests/test_monitoring.py), 19 mobile tests and 2 mail tests passed. Expo exported all three platforms. A one-off stubbed hook check passed five status mappings and both 423 translations. From backend run `.\.venv\Scripts\python.exe -m unittest discover -s tests -p test_refresh.py -v` to repeat the concurrency cases.
- **Remaining** — [Checklist](PROTOTYPE_PLAN.md) keeps isolated real MongoDB contention, 2A.2, 2B.2, live imagery and device checks open. Mock results cannot certify cross-process behavior. Expiry allows retries after crashes and may repeat external work. No live services, migration, commit or push. Stop for review before 3A.

### 2026-12-26 13:56 IST — 3A native Android emulator verification passed

- **Before and after** — The app lacked a permanent package ID and defaulted to the device's own loopback. [Expo config](mobile/app.json) now pins `com.agroassist.crophealth`, uses foreground location and excludes direct camera and legacy storage permissions. The system picker needs neither for these photo flows. [API configuration](mobile/src/constants/api.js) uses the [platform default](mobile/src/constants/apiBaseUrl.js) unless explicitly overridden.
- **Native modules** — Aligned expo-location to SDK 54 in [package.json](mobile/package.json) and the [lockfile](mobile/package-lock.json). [Scanner](mobile/src/screens/predict/PredictScreen.jsx) reports picker failures with [translated messages](mobile/src/constants/translations.json) and preserves cancellation. [Setup overview](README.md) links to [clean build, USB and manual verification](mobile/README.md).
- **Evidence** — [Three new checks](mobile/tests/android.test.mjs) brought the mobile suite to 22 passing. Workspace Expo exports passed on Android, iOS and web. A clean temporary prebuild and Gradle x86_64 debug build succeeded in 7m 11s. Installed version 1.0.0 on a read-only AgroAssist_Preview session. Verified the merged permissions, phone and numeric OTP input, synthetic login through 10.0.2.2:8000, location denial and foreground grant, emulated camera JPEG, gallery cancellation, clearing and selecting a test PNG. A temporary Metro entry blocked external HTTPS fetches. The local simulator used synthetic responses. No live OTP, database, classification or weather checks. Test servers, emulator and temporary build copy were removed after testing.
- **Remaining** — The emulator showed temporary launcher and system UI delays after compilation. Location permission succeeded but the optional Google Location Accuracy prompt was declined and no fix was verified. Physical USB, FastAPI integration, picker failure messages and signed release remain open in the [checklist](PROTOTYPE_PLAN.md). No commit or push. Stop for review before 3B.

### 2026-12-26 14:55 IST — 3B local authentication passed

- **Before and after** — [An invalid refresh](mobile/tests/session.test.mjs) previously left two expired keys. It now clears the matching session. Transient failures preserve credentials. [AuthContext](mobile/src/context/AuthContext.js) and [API requests](mobile/src/services/api.js) use the same [session store](mobile/src/services/sessionStore.js). [Request renewal](mobile/src/services/session.js) shares concurrent refreshes, guards writes against logout or account changes and limits retries.
- **Storage** — [Native](mobile/src/services/authStorage.js) uses one SecureStore record and [web](mobile/src/services/authStorage.web.js) preserves existing keys. Added the SDK-compatible module to [dependencies](mobile/package.json), [lockfile](mobile/package-lock.json) and [Expo plugins](mobile/app.json). [Storage tests](mobile/tests/sessionStore.test.mjs) cover migration, interrupted writes, corrupt data, preferences and logout. [JWT expiry](backend/app/core/auth.py) uses aware UTC. [Signup](backend/app/services/farmer_service.py) no longer logs phone and farmer ID.
- **Evidence** — 63 backend, 33 mobile and 2 offline mail tests passed. [OTP tests](backend/tests/test_otp_setup.py) exercised local console generation, rejection, resend, signup and refresh. Mock delivery and verification outages returned 503. Android, iOS and web exports passed. A clean x86_64 debug build installed on a disposable AgroAssist_Preview session. The real FastAPI auth router used mongomock, a temporary one-minute access lifetime and a local OTP log handler. External feeds were disabled. Verified signup, dashboard after restart, expired access (401 → 200 refresh → 200 profile), logout and signed-out restart. A temporary native check migrated dummy AsyncStorage credentials, preserved a preference and verified secure deletion. Test processes stopped and temporary files removed.
- **Remaining** — [Manual verification](mobile/README.md#verify-local-authentication) and [checklist](PROTOTYPE_PLAN.md) distinguish emulator evidence from physical upgrades, real MongoDB, iOS, browser and live OTP work. No real SMS or production changes. Uncommitted and unpushed. Stop for review before 3C.

### 2026-12-26 15:29 IST — 3C local UI verification

- **Before and after** — [AI Assistant](mobile/src/screens/chat/ChatScreen.jsx) had an Android keyboard overlap that blocked Send, a pale background in dark mode and an unconditional online indicator. Verified Send above the keyboard with an actual local API request, the dark theme color in Chrome and the disabled-service response. Added [translated Send](mobile/src/constants/translations.json) and back labels on [OTP](mobile/src/screens/auth/OTPScreen.jsx), [scanner](mobile/src/screens/predict/PredictScreen.jsx) and [results](mobile/src/screens/predict/ResultScreen.jsx).
- **Reproduction** — Follow the [manual test guide](mobile/README.md#test-the-application-locally). The [loopback preview](backend/preview.py) uses the real API routes, a fresh signing key and mongomock. No local MongoDB was listening. Tested health, isolation, duplicate farm rejection, pagination and restart cleanup in [preview tests](backend/tests/test_preview.py). Added [translation coverage](mobile/tests/translations.test.mjs).
- **Evidence** — 64 backend, 34 mobile and 2 offline mail tests passed. All three workspace exports passed. Temporary Chrome and ADB checks used synthetic OTP and data with a local FastAPI harness. Tested Android and desktop navigation in three languages and both themes. Desktop covered farm, community, market and connection recovery flows. Android verified signup, keypad types, permission denial and keyboard-visible Send. See the [checklist](PROTOTYPE_PLAN.md) for limits.
- **Remaining** — No real SMS, checkout, shipment or hosted provider checks. Physical screen coverage, persistent data and live services remain open. Temporary servers and AA_Test were removed. Original emulator, APK and Metro were preserved. No commit or push. Stop before 4A for review.

### 2026-12-26 15:33 IST — Phase 2C through 3C commit review

- Grouped the work into [satellite refresh coordination](https://github.com/akashkumbhar14/Crop-Health-Monitoring-System/commit/4366b72), [Android configuration and session security](https://github.com/akashkumbhar14/Crop-Health-Monitoring-System/commit/6b4bb35) and [local preview and UI fixes](https://github.com/akashkumbhar14/Crop-Health-Monitoring-System/commit/76b4ed8).
- Repeated the regression suites before committing. All 64 backend, 34 mobile and 2 offline mail tests passed. The root DATABASE.md duplicates the previous backend guide. It and the local Frontend Gradle cache were excluded.
- The [checklist](PROTOTYPE_PLAN.md) retains the outstanding live, physical-device and restored-database checks. Phase 4A remains pending.

### 2026-12-26 15:39 IST — Free staging preparation, live deployment pending

- Added a [Render Blueprint](render.yaml) and [setup guide](backend/RENDER.md). The production startup previously required Twilio. An explicit disabled setting now blocks OTP issuance and verification before database or SMS work. Existing defaults are unchanged.
- Reproduced missing Twilio configuration in the new regression test, then passed all 65 backend tests. Parsed the Blueprint, imported its ASGI target and checked /health (200) and /docs (404) with database startup mocked.
- Pending Render access, private staging URI, Atlas network access and live checks. No production data accessed. Full farmer login remains unavailable in this configuration.

### 2026-12-26 16:12 IST — Render live and phone browser verified

- After adding Render outbound ranges in Atlas, the user redeployed 3747eca successfully. PowerShell and the user's phone browser confirmed HTTPS /health.
- Set EXPO_PUBLIC_API_URL in ignored mobile/.env.local to https://agroassist-api-staging.onrender.com and verified Expo loads it. Restart Metro to apply. Only the emulator was attached via ADB.
- Phone app requests, login, database privilege scope, index inspection and cold starts remain unverified. Staging OTP is disabled.

### 2026-12-26 16:37 IST — Pre-deployment configuration review

- The dashboard uses Open-Meteo directly. The unused OpenWeather URL default remains in config.py at publication. Documented optional legacy settings in [backend/.env.example](backend/.env.example). Corrected [Render guidance](backend/RENDER.md) and [mobile setup](mobile/.env.example).
- A local YAML check failed because OTP_PROVIDER was pinned to disabled. It passed after switching to sync false in [render.yaml](render.yaml). Existing services must set the provider manually. No live configuration changed by this review.
- Passed 65 backend, 34 mobile and 2 mail tests. Production Android JS export with bytecode disabled contained the expected staging origin. No matches for the checked local backend credentials in that bundle or scanned tracked files under 5 MB. Public health returned healthy. No SMS sent.
- Pending publication, private Render settings review, SMS safeguards, live integrations and signed APK testing. Generated release Gradle still uses debug signing. A healthy API cannot confirm that provider credentials work.

### Template for each new entry and chat summary

- **When and task** — date, time, time zone, task ID and status.
- **Before → after** — one user-visible example or measurable behavior.
- **Why** — root cause, design choice and trade-off.
- **Files** — links to changed files and each file's purpose.
- **Evidence** — checks run, counts, failures, untested cases and manual reproduction steps.
- **Remaining** — checklist items, blockers and next recommended task.
- **Git** — uncommitted, committed or pushed, with the verified hash if available.
