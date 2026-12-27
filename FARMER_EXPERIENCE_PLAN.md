# AgroAssist farmer experience backlog

This is the current work order alongside [the prototype checklist](PROTOTYPE_PLAN.md). Start E1 first. Complete one task per review. For each task record the date, user problem, changed files, why, tests, remaining risks and next ID. Keep provider credentials outside Git and Expo.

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

- [ ] U1. Reproduce missing Marathi article images, inspect feed metadata and broken links. Show valid images where available and a labeled local fallback otherwise. Test switching languages and offline feeds.
- [ ] U2. Reuse one accessible back control with title, generous touch target and dark/light contrast. Match Android hardware back behavior and preserve unsaved farm edits.
- [ ] W1. Show weather source, farm name, nearby place or coordinates and observation time. Use a point inside the selected boundary. If the selected farm has no location, prompt to map it. With no selection request device location and offer manual choice if denied. Cancel stale responses on farm switch.
- [ ] W2. Check today's feed and daily field checklist separately. Validate local-date rollover, farm isolation, crop relevance, timestamps, stale data and saved completion after restarting.
- [ ] F1. Open Add new field as a single form with name, crop, declared area, optional details, map, search, GPS, editable corners and live calculated area. Preview before saving. Avoid duplicate or partial registrations on failure. Boundary preview currently assumes an existing farm ID, so support draft preview safely.
- [ ] F2. Keep declared and mapped acres separately. Use validated server-calculated mapped acres wherever an actual area is shown or used, falling back to declared area only when unmapped. Proposed warning threshold is at least 20% of declared area. Show both values and the difference, with Edit points and Use mapped area. Cover units, rounding, zero and invalid boundaries. Recalculate after edits.
- [ ] M1. Start with one authorized shop manager. They create, price, stock and archive products in a protected dashboard. Store a seller ID. Farmers see a backend catalog. Remove hardcoded stock and price duplication.
- [ ] M2. Route each offline-payment order to the responsible shop inbox. Notify the manager, confirm receipt to the buyer, track acceptance, dispatch, delivery, cancellation and payment collected separately. Preserve price snapshots and retry safety. Test stock races, unauthorized access, refunds or cancellation policies and buyer status history.
- [ ] L1. Add Telugu, Kannada and Punjabi first, then expand in reviewed batches to the remaining scheduled Indian languages. Cover registration, navigation, weather, feed, marketplace, alerts, email and AI responses. Test fonts, long labels, fallback, language persistence and native-speaker review.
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
