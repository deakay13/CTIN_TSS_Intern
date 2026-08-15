# TKT Worklog attachment/correction migration

Run this migration before enabling the Worklog attachment/correction UI in a SharePoint environment.

Target list: `TSS_TicketActivities` (verify internal names on the target site first).

1. Enable native list attachments.
2. Add `IdempotencyKey` (Text, required after backfill, unique, indexed) and backfill existing rows as `legacy:<Id>`.
3. Add `LinksJson` (Multiple lines of text, plain text).
4. Add `PersistenceState` (Choice `Pending|Completed`, required after backfill, indexed) and backfill existing rows as `Completed`.
5. Add `WorklogCorrection` to the `ActivityType` choice values.
6. Add/activate `ticket.worklog.correct` in `TSS_PermissionActions` and associate it with the Team Lead permission set through the existing permission-set action mapping.
7. Re-read list/field metadata, verify payloads, and run the live smoke flow before enabling the feature.

The runtime schema contract is exported from `ticketSharePointSchema.ts`. It does not mutate SharePoint implicitly. The repository snapshot from 2026-08-12 showed the existing ActivityType choices (`Worklog`, `Assign`, `Status`, `Escalate`, `Approval`) and did not yet show the three new fields; therefore this migration remains a deployment prerequisite.
