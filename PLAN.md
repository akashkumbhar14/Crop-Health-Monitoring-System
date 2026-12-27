# AgroAssist improvement plan

The following work remains for a reliable demonstration and production pilot. The user reported incorrect NDVI output, unreliable conversations, inconsistent disease predictions, missing administration and market problems. Reproduce each issue with staging data before changing behavior.

| Priority | Work | Acceptance criteria |
|---|---|---|
| 1 | NDVI and farm monitoring | Verify selected boundary, provider response, cloud coverage, dates, cached values and comparison. Show unavailable data clearly. Test two separate farms and a cloudy scene. |
| 2 | Disease screening | Verify model file, preprocessing and class mapping against labeled sugarcane photos. Measure per-class precision and recall on held-out images. Show uncertainty and expert review guidance. |
| 3 | Community conversations | Test two accounts, permissions, question approval and replies. Decide whether private real-time chat or public moderated threads are required. Add conversation storage, pagination and delivery status if private chat is needed. |
| 4 | Admin and market | Define admin roles and server-side authorization. Add product and stock management, order assignment, status updates and audit history. Test offline payment and concurrent orders. |
| 5 | Daily reports | Verify scheduler activation, eligibility, provider limits, retries and duplicate suppression. Test with a staging account before enabling delivery. |
| 6 | Release verification | Test six languages, accessibility, physical Android installation, permission denial and Render deployment. Record evidence for each acceptance test. |

## Completed review

- [x] Align scheduled reports and mobile alerts on the last 30 complete UTC days and a 0.15 comparison threshold. Cover missing, stale, future and boundary readings in tests.
- [x] Document the active AI path, separate research pipeline, algorithms and deployment in [one guide](TECHNICAL_SETUP.md).

## Delivery checklist

- [ ] Reproduce NDVI issue with dates and a sample boundary.
- [ ] Evaluate disease screening with labeled photos.
- [ ] Verify community two-account workflow.
- [ ] Implement authorized admin and inventory workflows.
- [ ] Verify order fulfillment and daily report delivery.
- [ ] Run staging acceptance tests and document results.

This plan records future work. Acceptance criteria require validation before marking complete.
