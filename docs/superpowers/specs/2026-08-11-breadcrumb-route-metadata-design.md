# Breadcrumb Route Metadata Design

## Problem

`Breadcrumbs` derives labels and icons from two local lookup tables keyed by URL segments. Route metadata already owns the authoritative `label` and `icon`, so missing lookup entries such as `assets` fall back to the raw segment and the generic `Page` icon.

## Approved design

- The composition root supplies the complete route catalog to `Layout`, and `Layout passes it to `Breadcrumbs`.
- Breadcrumb items are derived from registered route patterns that match each successive prefix of the current pathname.
- Each item uses the matched route's `label` and `icon`; no module-specific icon or label table remains in `Breadcrumbs`.
- The final item's label is replaced by `location.state.breadcrumbLabel` when supplied, preserving ticket-number breadcrumbs.
- Parent items remain links to their concrete matched path. The final item remains marked with `aria-current="page"`.
- The home item and the existing mobile-hidden behavior remain unchanged.

## Examples

- `/assets` becomes `Trang chủ > Tài sản` with the `Processing` icon.
- `/tickets/new` becomes `Trang chủ > Yêu cầu hỗ trợ > Tạo yêu cầu` with route-configured icons.
- `/tickets/123` with `breadcrumbLabel: "TKT-00123"` becomes `Trang chủ > Yêu cầu hỗ trợ > TKT-00123`.
- `/admin/form-templates/FORM-01/preview` uses the registered form-template route hierarchy instead of raw URL segments.

## Preserved contracts

- No route key, path, URL parameter, navigation action, deep-link behavior, permission rule, or data access changes.
- No new dependency and no change under `src/core`.
- Existing breadcrumb styling and responsive breakpoints remain unchanged.

## Verification

- Add focused component tests for a top-level module, a nested action route, and a dynamic detail route.
- Run the focused test, relevant routing tests, production build, diff check, and guardrail inspector.
