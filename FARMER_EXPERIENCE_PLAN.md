# AgroAssist farmer experience backlog

> Historical notes. Follow [PLAN.md](PLAN.md) for the current work order and [TECHNICAL_SETUP.md](TECHNICAL_SETUP.md) for installation.

This is a historical feature checklist. See [PLAN.md](PLAN.md) for current priorities. Complete one task per review. For each task record the date, user problem, changed files, why, tests, remaining risks and next ID. Keep provider credentials outside Git and Expo.

## Email login first

Module 1 is connected locally to MongoDB in development mode. See [server setup](backend/EMAIL_LOGIN.md). The disposable preview remains separate. Offline tests passed (72 backend, 38 mobile, 5 mail).

- [x] E0. Preserve phone OTP and support email-only accounts. These identities remain separate unless linked after proof of ownership.
- [x] E1. Verify Gmail SMTP through Nodemailer. The user confirmed receipt of a real OTP. SMTP also accepted login, reset and password-change messages in the integration test.
- [x] E2. Rehearse the MongoDB index migration and replace the legacy unique phone index. Confirm both unique partial indexes and preserve all existing accounts.
- [x] Test optional passwords, recovery, old-session invalidation and repeat login in isolated collections on the configured MongoDB. Test phone onboarding and repeat sign-in with simulated Twilio.
- [ ] Release checks. Verify live SMS delivery and the physical Android build. Choose an SMTP-capable backend host. Render Free blocks standard SMTP ports.
- [ ] Future account linking. Verify ownership of both identities before joining accounts. Never merge by name alone.
- [x] E3. Support email through the shared request and verify endpoints. Six-digit random code, five-minute lifetime, single atomic use, resend after 60 seconds, five failed attempts maximum. Rate-limit per address and IP, cap total sends, invalidate older codes, store only a keyed digest and exclude codes from logs. Keep OTP separate from the daily mail queue. Never retry an expired code. Return neutral responses to prevent account enumeration.
- [ ] E4. Default to email on login, keep phone as an alternative. Show masked address, countdown, resend, edit address and localized error states. Verified existing users return to their dashboard. New users complete their profile. Confirm registration, restart, logout and sign-in on a physical Android phone.
- [ ] E5. Test wrong, expired, reused and concurrent codes, delivery failure, duplicate accounts, email linking, another user's records and old phone clients. Deploy compatible API first. Build and test an updated APK. Keep the original Render SMS failure open until its cause is confirmed.

## Farmer workflows in order

- [x] U1. Added native-language RSS, dates, source, descriptions where supplied and a labeled illustration for absent or failed images. Live Marathi JPEG response checked.
- [ ] U1 QA. Reproduce missing Marathi article images, inspect feed metadata and broken links. Show valid images where available and a labeled local fallback otherwise. Test switching languages and offline feeds.
- [ ] U2. Reuse one accessible back control with title, generous touch target and dark/light contrast. Match Android hardware back behavior and preserve unsaved farm edits.
- [x] W1. Weather uses the selected farm or requests the device location without a selection. Shows coordinates and local time. Rejects outdated observations and discards late responses.
- [ ] W1 QA. Show weather source, farm name, nearby place or coordinates and observation time. Use a point inside the selected boundary. If the selected farm has no location, prompt to map it. With no selection request device location and offer manual choice if denied. Cancel stale responses on farm switch.
- [x] W2. Tested saved daily progress and date changes, feed dates, ownership, duplicate filtering and ranking by nearby city and crop. Regional coverage is limited to the city list in backend/app/services/news.py. National articles are labeled separately.
- [ ] W2 QA. Check today's feed and daily field checklist separately. Validate local-date rollover, farm isolation, crop relevance, timestamps, stale data and saved completion after restarting.
- [x] F1. My Farms now opens one Add Farm form. Name, crop, entered acres and a valid boundary are required. Search, GPS, pin editing and coordinate paste work before saving. Save writes one document and selects the new farm. Only the active farm displays a boundary.
- [x] F2. Store entered and mapped acres separately. Compare the absolute difference against mapped acres. Warn at 15% or more by default. Set EXPO_PUBLIC_FARM_AREA_WARNING_PERCENT in mobile/.env.local and restart Expo or rebuild to adjust. The backend recalculates the mapped acreage on every boundary save. Old unmapped fields keep the manual value until mapped.
- [ ] M1. Start with one authorized shop manager. They create, price, stock and archive products in a protected dashboard. Store a seller ID. Farmers see a backend catalog. Remove hardcoded stock and price duplication.
- [ ] M2. Route each offline-payment order to the responsible shop inbox. Notify the manager, confirm receipt to the buyer, track acceptance, dispatch, delivery, cancellation and payment collected separately. Preserve price snapshots and retry safety. Test stock races, unauthorized access, refunds or cancellation policies and buyer status history.
- [x] L1. Added Telugu, Kannada and Punjabi to the language menu, login, registration, weather, news, profile, alerts, email and advisor language selection. Machine translations are bundled locally.
- [ ] L1 QA. Add Telugu, Kannada and Punjabi first, then expand in reviewed batches to the remaining scheduled Indian languages. Cover registration, navigation, weather, feed, marketplace, alerts, email and AI responses. Test fonts, long labels, fallback, language persistence and native-speaker review.
- [ ] N1. Explain the latest NDVI result in the farmer's language. Show the farm, observation date, usable coverage, current and previous readings, difference, uncertainty and next inspection step. Distinguish insufficient imagery from stable vegetation. Never claim that NDVI alone proves health or disease.
- [ ] N2. Offer a separate verified-email preference for reports after Check vegetation. Queue one report per completed check and prevent duplicates on retries. Show queued, sent, unavailable or failed states. Keep daily 10 AM IST summaries and decline alerts independently configurable. Follow J3–J8 in the prototype plan. Test a sleeping backend and delayed observations.
- [ ] A1. Last, validate NDVI interpretation against labeled field observations, crop stage and cloud masks. Evaluate disease classification independently on unseen field photographs. Report class-level errors, uncertain outcomes and limitations before changing thresholds.

## Acceptance examples

| Declared | Mapped | Difference relative to declared | Proposed outcome |
|---|---|---|---|
| 1 acre | 1.5 acres | 50% | Warn and offer correction |
| 1.5 acres | 1 acre | 33.3% | Warn and offer correction |
| 20 acres | 19 acres | 5% | Use 19 without interruption |
| 5 acres | 4 acres | 20% | Warn at the threshold |

## References

[Render Free restrictions](https://render.com/docs/free) and [Nodemailer transports](https://nodemailer.com/transports).
