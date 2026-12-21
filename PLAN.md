# AgroAssist implementation plan

Start with one farmer and one sugarcane field. Keep each step independently testable. Use the web preview only for UI checks. Demonstrate monitoring with dated observations and label sample reports.

## Delivery status

Field registration, boundary editing, on-demand Sentinel-2 statistics, opt-in decline indicators, CPU screening, private scan history, text report export moderated community questions and the Groq advisor are integrated. See README for configuration and limits. Still pending are expert corrections to scans, stock and dispatch integration, labeled model validation, physical-device and load testing. The remaining table describes the original milestones.

## Original baseline

The mobile and web layouts, language and theme controls, farm editor, weather, checklist and cash-on-delivery checkout exist. The dashboard keeps checks on the device and the last scan in memory. The local demo simulates authentication, scans and chat. The API has separate MongoDB-backed routes for authentication, farm data and orders. The full AI pipeline still needs runtime testing. Community content is sample data.

## Work in order

| Step | Change | Pass condition |
| --- | --- | --- |
| 1 | Use one checkout and one private settings file | The backend reads Atlas and the Groq model list. No keys enter Git or Expo. |
| 2 | Connect Expo to FastAPI with development OTP | A new test farmer verifies a terminal code, completes signup, signs out and logs back in. An expired or reused code fails. |
| 3 | Verify farm data ownership | Save a profile and farm, reload and confirm another account cannot access them. |
| 4 | Capture a field boundary | Draw and edit a polygon on an attributed map. Check coordinate order, self-intersections and area before saving. |
| 5 | Retrieve one Sentinel-2 observation | Show the capture date and cloud-free area for a consented test field. Reject unusable imagery. |
| 6 | Compute and display NDVI | Mask clouds, shadows and invalid pixels. Compare red and near-infrared bands against a known sample. Show insufficient coverage for tiny or cloudy plots. |
| 7 | Track changes | Cache by field, boundary version and observation. Compare usable dates and flag unusual declines for inspection. |
| 8 | Validate the local leaf model | Test sugarcane images, low-confidence cases and unsupported crops. Persist private scan history and distinguish sample reports. |
| 9 | Connect the advisor | Use reviewed local guidance first. Limit Groq calls, handle quota errors, and check English, Marathi and Hindi answers. |
| 10 | Deliver alerts | Start with opt-in in-app alerts and deduplicate repeated observations. Leave SMS off unless separately enabled. |
| 11 | Add expert review and reports | Restrict access by role, record corrections and export dated reports. Train stress classifiers only after collecting validated labels. |
| 12 | Finish secondary features | Verify private order history, stock and offline payment status. Replace sample community posts with moderated records. |
| 13 | Test release readiness | Check device layouts, accessibility, weak networks, backups, authorization and load. Record measured performance against the SRS. |

## Cost and data boundaries

Keep OTP on the development console and use in-app notifications. Restrict console OTP to local testing. Keep paid embeddings disabled. Check plan limits before using hosted services. Prefer local processing, cache observations, avoid automatic retries on exhausted quotas and store only necessary image metadata in MongoDB. Ask before sending real messages or enabling billing. A satellite vegetation change is an inspection cue, not a disease diagnosis.
