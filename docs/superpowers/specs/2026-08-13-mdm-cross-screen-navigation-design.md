# MDM Cross-Screen Navigation Design

**Date:** 2026-08-13  
**Status:** Approved in conversation and self-reviewed; implementation planned  
**Scope:** MDM Customer, Project, Device, and Import/Reconciliation screens

## 1. Context

The current MDM implementation exposes four independent routes:

| Route key | Path | Current navigation state |
| --- | --- | --- |
| `supportCategories` | `/support-categories` | Visible globally as **Khách hàng** |
| `supportProjects` | `/support-projects` | Visible globally as **Dự án hỗ trợ** |
| `assets` | `/assets` | Visible globally as **Thiết bị** |
| `importReconciliation` | `/import-reconciliation` | Hidden from global navigation |

Each page can be opened directly, but the pages do not provide feature-local navigation or contextual links between related records. Customer, Project, and Device identifiers are styled like interactive blue text in several tables but are rendered as non-interactive spans.

The MDM SRS defines the data relationship as `Customer → Project → Device/Serial Number` and describes a Master Data screen with Customer, Project, Device, Import, and replacement-history sections. The implementation should make that relationship navigable without replacing the current route structure or coupling the pages into one large component.

## 2. Goals

1. Provide a consistent MDM navigation bar on every MDM page.
2. Support contextual drill-down from Customer to filtered Projects and from Project to filtered Devices.
3. Support reverse contextual links from Device to Project and from Project to Customer.
4. Store contextual filters in the URL so links are shareable and browser Back remains predictable.
5. Respect the existing route-level RBAC checks and hide links to destinations the actor cannot view.
6. Meet the repository's mobile, tablet, desktop, accessibility, and UI delivery rules.
7. Keep the change feature-scoped and preserve existing CRUD, Import, RMA, SharePoint, and route behavior.

## 3. Non-Goals

- Replacing the existing paths with nested `/mdm/...` routes.
- Adding an `/mdm` landing page.
- Rebuilding the global application sidebar or breadcrumb hierarchy.
- Combining all MDM data into one master-detail page.
- Adding a separate replacement-history route in this change.
- Changing SharePoint lists, fields, OData contracts, repositories, or master-data business rules.
- Refactoring unrelated MDM page styling or data-loading behavior.
- Synchronizing every existing free-text, date, status, or region filter to the URL.

Replacement and RMA history remain contextual to the Device screen. A dedicated history screen can be designed separately if a concrete user workflow requires it.

## 4. Considered Approaches

### 4.1. Feature-local MDM shell with existing routes and URL filters — selected

Wrap each current MDM page in a shared shell that renders permission-aware section navigation. Add record-level links that navigate to the current target routes with query parameters.

**Benefits**

- Preserves existing deep links and route keys.
- Keeps the implementation inside MDM and composition boundaries.
- Requires no new dependency or global routing migration.
- Has a low upstream impact according to GitNexus for `useMdmPageModule` and the three MDM page components.

**Trade-off**

- The global sidebar remains flat, so MDM receives a second, feature-local navigation layer.

### 4.2. Nested MDM routes and an expandable global sidebar group

Introduce `/mdm/customers`, `/mdm/projects`, `/mdm/devices`, and `/mdm/import`, then migrate sidebar and breadcrumb behavior.

**Benefits**

- Provides the clearest global information hierarchy.

**Trade-offs**

- Expands the change into shared layout and route infrastructure.
- Requires compatibility redirects or breaks existing bookmarks.
- Carries greater regression risk for unrelated modules.

### 4.3. One combined master-detail MDM page

Render Customer, Project, Device, and Import as internal views of a single page.

**Benefits**

- Closely resembles the original SRS wireframe.

**Trade-offs**

- Couples otherwise independent screens and data-loading lifecycles.
- Makes permissions, loading states, and responsive tables harder to isolate.
- Replaces working routes for no requirement-driven benefit.

## 5. Architecture

### 5.1. Component boundaries

Add the following feature-scoped units:

| Unit | Responsibility |
| --- | --- |
| `MdmPageShell` | Places the shared MDM navigation before the existing page content. It does not load catalog data or decide permissions. |
| `MdmSectionNav` | Presentational `<nav>` that renders injected navigation items and the active state. |
| `useMdmNavigationVM` | Produces the visible MDM destinations from the current path and MDM access snapshot. |
| MDM navigation helpers | Build and parse owned query parameters without importing repositories or SharePoint field names. |
| Existing page ViewModels | Apply normalized contextual filters in addition to current local filters. |

`useMdmPageModule` remains the composition point. For each MDM route, the order is:

1. `MdmRouteGate` resolves and enforces the exact current-route permission.
2. `MdmPageShell` renders feature-local navigation using destinations allowed by the existing access snapshot.
3. The existing Customer, Project, Device, or Import page renders unchanged except for its contextual-filter integration.

The shell will also wrap `SupportImportPage` even though that page belongs to `supportImport`; the dependency remains in the webpart composition layer rather than creating a reverse dependency from `supportImport` to `supportCatalog`.

### 5.2. Source boundaries

- Reuse route paths, keys, icons, and ordering from `MDM_ROUTE_MODULE`; do not edit `src/core`. The feature-local presentation overrides only `supportProjects` from the global label **Dự án hỗ trợ** to the approved compact label **Dự án**.
- Keep permission-to-route mapping in a ViewModel/helper, not in the presentational navigation component.
- Pages and components must not construct repositories or use SharePoint internal field names.
- Use React 17, React Router 6, Fluent UI v8 icons, existing tokens, and CSS Modules.
- Add no package dependency.

## 6. Feature-Local Navigation

The shared navigation contains these destinations in business order:

1. **Khách hàng** — `/support-categories`
2. **Dự án** — `/support-projects`
3. **Thiết bị** — `/assets`
4. **Nhập & đối soát** — `/import-reconciliation`

Each item is included only if the access snapshot permits its route action:

| Destination | Required action |
| --- | --- |
| Khách hàng | `mdm.customer.view` |
| Dự án | `mdm.project.view` |
| Thiết bị | `mdm.device.view` |
| Nhập & đối soát | `mdm.import.execute` |

The route gate remains authoritative. Hiding an item is a usability measure, not an authorization boundary.

The active destination uses `aria-current="page"`, a visible active marker, icon, and text. Active state must not rely on color alone. Links use semantic anchors through React Router rather than clickable `div` elements.

## 7. Contextual Navigation Contract

### 7.1. URL parameters

| Screen | Owned parameter | Type | Meaning |
| --- | --- | --- | --- |
| Customer | `customerCode` | Non-empty string | Show the exact Customer reached from a Project. |
| Project | `customerCode` | Non-empty string | Show Projects owned by the resolved Customer code. |
| Project | `projectId` | Positive integer | Show the exact Project reached from a Device. |
| Device | `projectId` | Positive integer | Show Devices owned by the Project. |

Navigation helpers use `URLSearchParams` so values are encoded safely. Navigation to another screen pushes a history entry. Clearing a contextual filter removes only the owned parameter and replaces the current history entry; unrelated query parameters are preserved.

When both `customerCode` and `projectId` are supplied on the Project screen, both constraints apply. Normal route builders create only the parameter needed for their source link.

### 7.2. Link mapping

| Source | Interactive field | Destination |
| --- | --- | --- |
| Customer table | Customer code | `/support-projects?customerCode=<CustomerCode>` |
| Project table | Project code | `/assets?projectId=<ProjectId>` |
| Project table | Customer field | `/support-categories?customerCode=<CustomerCode>` |
| Device table | Project code | `/support-projects?projectId=<ProjectId>` |

Only the business identifier is interactive. The entire table row must not become a link because the shared table supports drag-to-scroll and the rows may also contain Edit or RMA actions.

If the actor lacks the target screen's view permission, the identifier remains readable text and no contextual link is rendered. A Project Customer field becomes a link only when the loaded Customer catalog resolves it to one unique Customer code; otherwise it remains plain text rather than constructing a potentially incorrect URL.

### 7.3. Customer resolution

Project records currently expose `customerName`, which may contain a Customer ID, code, or name depending on the adapter. The Project filter must reuse the existing category-resolution behavior:

1. Resolve the Project's Customer against loaded categories by ID, code, or name.
2. Compare the resolved category code with `customerCode`, case-insensitively.
3. Do not infer a SharePoint internal lookup field in the UI.

Customer codes are suitable for URLs because the SRS requires them to be unique and not reused after inactivation.

### 7.4. Project resolution

Project-to-Device navigation uses the numeric Project ID because `IAsset.supportProjectId` already stores that relationship. `useAssetList` currently declares and returns an unused `selectedProject` state that has no matching filter control and is absent from the filter predicate. Replace that dead state with an explicit normalized `contextProjectId?: number` input and require `asset.supportProjectId === contextProjectId` when the URL context is present. Clearing the context removes `projectId` from the URL, which restores the full accessible list.

## 8. Context Filter Feedback

When a contextual parameter is active, the target page displays a compact filter banner or chip above the data table, for example:

- `Đang xem dự án của Khách hàng KH001`
- `Đang xem thiết bị của Dự án PRJ001`

The feedback includes a clearly labelled **Xóa bộ lọc** action. Clearing restores the unfiltered list without navigating away from the screen.

States are handled as follows:

| State | Behavior |
| --- | --- |
| Parameter absent | Show the normal unfiltered screen. |
| Parameter syntactically invalid | Show a non-fatal invalid-link empty state with **Xem tất cả**. |
| Valid parameter with no accessible match | Show a contextual empty state with **Xem tất cả**. Do not reveal whether an inaccessible record exists. |
| Valid parameter with matches | Show only matching records and the context feedback. |
| Unknown query parameter | Ignore it and preserve it when changing owned filters. |

Filtering always operates on the data already returned within the actor's existing RBAC/Data Scope. A query parameter cannot expand the accessible dataset.

Existing route states remain unchanged:

- Loading permission resolution: shared loading `PageState`.
- Permission resolver failure: shared error `PageState` with retry.
- Confirmed denial: shared `AccessDenied` view.
- Catalog load/save errors: existing page/ViewModel behavior.

## 9. Responsive and Interaction Design

### Desktop (`>= 1025px`)

- Render the section links as one horizontal navigation bar above the page header.
- Keep all four permitted destinations visible when space allows.
- Preserve the current white surfaces, subtle border, and restrained blue active treatment.

### Tablet (`769px–1024px`)

- Keep horizontal navigation.
- Allow horizontal overflow only inside the navigation container if permitted items do not fit.
- Do not cause page-level horizontal scrolling.

### Mobile (`<= 768px`)

- Render a horizontally scrollable navigation strip.
- Keep every target at least 44 px high with at least 8 px between separate controls.
- Scroll the active item into view when necessary without stealing focus.
- Preserve native browser Back behavior and avoid hover-only affordances.

At all breakpoints:

- Focus indicators remain visible.
- Links have accessible names and semantic markup.
- Icon and text appear together.
- Active and disabled/hidden states do not rely on color alone.
- Motion is limited to existing interaction feedback and honors reduced-motion settings.

## 10. Testing Strategy

### 10.1. Navigation helpers

- Build each approved path and query parameter.
- Encode Customer codes safely.
- Parse positive numeric `projectId` values.
- Reject empty Customer codes, non-numeric IDs, zero, and negative IDs without throwing.
- Remove only the owned contextual parameter when clearing.

### 10.2. MDM section navigation

- Render only destinations permitted by the access snapshot.
- Mark the current route with `aria-current="page"`.
- Keep Import hidden without `mdm.import.execute` and visible with it.
- With the existing `react-test-renderer` and `MemoryRouter` stack, assert semantic `<nav>`/link output, accessible labels, and `aria-current` props without adding a testing dependency.

### 10.3. Contextual drill-down

- Customer link produces the filtered Project URL.
- Project link produces the filtered Device URL.
- Project Customer link produces the filtered Customer URL.
- Device Project link produces the exact Project URL.
- Destination pages filter records from `MemoryRouter` initial entries.
- Link text remains non-interactive when the target permission is absent.

### 10.4. Filter states

- Active context feedback displays the resolved code/name.
- Clearing context updates the URL and restores all accessible records.
- A syntactically invalid parameter renders the invalid-link empty state.
- A valid but unmatched parameter renders the contextual empty state.
- `selectedProject` participates in the Device filter predicate.

### 10.5. Responsive checkpoints

Add layout checks at:

- Mobile: 375 px
- Tablet: 834 px
- Desktop: 1440 px

Verify the navigation mode, absence of page-level horizontal overflow, visible active item, and usable 44 px touch targets.

### 10.6. Regression verification

- Existing MDM route/action mapping tests remain green.
- Existing Customer, Project, Device CRUD tests remain green.
- Existing Import and RMA behavior remains green.
- Run focused Jest tests first, followed by the repository's standard build/type-check verification defined in the implementation plan.

## 11. Expected Source Changes

The implementation plan may refine exact filenames, but changes should remain within these boundaries:

- Add navigation UI and CSS under `src/features/supportCatalog/ui/`.
- Add navigation/query helpers under `src/features/supportCatalog/` in a focused navigation or helper file.
- Add or extend MDM navigation/filter ViewModels under `src/features/supportCatalog/viewmodels/`.
- Update Customer, Project, and Device pages/tables to consume contextual navigation contracts.
- Update `src/webparts/tss/composition/modules/mdmModule.tsx` to apply the shared shell.
- Export new feature contracts through `src/features/supportCatalog/index.ts` only when composition requires them.
- Add focused tests under existing MDM page, UI, ViewModel/helper, and composition test folders.

Do not modify `src/core`, route paths, environment files, SharePoint schema, package dependencies, or lockfiles for this feature.

## 12. Acceptance Criteria

1. Every accessible MDM screen displays feature-local links to all other MDM screens the actor may view.
2. Import/Reconciliation is reachable from the feature-local navigation only for actors with `mdm.import.execute`.
3. Clicking a Customer identifier opens Projects filtered by that Customer code.
4. Clicking a Project identifier opens Devices filtered by that Project ID.
5. Project and Device tables provide the approved reverse contextual links.
6. Context filters are represented in the URL, survive refresh, and can be cleared without losing unrelated query parameters.
7. Malformed, stale, unmatched, or inaccessible context does not crash the page or leak inaccessible record existence.
8. Existing route guards remain authoritative and existing routes remain compatible.
9. The UI passes mobile, tablet, desktop, keyboard, focus, semantic navigation, and non-color-only active-state checks.
10. Focused navigation/filter tests, existing MDM tests, and standard build/type-check verification pass.

## 13. Risks and Mitigations

| Risk | Mitigation |
| --- | --- |
| Project `customerName` contains different identifier forms | Resolve through the loaded Customer catalog by ID, code, or name before exact code filtering. |
| Context link points to a route the actor cannot view | Do not render the link without target permission; retain the route gate for direct URLs. |
| Query filtering accidentally reveals inaccessible records | Filter only the already scoped result set and use the same empty state for inaccessible and nonexistent matches. |
| Table row interaction conflicts with navigation | Link only explicit identifier cells and stop propagation where an existing row/action handler requires it. |
| Local MDM navigation duplicates global items | Keep it compact and feature-scoped; its purpose is orientation and access to the globally hidden Import screen. |
| Responsive tab strip causes horizontal page overflow | Confine overflow to the navigation container and verify all three required viewport checkpoints. |
