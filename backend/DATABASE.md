# MongoDB ownership and migration guide

Use BSON ObjectId for farmer and farm references inside MongoDB. Serialize IDs as strings for API responses and token subjects. Always derive the owner from authentication. A client-provided farm ID must also match the authenticated owner. Use UTC for persisted times and convert to local time for display and scheduling.

| Collection | Ownership and references | Time fields and constraints |
|---|---|---|
| farmers | ObjectId _id, optional active_farm_id points to an owned farms._id. Embedded farm is the older profile fallback. | created_at, updated_at, unique phone |
| farms | ObjectId farmer_id. Boundaries use longitude then latitude. | checked_at, readings[].date, version for stale writes. Unique farmer_id and name_key. No general creation timestamp yet. |
| disease_detections | ObjectId farmer_id, optional farm_id. Older records without a field remain in owner history. | detected_at |
| orders | ObjectId farmer_id for new receipts. Also read the legacy lowercase hex string. | created_at, unique farmer_id and request_id. Never replace a receipt on retry. |
| questions | ObjectId farmer_id and optional reviewer_id. Published entries are shared. | created_at, reviewed_at |
| otp_store | Phone key before authentication, challenge_id for verification. | created_at with TTL. Enforce expiry during verification too. |
| conversation_memory | Existing user_id is the string representation of the authenticated ID. Keep this separate key contract until its own migration. | updated_at, expires_at with TTL |
| advisories | Index on farmer_id and created_at. No verified active writer. Inspect stored types before assuming a schema. | created_at index |
| ndvi_jobs and mail_jobs (planned) | subject_id should be the farm or farmer ObjectId respectively. Queue _id combines reporting day and subject as text. | day in IST, due and finished_at in UTC |

## Manual NDVI refresh reservations

An optional internal `farms.refresh_claim` stores a random `token` and UTC `expires_at`. Existing documents need no migration or additional index. Deploy all monitoring writers together because older versions ignore claims.

The repository matches the farm ID, authenticated owner and version in one conditional update. It requires an absent or expired claim and a missing, null or at least 12-hour-old `checked_at`. A competing request rechecks for a fresh result or receives HTTP 423 while work is pending. Version conflicts use 409. The successful response contains no claim.

The provider has a 120-second total budget. A matching unexpired token allows one update to publish the newest 60 distinct dates, set completion time and remove the claim. Failure cleanup matches the token. Boundary saves increment the version and clear the old claim. A stopped worker's claim becomes replaceable after three minutes on the next request. Keep API clocks synchronized. Never create a TTL index on this field because MongoDB would delete the whole farm.

## Order rollout

The previous order API wrote text IDs. MongoDB treats text and ObjectId as distinct unique-index keys. A mixed fleet of old and new writers could create two receipts. Stop checkout writes and drain old API instances before enabling the new version. Do not roll a string-only reader back into service while ObjectId orders exist.

1. Keep an encrypted, restorable snapshot outside Git. Restore to an isolated test database. Never copy personal data into test fixtures or logs.
2. From backend, run the following against an uncompressed, consistent mongodump directory containing farmers.bson and orders.bson. The tool reads files only, prints aggregate counts and exits nonzero for conflicts. Memory use grows with the number of farmers and checkout keys.

   ```powershell
   .venv/Scripts/python -m app.db.order_audit "D:\private-backup\agroassist"
   ```

3. Resolve missing owners, invalid IDs, missing request keys and duplicate owner/request pairs manually. Never merge or delete receipts automatically. Keep dual reads if a conversion is unnecessary.
4. For an approved conversion on the copy, preserve each original BSON ID type. Match both receipt ID and old owner when converting. Verify exactly one match per change, unchanged per-owner counts and totals, matching receipt IDs on retry, and empty history for unrelated accounts. Re-run the audit and expect zero candidates.
5. Rehearse rollback on the copy using the saved old values and compare every document with the snapshot. On any mismatch keep writes paused. Restore the snapshot only if no later writes would be lost. Otherwise reconcile later writes first.

The disposable unit test covers a synthetic conversion and reversal. The real snapshot, MongoDB server behavior and production rollout still require separate validation. No application startup routine converts saved orders.

## Pagination and index evaluation

Deploy the API first. Append /page to the existing farms, orders, predictions/history and community GET paths. The original paths remain available. Send limit (1–50, default 20) and the previous response’s next ID as after. Keep filters and focus unchanged. A null next ends the list. If a cursor disappears or leaves the authorized scope, the server returns 409. Restart from page one. Pages are live views, not snapshots.

On a disposable local restore named agroassist_restore with the original indexes, run the following from backend using a test owner and their field. The second invocation creates candidate indexes on the copy only.

```powershell
.venv/Scripts/python -m app.db.page_indexes $owner $farm
.venv/Scripts/python -m app.db.page_indexes $owner $farm --install-candidates
```

Compare documents and keys examined for the same number of results. Also inspect deep pages and blocking sorts before deciding which indexes justify their storage and write cost. Preserve all unique constraints. No candidate is installed by application startup.
