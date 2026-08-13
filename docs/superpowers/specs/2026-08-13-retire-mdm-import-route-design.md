# Retire MDM import and reconciliation route

**Date:** 2026-08-13  
**Status:** Implemented

## Decision

Retire the unused **Nhập và đối soát** screen from the MDM application surface. The route `/import-reconciliation` will no longer be registered, rendered, or offered by the MDM navigation.

The underlying `supportImport` feature, its runtime data, services, mocks, and direct feature tests remain in place. This is a route retirement, not a physical deletion of the import implementation.

## Alternatives considered

1. Hide only the navigation item. Rejected because the deep-link route would remain reachable.
2. Remove the MDM route and composition only. Chosen: it makes the screen unreachable while preserving the underlying implementation for a future controlled reuse.
3. Delete the whole `supportImport` feature and supporting runtime. Deferred because it expands the change into a broader data/runtime cleanup and could affect independent tests or future reuse.

## Changes

1. In the authorized core MDM route configuration, remove `importReconciliation` from `MdmRouteKey` and `MDM_ROUTE_MODULE.routes`.
2. In the MDM webpart composition, remove the `SupportImportPage` dependency and its guarded page registration. Remove now-unused import-runtime dependencies from the memo dependency list.
3. In the feature-local MDM navigation ViewModel, remove the import route's permission-to-route mapping and display label.
4. Update route, composition, and navigation tests to assert that only the remaining three MDM screens are registered. Keep all direct `supportImport` feature tests unchanged.

## Expected behavior

- `/import-reconciliation` is absent from the application route list and cannot be rendered by the MDM module.
- MDM section navigation contains only Khách hàng, Dự án, and Thiết bị, subject to existing permissions.
- Existing Customer–Project–Device cross-screen navigation continues unchanged.
- No `src/core` behavior outside the single MDM route configuration is altered.

## Verification

1. Run the focused routing, MDM module access, and MDM navigation ViewModel tests.
2. Run TypeScript checking and the SPFx production build.
3. Search the application routing/composition/navigation scope to verify no active `importReconciliation` registration remains.

## Non-goals

- Deleting `src/features/supportImport`.
- Removing import runtime construction, mocks, schemas, or direct feature tests.
- Removing historical documentation or unrelated permissions data.
