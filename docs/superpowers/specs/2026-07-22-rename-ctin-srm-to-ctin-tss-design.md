# Rename CTIN-SRM to CTIN-TSS

## Goal

Create CTIN-TSS as an independent SPFx application derived from CTIN-SRM, without changing the inherited business logic or SharePoint data during the rename.

## Scope

- Rename repository-facing, package, solution, web part, source-path, import-path, CSS-module, user-facing, logging, feedback, export-metadata, test, and documentation references from `srm`/`SRM` to `tss`/`TSS`.
- Create new GUIDs for the SPFx solution, feature, and web part so CTIN-TSS can be installed alongside CTIN-SRM.
- Change persistent browser keys from the `srm.*` namespace to `tss.*` so TSS does not read or overwrite SRM user preferences.
- Rename environment variables with an `SRM` prefix to `TSS` where applicable, while retaining their existing values until new CTIN-TSS infrastructure values are supplied.
- Update package artifact names from `srm*.sppkg` to `tss*.sppkg`.

## Deferred configuration

CTIN-TSS will ultimately use a separate SharePoint site and lists. The concrete site URLs, list names, API endpoints, and secrets are intentionally not inferred or changed in this rename. They remain environment-configured and will be supplied by the user in a later task.

## Compatibility policy

- Preserve business logic, SharePoint DTO shapes, and inherited list schema references.
- Do not migrate or delete CTIN-SRM data, packages, assets, or deployment artifacts.
- Break compatibility intentionally only at the application identity and browser-storage namespace boundaries, which is necessary for a distinct project.

## Verification

- Search confirms no live source/config/test references to the old project name or old SPFx web part path remain.
- The SPFx TypeScript build succeeds.
- The Jest suite succeeds.
- Generated manifest and package configuration reference the new TSS identities and artifact names.
