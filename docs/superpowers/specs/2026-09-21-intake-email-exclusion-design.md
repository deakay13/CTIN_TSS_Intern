# Intake Email Exclusion Design

> **Date:** 2026-09-21  
> **Design status:** Draft for user review  
> **Module:** Intake / ADM  
> **Implementation status:** Not started

## 1. Purpose

Allow users to maintain a list of sender email addresses and domains that the
organization does not want to receive as support intake. The Intake page adds
an actionable tab that gathers matching requests so users can review and
reject selected requests efficiently.

The feature does not automatically delete, reject, or mutate an Intake request
merely because its sender matches a rule.

## 2. Confirmed Product Decisions

- Rules support an exact email address and a domain.
- A domain rule matches the domain itself and all subdomains.
- Matching is case-insensitive and ignores surrounding whitespace.
- Only actionable Intake requests appear in the new tab.
- Matching is dynamic and retroactive: changing an active rule immediately
  changes the tab result after data refresh without rewriting Intake records.
- Bulk rejection operates only on explicitly selected items on the current
  page.
- Bulk rejection uses the editable default reason `Người gửi thuộc danh sách
  không tiếp nhận`.
- No new permission check is added for viewing or maintaining these rules.
- Rules are activated/deactivated; they are never hard-deleted through the UI.
- Administration lives under `Quản trị hệ thống`, not under a new top-level
  Settings menu.
- The management screen follows the established `Quản trị hệ thống` UI and
  interaction patterns. The Intake result tab follows the existing Intake UI.
- `Danh mục chuyên môn` is the primary ADM list-screen reference for toolbar,
  table, mobile cards, form dialog, status controls, and feedback states.

## 3. Scope

### In scope

- SharePoint persistence for email exclusion rules.
- ADM page for listing, searching, filtering, creating, editing, activating,
  and deactivating rules.
- `Email không tiếp nhận` child item under `Quản trị hệ thống`.
- Dynamic matching policy for exact emails and domains/subdomains.
- Intake status tab with match count and match explanation.
- Current-page selection and partial-success bulk rejection.
- Loading, empty, retryable error, validation, and responsive states.
- UI consistency with the surrounding ADM and Intake contexts.
- Unit, integration, component, and three-breakpoint layout tests.

### Out of scope

- Automatic rejection during ingestion.
- Deleting Intake requests or exclusion rules.
- Selecting or rejecting items across every result page.
- Free-form wildcard or regular-expression matching.
- A dedicated authorization model for this feature.
- Migrating or backfilling existing Intake rows.
- Moving matching into the Intake Bridge/API.

## 4. Navigation And Routes

Add the final child item under the existing `Quản trị hệ thống` sidebar group:

```text
Quản trị hệ thống
└── Email không tiếp nhận
```

The child navigates to:

```text
/adm?tab=intake-email-exclusions
```

The existing expandable sidebar and ADM tab-routing patterns must be reused.
No separate top-level navigation group is introduced.

The feature is also added to the existing ADM tab collection so desktop,
tablet, mobile, sidebar active state, and query-string navigation resolve the
same selected view. Opening `/adm?tab=intake-email-exclusions` must select the
new tab without introducing a second page shell.

## 5. Persistence Contract

Create a SharePoint List provisioned as `LST_IntakeEmailExclusions` with the
following logical contract. Exact internal field names and payload shapes must
be recorded in the project full-schema reference before repository code is
implemented.

| Logical field | Type | Purpose |
| --- | --- | --- |
| `Title` | Single line text | Normalized email address or domain |
| `MatchType` | Choice | `Email` or `Domain` |
| `IsActive` | Yes/No | Whether the rule currently participates in matching |
| `Note` | Multiple lines text | Optional operational explanation |
| `Created`, `Author` | System | Creation audit |
| `Modified`, `Editor` | System | Update audit |

The environment list-name variable must exist in both `.env` and
`.env.staging`. `src/config/EnvConfig.ts` must remain generated and must not be
edited directly.

Hard delete is not exposed. Deactivation preserves audit history and permits a
rule to be restored.

## 6. Domain Model And Matching Policy

The domain contract distinguishes the two rule types explicitly:

```typescript
type IntakeEmailExclusionMatchType = "Email" | "Domain";

interface IIntakeEmailExclusionRule {
  readonly id: number;
  readonly matchType: IntakeEmailExclusionMatchType;
  readonly value: string;
  readonly isActive: boolean;
  readonly note?: string;
  readonly createdAt?: Date;
  readonly createdBy?: string;
  readonly modifiedAt?: Date;
  readonly modifiedBy?: string;
}
```

A pure `IntakeEmailExclusionPolicy` owns normalization, validation, duplicate
detection, and matching. React components and repositories must not implement
business matching rules.

### Normalization

- Trim surrounding whitespace and convert to lowercase.
- Exact email rules must contain one valid address and are stored in normalized
  form.
- Domain rules accept a domain value, remove a leading `@`, remove redundant
  surrounding dots, and reject paths, schemes, wildcards, and email local
  parts.
- Free-form `*` and regular expressions are not accepted.

### Matching

- `Email` matches only the entire normalized sender address.
- `Domain` value `miawifi.vn` matches both `user@miawifi.vn` and
  `user@alerts.miawifi.vn`.
- It must not match `user@notmiawifi.vn`; comparison is made by domain labels,
  not a raw string suffix without a boundary.
- Only active rules participate.
- Missing or invalid sender addresses do not match.
- When several rules match, the UI may present the most specific match: exact
  email before the longest matching domain.

Duplicate active or inactive rows with the same normalized `MatchType` and
value are blocked. An exact email already covered by a domain rule produces a
non-blocking warning because it may carry a distinct operational note.

## 7. Architecture And Responsibilities

```text
ADM management page
  → management ViewModel
    → EmailExclusionService
      → IEmailExclusionRepository
        → SharePoint List

Intake page
  → Intake ViewModel
    → IEmailExclusionRepository (read active rules)
    → IntakeEmailExclusionPolicy
    → matched actionable Intake projection
```

- **Repository:** query, map, create, update, and activate/deactivate rules.
- **Service:** coordinate validation and management use cases.
- **Policy:** deterministic normalization, validation, duplicate checks, and
  matching.
- **ViewModels:** load state, derive counts/results, and coordinate commands.
- **Components:** render state and emit user intent only.

The repository must use bounded SharePoint queries and verified internal field
names. It must not use `ne` or `$top >= 5000`.

## 8. ADM Management UI

### 8.1 UI reference and shell

The ADM child page is named `Email không tiếp nhận`. It renders inside the
existing `AdmHubPage` shell and reuses the same responsive tab navigation as
the other ADM features. It must not create another `PageLayout`, page title,
navigation bar, or nested card title.

The primary visual and interaction reference is the existing `Danh mục chuyên
môn` management screen (`AdmTaxonomyManagementPanel`):

- content sections use a consistent 16px vertical gap;
- the toolbar uses the existing light `#f8fafc` surface, subtle border, 8px
  radius, and aligned 36px controls;
- desktop/tablet render the shared `DataTable` inside the standard bordered
  container with page scrolling and pagination;
- mobile renders operational cards with direct, labeled actions and pagination;
- loading, error with retry, filtered-empty, and initial-empty states use the
  shared `PageState` presentation;
- form and status changes use the same dialog and confirmation behavior as
  other ADM tabs.

Summary metric cards are not added to this page. The surrounding ADM list
screens do not use them, and the total/active/inactive values do not justify a
separate visual layer for this workflow.

### 8.2 Toolbar

The responsive toolbar contains:

- a SearchBox with the placeholder `Tìm theo email, tên miền hoặc ghi chú`;
- a type filter with `Tất cả loại`, `Email`, and `Tên miền`;
- a status filter with `Tất cả trạng thái`, `Đang áp dụng`, and
  `Ngừng áp dụng`;
- the primary action `Thêm quy tắc` with Fluent UI `Add` icon.

On desktop, the primary action is aligned to the right of the same toolbar. On
mobile, filters stack to full width and the primary action is exposed through
the existing ADM mobile-action mechanism, matching the other management tabs.
Filter controls retain accessible names even where the compact ADM toolbar
uses contextual placeholder/default text instead of a visible label.

Applied search and filters determine both the displayed rows and the empty
message. A filtered empty state offers `Xóa bộ lọc`; an initially empty list
offers the primary creation action.

### 8.3 Desktop/tablet list

The shared `DataTable` uses `scrollMode="page"`, pagination, and these columns:

| Column | Presentation |
| --- | --- |
| Loại | Vietnamese label `Email` or `Tên miền` |
| Giá trị | Normalized email/domain, allowed to wrap |
| Ghi chú | Optional text, allowed to wrap; `—` when empty |
| Trạng thái | Passive pill badge with text and icon/dot |
| Cập nhật | Modified user and time in a compact two-line presentation |
| Thao tác | Sticky right action column |

The action column provides labeled `Chỉnh sửa` and `Ngừng áp dụng` or `Áp dụng
lại` controls. Actions use button styling and must not look like passive status
badges. Status always includes text, so color is not its only signal.

### 8.4 Mobile list

At `<= 768px`, each rule is rendered as a card consistent with the ADM mobile
list pattern:

- header: value on the left and status pill on the right;
- metadata: type, optional note, and last update;
- footer: direct labeled actions for `Chỉnh sửa` and activation/deactivation;
- controls remain keyboard accessible and large enough for touch;
- the same page-size and pagination semantics as the desktop list are retained.

No horizontal table is forced into the mobile viewport.

### 8.5 Create/edit form and status confirmation

Create and edit use the same ADM dialog language as the taxonomy management
forms. Fields are:

- `Loại đối chiếu` (required);
- `Email` or `Tên miền` value (required, label follows the selected type);
- `Ghi chú` (optional);
- `Đang áp dụng` for initial state when creating, defaulting to active.

The form has visible labels, local validation messages, a validation summary
when several fields fail, `Hủy bỏ` and `Lưu` actions, disabled/loading feedback
during submission, and preserved input after a recoverable save error.

Activation and deactivation use the shared `ConfirmDialog`. The dialog names
the rule and describes the result on the Intake tab. Deactivation never uses
delete language and never invokes a hard-delete operation.

### 8.6 Component reuse boundary

The screen reuses existing `src/core/ui` elements such as `PageState`,
`DataTable`, `ConfirmDialog`, and the established button/form controls. It also
follows the current ADM composition and mobile action registration patterns.
Business matching, workflow decisions, SharePoint field names, and repository
construction remain outside render components.

## 9. Intake Tab And Selection UI

Add `Email không tiếp nhận (n)` before the existing `Từ chối` tab. It contains
only Intake requests that:

1. remain actionable according to the existing Intake status policy; and
2. match at least one active exclusion rule.

Each rendered request includes a selectable checkbox and an explanation such
as `Khớp tên miền: miawifi.vn`. A selection toolbar offers:

- `Chọn tất cả trên trang`;
- clear current selection; and
- `Từ chối đã chọn (n)`.

Selection never silently extends beyond the current page. Search, channel, and
date filters continue to apply. Selection must be reconciled when filters,
page, data, or request statuses change so an invisible or non-actionable item
cannot be submitted accidentally.

This area preserves the current Intake visual language: existing status tabs,
filter bar, request cards/table behavior, pager, and responsive breakpoints.
The feature adds selection and the match explanation inside that system rather
than importing the ADM table appearance into Intake. The match explanation is
read-only metadata and uses a compact badge/annotation treatment; the bulk
reject command remains a clearly interactive action button.

## 10. Bulk Rejection

The consequential action opens a confirmation dialog that shows the selected
count and an editable reason initialized to:

```text
Người gửi thuộc danh sách không tiếp nhận
```

Before each update, existing rejection rules revalidate that the request is
still actionable. Items are processed independently so one failure does not
roll back successful rejections.

The result reports both totals and item-level failures, for example:

```text
Đã từ chối 8/10 yêu cầu; 2 yêu cầu không còn hợp lệ.
```

Successfully rejected requests disappear from the tab after refresh. Failed
items remain available for review. The implementation reuses the current
rejection service/policy and its existing email-response behavior; this feature
must not invent a second rejection workflow or silently change notification
semantics.

## 11. Refresh And Consistency

- Rules are loaded when entering the Intake page and when the user refreshes
  Intake data.
- Saving or toggling a rule refreshes the ADM list immediately.
- Revisiting or refreshing Intake recalculates matches against the current
  active rule set; no Intake backfill is required.
- Concurrent status changes are handled by command-time validation.
- A rule-load failure does not classify any request as excluded. The new tab
  presents a retryable error rather than an empty, potentially misleading
  result.

## 12. Responsive And Accessibility Contract

Verify at minimum:

- mobile `<= 768px`;
- tablet `769px–1024px`;
- desktop `>= 1025px`.

On mobile, management filters and actions stack, touch targets remain usable,
and Intake selection controls do not obscure card content. Checkboxes, tab
labels, dialogs, icon-only controls, and status indicators require accessible
names and keyboard operation. Focus returns to the initiating control after a
dialog closes.

Responsive ownership follows the containing feature:

- the management view follows existing ADM desktop/tablet table and mobile-card
  behavior;
- the matched-request view follows existing Intake card/table behavior;
- neither surface creates a third feature-specific layout system.

## 13. Test Matrix

### Policy

- exact email equality and non-equality;
- case and whitespace normalization;
- root domain and subdomain matches;
- boundary-safe non-match for `notmiawifi.vn`;
- inactive rules and invalid/missing senders;
- most-specific explanation when multiple rules match;
- duplicate normalized rule validation;
- non-blocking redundancy warning.

### Repository and service

- verified SharePoint field mapping and bounded queries;
- create/edit and activate/deactivate payloads;
- no hard-delete operation exposed;
- validation stops invalid writes;
- audit fields map to read models.

### Intake integration

- only actionable matching requests appear;
- historical actionable requests appear after adding a rule;
- results disappear after deactivation without mutating Intake;
- count, filters, pagination, and selection reconciliation;
- rule-load error is distinguishable from an empty result.

### Bulk rejection

- current-page selection only;
- confirmation and editable default reason;
- complete success, partial failure, and all-failure outcomes;
- status changed concurrently;
- double submission prevented;
- existing rejection/notification semantics retained.

### UI

- loading, empty, retryable error, validation, disabled/loading submit, and
  success feedback;
- ADM shell/tab navigation selects `intake-email-exclusions` from the route;
- toolbar layout, control sizing, button hierarchy, and status badges match the
  ADM reference screen;
- desktop/tablet use `DataTable` and mobile uses ADM-style cards without
  horizontal overflow;
- create/edit and activation/deactivation follow existing ADM dialog patterns;
- Intake tab preserves the existing Intake layout while adding selection and
  match explanations;
- keyboard and accessible-name coverage;
- mobile, tablet, and desktop layout checkpoints.

## 14. Completion Criteria

- Users can maintain exact-email and domain/subdomain rules in ADM without a
  new permission requirement.
- Rules retain history through activation/deactivation and cannot be hard
  deleted through the feature.
- The Intake tab is dynamically and retroactively derived without rewriting
  Intake records.
- Only actionable matches are selectable.
- Bulk rejection is explicit, current-page scoped, confirmed, revalidated, and
  reports partial failures.
- No automatic rejection or ingestion behavior is introduced.
- SharePoint schema, environment variables, architecture boundaries, list-page
  UI rules, accessibility, and three responsive breakpoints are verified.
- The ADM management page is visually and behaviorally consistent with the
  existing `Quản trị hệ thống` screens, while the Intake tab remains consistent
  with the existing Intake screen.

## 15. Handoff To Planning

The implementation plan should deliver thin verified slices in this order:

1. schema/environment contract and domain policy tests;
2. repository and management service;
3. ADM route, ViewModel, management UI, and ADM visual consistency checks;
4. Intake dynamic projection and new tab;
5. page-scoped selection and bulk rejection;
6. integration, responsive, accessibility, and regression verification.
