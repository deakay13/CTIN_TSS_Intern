# INT email template auto-selection and reply architecture

## Goal

Make the INT email-reply form automatically display the best matching Published
FRM email template while preserving an explicit manual override. Refactor the
reply use case so React components only render injected state/actions and do not
construct FRM repositories, SharePoint repositories, or email transports.

The completed flow must also report email-send outcomes truthfully and update
the existing SharePoint `IsReply` field consistently from both the Intake page
and the post-conversion Ticket detail route.

## Confirmed decisions

- FRM remains the source of truth for email templates.
- The reply use case always requests the `Acknowledgement` template type.
- The best template is selected automatically on first load.
- Users may select another eligible Published template and may edit the rendered
  subject/body before sending.
- No new `IsReply` column is added. INT continues to map the existing SharePoint
  `IsReply` field to `IIntakeRequest.isReplied`.
- The implementation may change all affected internal files and contracts when
  needed to restore the repository's layer boundaries, but unrelated features
  are not refactored.

## Scope

### Included

- FRM runtime candidate discovery, ranking, rendering, and ambiguity reporting.
- An INT-owned email-reply contract, orchestration service, and ViewModel.
- A composition-layer adapter connecting the INT contract to the FRM runtime.
- A composition-owned post-conversion extension replacing the current direct
  `TKT -> INT` component import.
- Dependency injection into both Intake and Ticket detail routes.
- Explicit Customer and Project codes in the Intake read model so matching does
  not parse display labels or mistake numeric lookup IDs for FRM scope keys.
- Truthful handling of the boolean result returned by Power Automate.
- Consistent `IsReply=true` persistence after a successful email transport.
- Loading, error/retry, ambiguous-selection, empty, sending, success, and
  partial-success UI states.
- Focused regression tests and responsive checkpoints.

### Explicitly excluded

- Incoming-email/webhook ingestion and duplicate detection.
- FRM template authoring, publishing, or authorization UI.
- New SharePoint fields or list-schema changes.
- General notification-system or Power Automate redesign.
- Changes under `src/core`.

## Architecture

The feature follows the repository's responsibility flow and uses a
consumer-owned port at the cross-feature boundary:

```text
IntakePage / composition-owned Ticket detail extension
  -> IntakeEmailReplyModal
  -> useIntakeEmailReplyVM
  -> IntakeEmailReplyService
     -> IIntakeEmailTemplateGateway
        -> composition adapter
        -> FRM RuntimeEmailTemplateService
        -> IEmailTemplateRepository
     -> injected email sender
     -> IIntakeCommandRepository
     -> IIntakeLogRepository
```

INT, TKT, and FRM do not import one another for this use case. The webpart
composition adapter/extension is the only unit that joins their contracts.

`IntakeEmailReplyModal` no longer accepts `WebPartContext`. It receives an
INT-owned reply runtime and a normalized reply context. This removes all
repository and transport construction from the component.

## INT contracts and service

INT introduces a narrow contract containing:

- a normalized reply context with recipient, reference number, summary,
  description, verified scope keys, status/severity, and supported resolution
  variables;
- a rendered template option with a unique selection key, display name, scope
  description, subject, and body;
- a prepared choice set containing all eligible options, an optional recommended
  key, and an optional ambiguity warning;
- a template gateway that prepares this choice set;
- an email sender whose boolean result is authoritative;
- an email-reply result that distinguishes clean success from an email that was
  sent but whose INT tracking update failed.

`IntakeEmailReplyService` owns the use case:

1. Ask the template gateway for rendered choices.
2. Validate recipient, selected template, subject, and body before sending.
3. Send through the injected transport.
4. Treat `false` from the transport as failure; never show success in this case.
5. On transport failure, write a failed notification log on a best-effort basis
   and leave `IsReply` unchanged.
6. On transport success, set `IsReply=true` when an Intake ID exists and write a
   success notification log.
7. If the email was sent but the tracking update fails, return partial success.
   The UI states that the email was sent, warns that tracking was not updated,
   and disables another send to prevent an accidental duplicate.

Logging failure alone does not change the email result. The log records the
selected template key/scope with the recipient metadata without changing the
SharePoint schema.

Closing or cancelling the modal has no persistence side effect. In particular,
it does not write `IsReply=false`.

## FRM runtime selection

The existing FRM precedence remains authoritative:

1. `Customer`
2. `Project`
3. `TicketType`
4. `Severity`
5. `Status`
6. `Default`

Only templates that are `Published`, have type `Acknowledgement`, and whose
non-default scope exactly matches a verified context key are eligible. Within a
scope rank, lower `Priority` wins.

The resolver policy exposes its sorted eligible-candidate operation so the
single-template resolver and manual-choice preparation share one filtering and
ordering implementation. `RuntimeEmailTemplateService` adds a choice-preparation
operation that loads the repository once and renders every eligible candidate
using the same validation and variable policy as `resolveAndRender`.

- With one unambiguous winner, its key is returned as the recommendation.
- With equal top scope and priority, all eligible choices are returned but no
  option is auto-selected; an ambiguity warning asks the user to choose.
- With no eligible template, the existing `NO_TEMPLATE` error is preserved.
- Draft, Archived, mismatched, invalid, or unsafe templates are never selectable.
- Existing `resolveAndRender` behavior and TKT adapter behavior remain backward
  compatible.

Each runtime choice has a unique stable UI key. Persisted SharePoint item ID is
preferred; the FRM identity plus deterministic template metadata is used only
for non-persisted mock/test candidates.

## Context mapping

### Intake page

`IntakeODataMapper` maps `SuggestedCustomerId/CustomerCode` and
`SuggestedProjectId/ProjectCode` into explicit optional fields on
`IIntakeRequest`. These verified codes are passed as FRM Customer/Project keys.
The mapper continues to use the expanded lookup child fields already selected
by `IntakeRequestRepository`; no new SharePoint query is required.

The Intake reply context uses:

- converted Ticket code when available, otherwise the Intake request number;
- Intake subject/body as `Summary` and `IssueDescription`;
- sender name/email as requester values;
- verified Customer/Project codes, Ticket type, and Severity code.

INT status is not treated as a Ticket Status scope key. The status key is omitted
unless an actual Ticket status is available, preventing `Confirmed` from being
incorrectly matched against TSS Ticket status choices.

### Ticket detail

The post-conversion route maps the loaded Ticket model directly:

- Ticket number, summary, description, requester, status, severity, ticket type;
- Customer and Project snapshot codes when available;
- assignee email, root cause, workaround, and resolution values.

Missing verified scope keys are omitted, so resolution naturally falls through
to the next matching scope and ultimately `Default`.

## Composition and runtime availability

The webpart composition layer creates the FRM-to-INT adapter from
`runtime.frm.services.runtimeEmailService` and builds the INT reply service with
the Power Automate sender plus INT command/log repositories.

The current Ticket `DetailPage` import of `IntakeEmailReplyModal` is removed.
TKT instead exposes a neutral detail-extension render contract that receives the
loaded Ticket. A composition-owned post-conversion extension handles the
`autoReplyFromIntake` query parameter, maps the Ticket to the INT reply context,
renders the INT modal, and performs the existing navigation after success. This
keeps route integration in composition while leaving TKT unaware of INT.

An INT-owned runtime state maps FRM's `loading`, `ready`, and `error` states and
its retry callback. It is passed through:

- `platformModule -> IntakeRoutePage -> IntakePage`; and
- `tktModule -> TicketDetailRoutePage -> DetailPage`.

Opening the modal while FRM is loading shows loading feedback. FRM failure shows
a Vietnamese error with a retry action. The form cannot send until a rendered
template has been selected.

## ViewModel and UI behavior

`useIntakeEmailReplyVM` owns controlled form state and asynchronous effects.
Every open starts a fresh session:

1. Prefill recipient values and clear messages/previous choices.
2. Wait for a ready injected runtime, then prepare template choices.
3. Auto-select and render the recommended choice when one exists.
4. Leave selection empty and show a warning when top candidates are ambiguous.
5. Let an explicit dropdown change replace subject/body with the newly rendered
   option using the current session data.
6. Preserve manual subject/body edits after initial resolution; unrelated
   rerenders or late stale requests must not overwrite them.

The load effect uses `AbortController` or an equivalent disposed guard so closing
the modal, changing the target, or retrying cannot apply a stale response.

The dropdown contains only eligible choices and labels each option with its name
and scope. Subject and body remain editable. The send button is disabled while
loading/sending, without a selected template, or after any successful transport.
Errors and warnings use the existing accessible `InlineAlert`; visible labels,
loading feedback, and disabled/loading submit feedback remain present.

A clean success may retain the existing short auto-close behavior. Partial
success remains visible until the user closes the modal so its tracking warning
is not lost.

## Error semantics

| Condition | User-visible result | May send? |
| --- | --- | --- |
| FRM runtime loading | Loading message | No |
| FRM runtime unavailable | Error and retry | No |
| No Published eligible template | Configuration error and retry | No |
| Equal top candidates | Warning and manual selection | After selection |
| Template validation/render failure | Configuration error | No |
| Missing recipient/subject/body | Local field/summary validation | No |
| Power Automate returns `false` or throws | Send failure; `IsReply` unchanged | Retry allowed |
| Email sent; `IsReply` update fails | Partial success warning | No duplicate send |
| Email and tracking succeed | Success | No duplicate send |

## Accessibility and responsive behavior

The existing light Fluent UI v8 visual language and core fields/buttons are
reused. No new color system, font, animation system, or icon-only action is
introduced. Alerts remain text-based and do not rely on color alone.

The modal content remains a single responsive vertical form with no fixed-width
child. Verification covers mobile (`<=768px`), tablet (`769-1024px`), and desktop
(`>=1025px`) checkpoints, ensuring labels, dropdown, editable fields, alerts,
and footer actions remain visible without horizontal scrolling.

## Verification

### FRM policy/service tests

- Published candidates are filtered and sorted by the canonical precedence and
  priority rules.
- Draft/Archived and mismatched scope templates are excluded.
- Unique winner is recommended and all eligible alternatives are rendered.
- Equal top candidates produce no recommendation and preserve manual options.
- No candidate retains `NO_TEMPLATE` behavior.
- Unsafe/invalid variables remain blocking.
- Existing `resolveAndRender` and TKT adapter tests remain passing.

### INT service/ViewModel/component tests

- Opening auto-selects the best option and fills subject/body.
- Manual option selection rerenders that option and still permits editing.
- A late/stale load cannot overwrite the current target or manual edits.
- Runtime loading, runtime error/retry, no-template, ambiguity, and empty states
  expose the intended UI and send-button state.
- A `false` transport result is treated as failure and never sets `IsReply=true`.
- A successful transport updates `IsReply=true` from both call paths.
- Tracking-update failure is partial success and cannot trigger a duplicate send.
- Cancel performs no SharePoint write.

### Mapping/composition tests

- Intake lookup codes are mapped from expanded child fields.
- Both platform and TKT modules inject the same INT reply runtime contract.
- Ticket detail invokes the neutral extension hook without importing INT, and
  the composition extension preserves the `autoReplyFromIntake` deep link.
- Ticket and Intake context mapping use verified scope keys and supported
  variables.

After focused tests, run TypeScript/build verification, relevant existing test
suites, `git diff --check`, and final diff review. Perform the three responsive
checkpoints when a runnable local UI is available; otherwise record the exact
environment limitation and retain component-level responsive checks.

## Preserved contracts

| Contract | Preserved behavior |
| --- | --- |
| FRM source of truth | Published FRM templates and existing scope precedence remain authoritative. |
| Template safety | Existing whitelist, validation findings, and blocking rules are reused. |
| SharePoint schema | Existing lists and fields are used; no new column is required. |
| `IsReply` meaning | `false` means no confirmed successful reply; `true` is written only after email transport success. |
| Incoming email | Intake ingestion behavior is unchanged. |
| Core UI/services | `src/core` remains read-only; existing UI and Power Automate service are injected. |
| Routes | Intake and Ticket paths/deep links are unchanged. |
