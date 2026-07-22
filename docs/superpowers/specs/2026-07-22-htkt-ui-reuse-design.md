# HTKT UI Reuse Design

## Goal

Remove repeated HTKT page chrome and asynchronous-state rendering while preserving domain boundaries. Shared UI must render typed props only; feature viewmodels remain responsible for loading and business decisions.

## Reuse boundaries

### Shared primitives

- `PageLayout`: page section, title, optional description and action slot.
- `PageState`: one typed loading, empty or error presentation.
- `KeyValueList`: accessible label/value rows for concise operational summaries.

These primitives have no SharePoint, routing, ticket, access or import dependency. They receive only render data and optional action nodes.

### Feature composition

- Ticket Queue and Detail compose `PageLayout` and `PageState`.
- On-call, Support Project, Asset, SLA and Import pages compose `PageLayout`.
- The page factory uses the same layout for temporary operational shells; it does not create a duplicate component.

Domain-specific timeline, ticket queue rows and import validation previews remain feature components. They may use the primitives but are not merged, because they have different user actions and data semantics.

## Data flow

`repository -> viewmodel -> typed feature props -> shared primitive -> DOM`.

No shared component calls a repository or reads environment configuration. A page may receive an injected data source through its viewmodel, keeping test doubles straightforward and avoiding hard-coded target configuration.

## Styling

Each shared primitive owns one small SCSS module and generated TypeScript declaration. Feature SCSS retains only layout unique to that feature. Existing design tokens are used through the current CSS module conventions; no inline repeated page state styling is introduced.

## Verification

- Component tests cover shared loading, empty, error and action slot rendering.
- Existing ticket viewmodel/component tests remain green after composition.
- `tsc --noEmit`, focused Jest UI tests and `git diff --check` pass.
