# Project data import design

## Goal

Import the supplied project workbook or CSV into SharePoint lists while preserving existing project records, creating missing references, and reporting individual row failures without preventing valid rows from being imported.

## Scope

- Accept `.xlsx` and `.csv` project data files.
- Read the worksheet named `Tổng hợp` from an XLSX file; reject the file with a clear error when that worksheet is absent.
- Map source columns by header, including `PartNumbet` and `Supplier` (which means Vendor).
- Synchronize `TSS_Customers`, `TSS_ProjectPOs`, then create or update `TSS_Projects` by `ProjectCode`.
- `DeviceName`, `PartNumber`, `SerialNumber`, `Vendor`, and the support start/end dates are never taken from the import file — they are read from the matching `TSS_Devices` record. The device must already exist in `TSS_Devices`; the import never creates or updates devices.
- Show results for each failed row and allow valid rows to complete.

## Data rules

| Entity | Rule |
| --- | --- |
| Customer | Create with `CustomerCode` and `CustomerName` from `Customer`; `Region = Toàn quốc`, `ServiceGroup = Bảo hành`, `CustomerEmail = ""`, and `IsActive = true` when it does not exist. |
| Project PO | Create with `POCode` and `Title` from `PO`; `Status = Active` when it does not exist. Existing POs are not changed. |
| Device | Looked up by `SerialNumberNormalized` from the file's `SerialNumber`. Never created or updated by this import. A row whose `SerialNumber` has no match fails with a row-level error. `VendorId`, `SupportStartAt`, and `SupportEndAt` on the matched device supply the project's Vendor and support dates. |
| Project | Upsert by `ProjectCode`; set Customer, Vendor (from the matched Device), PO, and Device lookup values, and `SupStartDate`/`SupEndDate` from the matched Device's support dates. Do not send `Title`. |

## Architecture

Create `ProjectDataImportRepository` as the SharePoint persistence boundary. It owns all OData reads, page traversal below 5,000 rows, payload construction, lookup serialization, and response/error handling.

`ProjectDataImportService` remains the use-case coordinator. It validates each parsed record, resolves/creates Customer and PO references, looks up the Device by serial number (failing the row when absent), upserts the project using the Device's Vendor and support dates, and returns row-level outcomes. The ViewModel presents parser and import results; the page accepts both supported formats and uses Vietnamese user-facing text.

## Validation and error handling

Before persistence, validate the required source values: ProjectCode, ProjectName, PO, SerialNumber, Customer, StartDate, EndDate, CustomerWarning, and VendorWarning. A row missing any of these fields is rejected with its source row number.

Each valid row is processed independently. A SharePoint error records a failed row result and processing continues. The final operation succeeds when one or more rows are completed; it reports a summary and all failed row messages. No existing reference or Project is deleted.

## SharePoint details

- Query lookup fields with `$select` child properties (e.g. `VendorIdId`, `SupportStartAt`, `SupportEndAt` on `TSS_Devices`).
- Serialize `DeviceId` as a multi-lookup REST value (`DeviceIdId: [deviceId]`).
- Use `CustomerIdId`, `VendorIdId`, and `POIdId` for single lookups.
- Follow continuation links and use a page size lower than 5,000.
- Check every REST response and include the list/row context in technical errors.

## Verification

- Parser tests cover the supplied XLSX column layout, CSV compatibility, header-based mapping, and date normalization.
- Repository/service tests cover creation payload defaults, Device lookup by serial number (found and not-found), PO status, Device multi-lookup payload, omission of Project Title, pagination, and one-failed-row/one-successful-row behavior.
- Run targeted Jest tests using the local binary and `--runInBand`.

## Non-goals

- No changes to SharePoint list schema.
- No change to existing Customer or PO data beyond creating missing records.
- No creation, update, or deletion of `TSS_Vendor` or `TSS_Devices` data by this import.
- No generic import-framework refactor and no new package dependency.
