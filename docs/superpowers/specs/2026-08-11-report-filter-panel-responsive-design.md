# Report Filter Panel Responsive Design

## Problem

The reporting filter uses viewport breakpoints to force four columns on desktop. The side panel remains about 600px wide, so each field becomes too narrow: dates are clipped, long Customer and Project tags wrap vertically, and horizontal overflow appears. The active-filter summary can also repeat an identical filter key.

## Approved design

- Keep the existing `SidePanel`, `DateField`, and `MultiSelectDropdown` contracts unchanged.
- Keep `src/core` read-only; solve the issue inside the reporting feature.
- Make the primary and advanced filter grids adapt to their available width with an auto-fitting minimum field width. A normal wide panel resolves to two columns, a sufficiently wide/fullscreen panel can resolve to four columns, and mobile remains one column.
- Give date and dimension controls enough inline room to display meaningful values.
- Constrain selected-value content inside the reporting wrapper so long tags stay on one line with ellipsis instead of creating horizontal scrollbars or very tall fields.
- Deduplicate selected keys at the reporting component boundary and in the active-chip summary while preserving selection order.
- Preserve quick presets, dependent Customer/Project and Team/Assignee pruning, Apply/Reset behavior, permissions, data scope, queries, saved views, and export behavior.

## Considered approaches

1. **Reporting-local adaptive grid (selected):** smallest coherent change, works for a narrow SharePoint container, and does not alter shared core consumers.
2. **Fixed two-column desktop grid:** fixes the normal panel but wastes fullscreen space and still responds to viewport rather than available width.
3. **Add a compact mode to `src/core/ui/MultiSelectDropdown`:** provides a reusable API but violates the repository's read-only core constraint for this request and broadens regression risk.

## Verification

- Add a component regression test proving selected keys and published changes are deduplicated.
- Add a responsive stylesheet contract test proving the filter grid uses auto-fit and mobile remains one column.
- Run focused reporting tests, the production build, the repository change inspector, and `git diff --check`.
- Smoke test normal desktop panel, fullscreen/large desktop, tablet, and mobile when the local Workbench is available.

