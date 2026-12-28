# Attendance critical path changes

## Request and data flow

The employee app restores its refresh credential, renders the authenticated shell, and mounts Home. Home requests `attendance/me/status` first. Profile, leave, payroll, holiday, notification, and recent history widgets subscribe when the employee scrolls to them. The Attendance tab also uses status as its first request, then loads calendar, correction, and profile data. The separate `attendance/me?date=...` endpoint remains available for other clients; both employee punch views use the record included in status. Status reads the employee/date record and does not perform midnight cleanup. The existing scheduler closes old sessions at midnight and on application startup; check-in and check-out retain their targeted cleanup.

A punch obtains a GPS fix, saves an account-scoped pending key on the device, and sends the key and request ID through the Next.js gateway. Java receives the request after both gateway session validation and Java employee eligibility verification. The service validates the office geofence before a new write. It stores the key on the attendance session. A repeated key for the same employee and action returns the existing record; reusing a key for the other action is rejected. Mongo's existing unique `(employeeId, workDate)` index and document `@Version` protect competing writes to the same day. A new globally unique multikey index prevents the same key from being stored in different attendance documents, including documents for different employees. The service checks reuse within one document because MongoDB unique multikey indexes enforce uniqueness between documents, not among values in one document. The JVM lock map is bounded to 256 stripes; it is not the distributed correctness mechanism.

Punch keys remain with their attendance sessions for the same retention period as the attendance record. This permits late duplicate requests to be recognized without a separate expiring collection. Existing clients without a key retain the old transition contract; the database constraints still reject conflicting writes.

If a mobile punch times out, loses the network response, receives an unreadable response, or receives a conflict/server failure, the app looks up the exact operation key and then refreshes authoritative status. A matching recorded operation confirms success; another employee's operation cannot be returned because the lookup is scoped to the Java-verified employee. Otherwise the app retains the same key for a safe same-action retry. The pending key survives screen changes and application restarts for the same account. Corrupt saved punch state pauses punches instead of discarding the only operation key. In-flight responses from a previous signed-in account are rejected before they can update the current account's cache. Each retry obtains a new GPS fix; a duplicate key returns the original stored attendance without a second write.

Reconciliation distinguishes exact confirmation, unchanged state, a transition completed by another operation, unknown state, and a key/action mismatch. A competing check-in or check-out changes the attendance record while the losing key remains absent. The client rechecks that key after observing the changed record, then moves the obsolete pending operation into account-scoped SecureStore history and shows the new authoritative state without claiming the losing request succeeded. The key remains available in case a timed-out Java request finishes later. If either lookup fails, the key remains pending. For a previous company date, the client reads that day's attendance before comparing state. If no transition is found, it also archives the unresolved key so a new day's attendance remains available. It rechecks archived keys on later screen openings and removes one only when its exact operation is found. Logout and account switching leave unresolved keys in their own account's SecureStore slot. Existing single-slot keys are migrated when their owner signs in.

The status response now includes Java's configured `companyDate` and `companyTimeZone`. The app uses the server date for new punch identity and date-boundary decisions, and the server zone for display formatting. Asia/Kolkata remains a display fallback until status arrives or if the device cannot format the configured zone. These additions are backward-compatible response fields and require no new gateway route or infrastructure.

## Structural before and after

| Path | Before | After |
| --- | --- | --- |
| Home initial business requests | 8 (profile, status, today, balance, approved leave, holiday, unread count, payroll) | 1 (status); secondary widgets subscribe on scroll |
| Status attendance reads | old-session query plus date-in query and sometimes a second today lookup | one employee/date lookup |
| Status writes | possible cleanup and audit | none |
| Java status identity reads after filter | one employee lookup | none; filter supplies the verified employee ID |
| Status polling | every 15 seconds | every 60 seconds while active; refreshes on app resume |

These counts come from code paths, not timed production measurements. Device startup, p50/p95/p99 latency, Mongo checkout time, and cold-start improvement remain unmeasured without a running staging environment.

The Next.js gateway shares one Mongo client and connection promise per warm instance (default pool 0–20); Java has one configured client (default pool 2–30). Existing gateway authentication timing, Java actor timing, and slow Mongo command/checkout logs already provide correlated measurements. Pool limits were left unchanged because no connection utilization or checkout distribution was available. The gateway still checks the revocable session, user, and employee on each request; Java independently verifies the forwarded actor and employee eligibility. Replacing these checks with a signed assertion would require a tested revocation and key-rotation design, so this change only reuses the employee ID already verified by Java within the same request. The gateway's first employee request may also verify required auth indexes; its cold-start cost remains to be measured.

## Database migration and deployment

Production disables Spring Data automatic index creation. Before rollout, confirm the existing unique employee/date index and check legacy version fields. Spring Data's optimistic save matches the stored `version`; a record missing that field cannot be safely updated by the versioned application. The count below must be zero after the conditional backfill. Run the backfill in a controlled window with attendance writes paused, after taking a backup. It only changes documents missing `version` and is safe to repeat.

```javascript
db.attendance_records.getIndexes().find(i => i.name === "employee_work_date_unique")
db.attendance_records.countDocuments({ version: { $exists: false } })
db.attendance_records.updateMany({ version: { $exists: false } }, { $set: { version: NumberLong(0) } })
db.attendance_records.countDocuments({ version: { $exists: false } })
```

Run these duplicate-data preflights against the intended database before creating the index. Both aggregations must return no rows. The first detects duplicate employee/date records. The second detects duplicate punch keys across documents and repeated uses within one document; MongoDB's unique multikey index alone cannot detect the latter. Resolve any result before proceeding.

```javascript
db.attendance_records.aggregate([
  { $group: { _id: { employeeId: "$employeeId", workDate: "$workDate" }, records: { $addToSet: "$_id" } } },
  { $match: { "records.1": { $exists: true } } }
])
```

```javascript
db.attendance_records.aggregate([
  { $unwind: "$sessions" },
  { $unwind: "$sessions.punchRequestIds" },
  { $match: { "sessions.punchRequestIds": { $type: "string" } } },
  { $group: {
    _id: "$sessions.punchRequestIds",
    records: { $addToSet: "$_id" },
    uses: { $sum: 1 }
  } },
  { $project: { records: 1, documentCount: { $size: "$records" }, uses: 1 } },
  { $match: { $or: [ { documentCount: { $gt: 1 } }, { uses: { $gt: 1 } } ] } }
])
```

Create the index on a replica set before enabling mobile clients that send keys:

```javascript
db.attendance_records.createIndex(
  { "sessions.punchRequestIds": 1 },
  {
    name: "punch_request_unique",
    unique: true,
    partialFilterExpression: { "sessions.punchRequestIds": { $type: "string" } }
  }
)
```

Verify the exact key pattern, unique flag, and partial filter:

```javascript
const punchIndex = db.attendance_records.getIndexes().find(i => i.name === "punch_request_unique");
if (!punchIndex || punchIndex.key["sessions.punchRequestIds"] !== 1 || punchIndex.unique !== true ||
    punchIndex.partialFilterExpression?.["sessions.punchRequestIds"]?.$type !== "string") {
  throw new Error("punch_request_unique is missing or has the wrong definition");
}
printjson(punchIndex);
```

Existing records without request IDs are outside the partial index. Run the migration during a controlled deployment window and monitor index build duration and write errors. If index creation fails, stop the rollout; investigate the reported duplicate or index-build error and leave the existing clients and API in place. Do not delete or rewrite attendance data automatically. Deploy in this order: version preflight/backfill if needed, index, Java API, Next.js gateway, then mobile app. The Java header is optional for old clients. To roll back, release the prior mobile app, gateway, and Java API in that order. Leave the version backfill in place; reverting it would make versioned updates fail. The new fields and index may remain; only after all key-sending clients have been withdrawn, the index can be removed with `db.attendance_records.dropIndex("punch_request_unique")` if necessary. No new environment variable or pool-size change is required.

## Validation still required in staging

Run the mobile → gateway → Java → Mongo flow against a dedicated replica set. Exercise simultaneous check-in, simultaneous checkout, conflicting actions, timeout after a committed write, date rollover, GPS rejection, and secondary API failures. Record cold and warm time to attendance status, check-in and checkout latency, p50/p95/p99, Mongo command and checkout duration, error/timeout rates, and duplicate operation count at 1, 5, 10, 25, and 50 users. Do not run the load workload against production.

The reported holiday exception cannot be tied to this source checkout without the deployed commit and full stack trace. The current `HolidayService` date path has not been changed on speculation.
