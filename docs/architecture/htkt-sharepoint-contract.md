# HTKT SharePoint Data Contract

This contract records the SharePoint List configuration used by CTIN-TSS. The current-state source is [the verified SharePoint snapshot](../../.docs/knowledge/sharepoint/tss-sharepoint-current-state.md); the environment owner configures each current List through the corresponding `TSS_*_LIST_TITLE` variable.

## Common rules

- Every list has SharePoint `Id`, `Created`, `Modified`, `Author`, and `Editor` enabled.
- Lookup fields store ID-based relationships. Business keys (`Code`, `TicketNumber`, `SerialNumber`) are indexed and unique where stated.
- Date/time fields store UTC ISO values. The UI renders values in `TSS_TIME_ZONE`.
- `TSS_TicketActivities` is the current activity model; do not recreate `TicketEvents`.
- Site/list permissions remain the enforcement boundary. Application RBAC uses the current permission, team and scope Lists rather than a `SupportStaffProfiles` List.

## List title configuration

| Environment variable | Purpose |
| --- | --- |
| `TSS_HRM_SUPPORT_CENTER_DEPARTMENT_CODE` | HRM department code used as the root of the TTTK organisation tree |
| `TSS_EMPLOYEES_LIST_TITLE` | `TSS_Employees` |
| `TSS_SUPPORT_TEAMS_LIST_TITLE` | `TSS_SupportTeams` |
| `TSS_TEAM_MEMBERS_LIST_TITLE` | `TSS_TeamMembers` |
| `TSS_TEAM_SCOPES_LIST_TITLE` | `TSS_TeamScopes` |
| `TSS_PERMISSION_ACTIONS_LIST_TITLE` | `TSS_PermissionActions` |
| `TSS_PERMISSION_SETS_LIST_TITLE` | `TSS_PermissionSets` |
| `TSS_PERMISSION_ASSIGNMENTS_LIST_TITLE` | `TSS_PermissionAssignments` |
| `TSS_CUSTOMERS_LIST_TITLE` | `TSS_Customers` |
| `TSS_PROJECTS_LIST_TITLE` | `TSS_Projects` |
| `TSS_DEVICES_LIST_TITLE` | `TSS_Devices` |
| `TSS_DEVICE_REPLACEMENTS_LIST_TITLE` | `TSS_DeviceReplacements` |
| `TSS_SEVERITY_LIST_TITLE` | `TSS_Severity` |
| `TSS_SLA_DEFINITIONS_LIST_TITLE` | `TSS_SLADefinitions` |
| `TSS_SLA_WARNINGS_LIST_TITLE` | `TSS_SLAWarnings` |
| `TSS_BUSINESS_CALENDARS_LIST_TITLE` | `TSS_BusinessCalendars` |
| `TSS_BUSINESS_CALENDAR_DAYS_LIST_TITLE` | `TSS_BusinessCalendarDays` |
| `TSS_PROJECT_SLA_MAPPINGS_LIST_TITLE` | `TSS_ProjectSLAMappings` |
| `TSS_TICKET_SLA_LIST_TITLE` | `TSS_TicketSLA` |
| `TSS_TICKET_SLA_EVENTS_LIST_TITLE` | `TSS_TicketSLAEvents` |
| `TSS_FORM_TEMPLATES_LIST_TITLE` | `TSS_FormTemplates` |
| `TSS_FORM_FIELDS_LIST_TITLE` | `TSS_FormFields` |
| `TSS_FORM_RESPONSES_LIST_TITLE` | `TSS_FormResponses` |
| `TSS_EMAIL_TEMPLATES_LIST_TITLE` | `TSS_EmailTemplates` |
| `TSS_TICKETS_LIST_TITLE` | `TSS_Tickets` |
| `TSS_TICKET_ACTIVITIES_LIST_TITLE` | `TSS_TicketActivities` |
| `TSS_TICKET_PARTICIPANTS_LIST_TITLE` | `TSS_TicketParticipants` |
| `TSS_EMAIL_SUGGESTIONS_LIST_TITLE` | `TSS_EmailSuggestions` |
| `TSS_INTAKE_REQUESTS_LIST_TITLE` | `TSS_IntakeRequests` |
| `TSS_INTAKE_ATTACHMENTS_LIST_TITLE` | `TSS_IntakeAttachments` |
| `TSS_INTEGRATION_LOGS_LIST_TITLE` | `TSS_IntegrationLogs` |
| `TSS_NOTIFICATION_LOGS_LIST_TITLE` | `TSS_NotificationLogs` |
| `TSS_REPORT_SAVED_VIEWS_LIST_TITLE` | `TSS_ReportSavedViews` |
| `TSS_REPORT_SUMMARY_LIST_TITLE` | `TSS_ReportSummary` |

## Legacy draft schemas

> **Warning:** The sections below describe an earlier draft and are not the current SharePoint contract. Do not create or configure these legacy Lists. Use the verified snapshot and SRS-derived List documents for implementation.

### SupportStaffProfiles

| Internal name | Type | Required | Indexed | Meaning |
| --- | --- | --- | --- | --- |
| `Employee` | Person | yes | yes | Authoritative CTIN identity |
| `Roles` | Choice multi | yes | no | Dispatcher/L1/L2/L3/RegionalLead/OperationsManager/ExecutiveReader |
| `HomeRegion` | Choice | yes | yes | North, Central, South |
| `PermittedRegions` | Choice multi | yes | no | Authorized operating regions |
| `SupportLevel` | Choice | no | no | L1, L2, L3 |
| `IsActive` | Yes/No | yes | yes | Deny access when false |

### HrmEmployeeDirectory and SupportStaff

`HrmEmployeeDirectory` is a TSS projection of `LST_Departments`, not an HRM source of truth. Synchronization reads the configured centre department and all descendants, then derives people from `Manager`, `DeputyManager`, `Members`, and `Collaborators`. It never writes to HRM or reads `LST_Employees`.

| HrmEmployeeDirectory internal name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `EmployeeKey` | Single line text | yes | Stable normalized email identity; unique |
| `Email` | Single line text | yes | Employee email snapshot |
| `DisplayName` | Single line text | yes | Employee display name snapshot |
| `DepartmentsJson` | Multiple lines text | yes | Department id/code/name memberships from HRM |
| `MembershipTypesJson` | Multiple lines text | yes | Manager, DeputyManager, Member and/or Collaborator memberships |
| `IsInTttk` | Yes/No | yes | False when the person no longer appears under the HRM root |
| `LastSyncedAt` | Date/time | yes | Most recent HRM synchronization timestamp |
| `SyncState` | Choice | yes | Synced, RemovedFromHrm, MissingEmail or Error |

| SupportStaff internal name | Type | Required | Meaning |
| --- | --- | --- | --- |
| `EmployeeKey` | Single line text | yes | Reference to the TSS directory business key; unique |
| `EmailSnapshot` | Single line text | yes | Immutable employee email at allocation time |
| `DisplayNameSnapshot` | Single line text | yes | Immutable employee name at allocation time |
| `OrganizationRole` | Choice | yes | CenterLeader, RegionalLeader, Coordinator or SupportEngineer |
| `SupportLevel` | Choice | no | L1, L2 or L3 when applicable |
| `SupportedRegions` | Choice multi | yes | North, Central and/or South coverage |
| `IsActive` | Yes/No | yes | Whether the allocation is currently in force |
| `EffectiveFrom` | Date/time | yes | Allocation effective start |
| `EffectiveTo` | Date/time | no | Allocation effective end |
| `Note` | Multiple lines text | no | Operational note |
| `ConfiguredByEmail` | Single line text | yes | Actor who made the allocation decision |
| `ConfiguredAt` | Date/time | yes | Allocation decision timestamp |

### SupportProjects

| Internal name | Type | Required | Indexed | Meaning |
| --- | --- | --- | --- | --- |
| `Code` | Single line text | yes | unique | Immutable business key |
| `CustomerName` | Single line text | yes | yes | Customer display name |
| `OwningRegion` | Choice | yes | yes | Regional operational owner |
| `CustomerServiceStartAt` | Date/time | yes | no | Start of CTIN customer obligation |
| `CustomerServiceEndAt` | Date/time | yes | yes | End of CTIN customer obligation |
| `VendorServiceStartAt` | Date/time | no | no | Start of vendor entitlement |
| `VendorServiceEndAt` | Date/time | no | yes | End of vendor entitlement |
| `IsActive` | Yes/No | yes | yes | Eligible for new tickets |

### SlaPolicies

| Internal name | Type | Required | Indexed | Meaning |
| --- | --- | --- | --- | --- |
| `Code` | Single line text | yes | unique | Policy business key/version |
| `SupportProject` | Lookup SupportProjects | yes | yes | Project scope |
| `Severity` | Choice | yes | yes | Ticket severity |
| `CalendarType` | Choice | yes | no | 24x7 or named business calendar |
| `ResponseMinutes` | Number | yes | no | First response target |
| `OnsiteMinutes` | Number | no | no | Onsite target |
| `WorkaroundMinutes` | Number | no | no | Temporary-restoration target |
| `ResolutionMinutes` | Number | no | no | Resolution target |
| `UpdateMinutes` | Number | no | no | Customer update cadence |
| `WarningPercent` | Number | yes | no | Initial warning percentage |
| `RiskPercent` | Number | yes | no | At-risk percentage |
| `Version` | Number | yes | no | Immutable selected version |
| `IsActive` | Yes/No | yes | yes | Eligible for triage |

### Assets

| Internal name | Type | Required | Indexed | Meaning |
| --- | --- | --- | --- | --- |
| `AssetCode` | Single line text | yes | unique | Asset business key |
| `SupportProject` | Lookup SupportProjects | yes | yes | Project relationship |
| `SerialNumber` | Single line text | yes | unique | Vendor serial |
| `VendorName` | Single line text | no | yes | Vendor/manufacturer |
| `PartNumber` | Single line text | no | no | Vendor part number |
| `InstallationLocation` | Multiple lines text | no | no | Physical location |
| `WarrantyEndAt` | Date/time | no | yes | Warranty end |
| `Status` | Choice | yes | yes | Operating, Replaced, Returned, Retired |

### Tickets and TicketEvents

`Tickets` is the current state projection. `TicketEvents` is the immutable audit source. A ticket command updates one projection row and appends one event; an error adding the event is reported and reconciled as an incomplete operation.

| Tickets internal name | Type | Required | Indexed |
| --- | --- | --- | --- |
| `TicketNumber` | Single line text | yes | unique |
| `Source` | Choice | yes | yes |
| `Severity` | Choice | yes after triage | yes |
| `Status` | Choice | yes | yes |
| `SupportProject` | Lookup SupportProjects | yes after triage | yes |
| `Asset` | Lookup Assets | no | yes |
| `Owner` | Person | no before assignment | yes |
| `OwningRegion` | Choice | yes | yes |
| `SlaPolicy` | Lookup SlaPolicies | yes after triage | yes |
| `SlaPolicyVersion` | Number | yes after triage | no |
| `SlaJson` | Multiple lines text | yes after triage | no |
| `ResponseDueAt` | Date/time | no | yes |
| `ResolutionDueAt` | Date/time | no | yes |
| `SlaState` | Choice | yes | yes |
| `Summary` | Multiple lines text | yes | no |
| `ResolutionSummary` | Multiple lines text | required for Resolved/Closed | no |
| `ClosedAt` | Date/time | required for Closed | yes |

`SlaJson` stores the pinned policy code/version/thresholds, every target clock, pause reason and due date. It is a ticket projection, never a replacement for the append-only `TicketEvents` audit trail.

| TicketEvents internal name | Type | Required | Indexed |
| --- | --- | --- | --- |
| `Ticket` | Lookup Tickets | yes | yes |
| `EventType` | Choice | yes | yes |
| `OccurredAt` | Date/time | yes | yes |
| `ActorEmail` | Single line text | yes | yes |
| `PreviousValueJson` | Multiple lines text | no | no |
| `NewValueJson` | Multiple lines text | no | no |
| `Note` | Multiple lines text | no | no |
| `Visibility` | Choice | yes | yes |
