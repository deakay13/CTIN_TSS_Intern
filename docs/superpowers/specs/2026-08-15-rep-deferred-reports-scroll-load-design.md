# REP Deferred Reports Scroll Load Design

## Goal

Load the deferred Customer/Project and SLA Timeline reports automatically when each section approaches the viewport, while preserving the faster initial REP entry.

## Design

Each section owns a top-level React ref and observes it with `IntersectionObserver`. When the section is within 200px below the viewport, the observer disconnects and calls the existing ViewModel `load()` method. The observer is active only while that ViewModel is `idle`.

The ViewModels already reset to `idle` and abort active work when the normalized query changes. Therefore the next query waits for its corresponding section to approach the viewport and then loads once. The existing button remains available for manual loading/retry and is the fallback when `IntersectionObserver` is unavailable.

## Error and accessibility

- No scroll handler or animation is added.
- Existing loading, error, empty, and retry states remain unchanged.
- The section content is not hidden; keyboard and screen-reader users retain the existing manual button.

## Verification

- Component tests mock the observer, invoke its visible callback, and assert one `load` call for each deferred report.
- Tests verify an observer is not required when the report is already loading or ready.
- Manual test confirms each report begins loading before it becomes visible, then resets only after a query/filter change.
