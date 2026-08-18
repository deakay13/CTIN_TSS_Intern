# Project data import design

## Goal

Import the supplied project workbook or CSV into SharePoint lists while preserving existing project records, creating missing references, and reporting individual row failures without preventing valid rows from being imported.

## Scope

- Accept `.xlsx` and `.csv` project data files.
- Read the worksheet named `Tổng hợp` from an XLSX file; reject the file with a clear error when that worksheet is absent.
- Map source columns by header, including `PartNumbet` and `Supplier` (which means Vendor).
- Synchronize `TSS_Customers`, `TSS_Vendor`, `TSS_ProjectPOs`, `TSS_Devices`, then create or update `TSS_Projects` by `ProjectCode`.
- Show results for each failed row and allow valid rows to complete.

## Data rules

| Entity | Rule when the referenced record does not exist |
| --- | --- |
| Customer | Create with `CustomerCode` and `CustomerName` from `Customer`; `Region = Toàn quốc`, `ServiceGroup = Bảo hành`, `CustomerEmail = ""`, and `IsActive = true`. |
| Vendor | Create with `VendorID` and `VendorName` from `Supplier`. |
| Project PO | Create with `POCode` and `Title` from `PO`; `Status = Active`. Existing POs are not changed. |
| Device | Create with `DeviceCode` and `SerialNumberNormalized` from `SerialNumber`, mapped `DeviceName` and `PartNumber`, `Status = Đang hoạt động`, and the resolved `VendorId`. |
| Project | Upsert by `ProjectCode`; set Customer, Vendor, PO and Device lookup values. Do not send `Title`. |

The `Supplier` column is always mapped to `VendorIdId`, never to `SupplierIdId`.

## Architecture

Create `ProjectDataImportRepository` as the SharePoint persistence boundary. It owns all OData reads, page traversal below 5,000 rows, payload construction, lookup serialization, and response/error handling.

`ProjectDataImportService` remains the use-case coordinator. It validates each parsed record, resolves/creates the references through the repository, upserts the project, and returns row-level outcomes. The ViewModel presents parser and import results; the page accepts both supported formats and uses Vietnamese user-facing text.

## Validation and error handling

Before persistence, validate the required source values: ProjectCode, ProjectName, PO, SerialNumber, Customer, StartDate, EndDate, CustomerWarning, and VendorWarning. A row missing any of these fields is rejected with its source row number.

Each valid row is processed independently. A SharePoint error records a failed row result and processing continues. The final operation succeeds when one or more rows are completed; it reports a summary and all failed row messages. No existing reference or Project is deleted.

## SharePoint details

- Query lookup fields with `$select` child properties and `$expand`.
- Serialize `DeviceId` as a multi-lookup REST value (`DeviceIdId: { results: [deviceId] }`).
- Use `CustomerIdId`, `VendorIdId`, and `POIdId` for single lookups.
- Follow continuation links and use a page size lower than 5,000.
- Check every REST response and include the list/row context in technical errors.

## Verification

- Parser tests cover the supplied XLSX column layout, CSV compatibility, header-based mapping, and date normalization.
- Repository/service tests cover creation payload defaults, Vendor mapping, PO status, Device multi-lookup payload, omission of Project Title, pagination, and one-failed-row/one-successful-row behavior.
- Run targeted Jest tests using the local binary and `--runInBand`.

## Non-goals

- No changes to SharePoint list schema.
- No change to existing Customer, Vendor, PO, or Device data beyond creating missing records.
- No generic import-framework refactor and no new package dependency.
