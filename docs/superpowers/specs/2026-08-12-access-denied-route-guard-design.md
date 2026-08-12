# Access-denied route guard synchronization

## Goal

Use the shared `src/core/ui/AccessDenied` view consistently when an authenticated user has been evaluated and denied access to a protected page. Preserve a distinct technical-error state when permission resolution fails.

The change also closes the missing MDM page-entry checks by enforcing the existing MDM view/import action codes before protected page components mount.

## Scope

### Standardize existing denial branches

- ADM route guard in `src/webparts/tss/Tss.tsx`.
- ADM page fallback in `src/features/supportOrganization/pages/AdmHubPage.tsx`.
- Reporting dashboard route in `src/webparts/tss/composition/modules/platformModule.tsx`.
- Intake route guard in `src/features/intakeRequest/components/IntakeAccessContext/IntakeAccessContext.tsx`.

### Add MDM route-entry authorization

The MDM composition module will guard each page with its existing action code:

| Route | Required action |
| --- | --- |
| `supportProjects` | `mdm.project.view` |
| `assets` | `mdm.device.view` |
| `supportCategories` | `mdm.customer.view` |
| `importReconciliation` | `mdm.import.execute` |

### Explicitly unchanged

- `src/core/ui/AccessDenied` remains read-only.
- TKT, FRM, and SLA guards retain their existing behavior.
- `SupportOrganizationPage` remains a read-only-capable page; its operation-level restriction is not converted to a full-page denial.
- Existing service/repository authorization remains authoritative. Route guards are an additional page-entry boundary, not the only authorization boundary.

## State model

Every affected permission gate distinguishes four states:

1. Permission resolution pending: render `PageState kind="loading"`.
2. Permission resolution failed: render `PageState kind="error"`; expose retry when the owning context already provides a retry callback.
3. Permission resolution succeeded but the required action is denied: render the shared `AccessDenied` component.
4. Permission resolution succeeded and the required action is granted: render the protected child page.

A failed resolver must never be reported as an access denial. Protected children must not mount while permission state is pending, failed, or denied.

## Component design

### ADM

`AdmRouteGuard` reads `useAdmAccess`. Its conditions become separate branches for loading, resolver error, and `!access.hasAnyAccess`. `AdmHubPage` preserves its page layout and applies the same distinction to its internal fallback so direct rendering remains safe and visually consistent.

### Reporting

`ReportDashboardRoute` continues to own asynchronous resolution. Its current combined `error || denied` branch is split: resolver failure uses `PageState`; a resolved access object without `report.view` uses `AccessDenied`.

### Intake

`IntakeRouteGuard` replaces inline styled status elements with core UI. The context-owned `reload` callback is supplied to the error state. A resolved snapshot lacking `intake.read` uses `AccessDenied`.

### MDM

`mdmModule.tsx` defines a small composition-local `MdmRouteGate`. It reads the existing `MdmAccessContext` and accepts one `MdmPermissionActionCode`. The module wraps each MDM route element with the mapped action code.

The gate belongs in the webpart composition layer because it composes feature access state with route elements. It does not introduce a dependency from MDM feature code back to the webpart.

## Accessibility and responsive behavior

No new visual system or layout is introduced. Denied states inherit the shared component's text, icon, focusable home action, and responsive sizing. Loading and error states continue to use `PageState`.

## Verification

Focused tests will establish that:

- loading states do not render protected children;
- resolver failures render an error state, not `AccessDenied`;
- denied states render the shared access-denied title/message and do not render protected children;
- granted states render protected children;
- every MDM route is mapped to its intended action code;
- existing TKT/FRM access-control tests remain passing.

After focused tests, run the applicable TypeScript/test verification and inspect the final diff. Browser visual QA is only required if the shared component itself or layout styling changes; neither is in scope.

## Preserved contracts

| Contract | Preserved behavior |
| --- | --- |
| Permission and actor scope | Existing access contexts/resolvers and action codes remain authoritative. |
| Data and SharePoint payload | No repository, query, mapper, serializer, or payload changes. |
| API/public props | Existing page contracts remain unchanged; only composition wrappers/imports are added. |
| Route/deep link | Route keys and paths are unchanged; direct navigation is evaluated before child mounting. |
| Mutation/side effects | Protected page children do not mount when denied; existing service authorization remains unchanged. |
| UI/accessibility/responsive | Reuse existing `AccessDenied` and `PageState`; no core or SCSS edits. |

