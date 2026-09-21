import { SPHttpClient } from "@microsoft/sp-http";
import { ProjectDataImportRepository, type IProjectDataImportRepository, type IProjectImportConflict } from "../repositories/ProjectDataImportRepository";
import { IParsedProjectRecord, ProjectDataParser } from "./ProjectDataParser";
import { prepareProjectDeviceSource, shouldIgnoreProjectDeviceSerial, type IPreparedProjectRecord } from "./ProjectDeviceSourcePolicy";
import { ProjectDeviceAuditRepository, type IProjectDeviceAuditRepository } from "../repositories/ProjectDeviceAuditRepository";
import { buildProjectImportPreview, findProjectGroupConflicts } from "./ProjectImportComparison";
import { PROJECT_IMPORT_UNKNOWN_VENDOR_CODE } from "../constants";

export interface IProjectDataImportFailure {
  sourceRow: number;
  message: string;
}

export interface IProjectDataImportResult {
  importedRows: number;
  failedRows: IProjectDataImportFailure[];
  conflicts: Array<IProjectImportConflict & { sourceRow: number }>;
  skippedRows: number;
}

type ProjectDataImportStage = "validation" | "customer" | "vendor" | "po" | "device" | "project";

interface IResolvedRow {
  sourceRow: number;
  record: IParsedProjectRecord;
  customerId: number;
  poId?: number;
  deviceId?: number;
  isNewDevice: boolean;
  isProjectOnly: boolean;
}

const DEFAULT_IMPORT_CONCURRENCY = 3;

export class ProjectDataImportService {
  private readonly repository: IProjectDataImportRepository;
  private readonly deviceReader: IProjectDeviceAuditRepository;

  public constructor(
    spHttpClient: SPHttpClient,
    siteUrl: string,
    repository?: IProjectDataImportRepository,
    deviceReader?: IProjectDeviceAuditRepository,
  ) {
    this.repository = repository || new ProjectDataImportRepository(spHttpClient, siteUrl);
    this.deviceReader = deviceReader || new ProjectDeviceAuditRepository(spHttpClient, siteUrl);
  }

  public async importData(
    records: readonly IPreparedProjectRecord[],
    onProgress: (message: string, percent: number) => void,
    concurrency: number = DEFAULT_IMPORT_CONCURRENCY,
  ): Promise<IProjectDataImportResult> {
    const failedRows: IProjectDataImportFailure[] = [];
    const conflicts: Array<IProjectImportConflict & { sourceRow: number }> = [];
    let importedRows = 0;

    onProgress("Đang kiểm tra tính nhất quán của dữ liệu thiết bị...", 2);

    // A blank serial is a project-only scope (for example, license/software), not a device
    // with a missing identity. Description-like values such as "2 module" stay excluded.
    const projectOnlyRecords = records.filter(record => !record.serialNumber.trim());
    const rowsWithSerial = records.filter(record => record.serialNumber.trim());
    const deviceRecords = rowsWithSerial.filter(record => !shouldIgnoreProjectDeviceSerial(record.serialNumber));
    let skippedRows = 0;
    const initialSource = prepareProjectDeviceSource(deviceRecords);
    const needsSupplierRead = deviceRecords.some(record => record.preserveExistingSupplier)
      || initialSource.issues.some(issue => issue.code === "EXCEL_CONFLICT" && issue.field === "VendorId");
    const devices = needsSupplierRead ? await this.deviceReader.getAllDevices() : [];
    const preview = buildProjectImportPreview(deviceRecords, devices, []);
    const projectConflicts = findProjectGroupConflicts([...projectOnlyRecords, ...deviceRecords]);
    const importableRecords = [...projectOnlyRecords, ...deviceRecords];

    // Check parser basic validation errors
    const hasParserErrors = importableRecords.some(r => ProjectDataParser.getValidationErrors(r).length > 0);

    const hasMissingProjectCode = importableRecords.some(r => !r.projectCode.trim());

    // If any row is marked invalid by the preview logic (which includes duplicate keys, project field conflicts, missing names)
    // or has basic parser errors, reject the whole batch to prevent dirty writes.
    const hasPreviewErrors = preview.some(r => r.status === "invalid") || projectConflicts.size > 0;

    if (hasParserErrors || hasPreviewErrors || hasMissingProjectCode) {
      throw new Error("Không thể nhập dữ liệu vì danh sách được chọn chứa dòng lỗi hoặc mâu thuẫn dữ liệu dự án. Vui lòng kiểm tra lại quá trình phân nhóm hợp lệ.");
    }

    const sourcePreparation = prepareProjectDeviceSource(deviceRecords, devices);
    const rowsToImport = [...projectOnlyRecords, ...sourcePreparation.records];
    onProgress(`Dữ liệu hợp lệ. Đang xử lý ${rowsToImport.length} dòng...`, 5);

    if (rowsToImport.length === 0) return { importedRows, failedRows, conflicts, skippedRows };

    const firstDeviceRecord = sourcePreparation.records[0];
    const unknownVendor = firstDeviceRecord
      ? await this.importStage(firstDeviceRecord.sourceRow || 0, firstDeviceRecord, "vendor", () =>
        this.repository.findOrCreateVendor(PROJECT_IMPORT_UNKNOWN_VENDOR_CODE))
      : undefined;

    // Phase 1: resolve customer/vendor/po/device per row (cheap, one-off writes — safe to run per row).
    const resolvedRows: IResolvedRow[] = [];
    let resolvedCount = 0;
    const resolveRow = async (record: IPreparedProjectRecord): Promise<void> => {
      const sourceRow = record.sourceRow || 0;
      const validationErrors = ProjectDataParser.getValidationErrors(record);
      if (validationErrors.length > 0) {
        failedRows.push({ sourceRow, message: validationErrors.join(" ") });
        this.logError({ sourceRow, projectCode: record.projectCode, stage: "validation", record, errors: validationErrors });
      } else {
        try {
          const customer = await this.importStage(sourceRow, record, "customer", () => this.repository.findOrCreateCustomer(record.customer));
          const po = record.po ? await this.importStage(sourceRow, record, "po", () => this.repository.findOrCreateProjectPo(record.po)) : undefined;
          if (!record.serialNumber.trim()) {
            conflicts.push(...[
              ...customer.conflicts,
              ...(po ? po.conflicts : []),
            ].map(conflict => ({ ...conflict, sourceRow })));
            resolvedRows.push({ sourceRow, record, customerId: customer.id, poId: po?.id, isNewDevice: false, isProjectOnly: true });
          } else {
            const supplierCode = record.supplier.trim();
            const usesUnknownVendor = record.preserveExistingSupplier || !supplierCode || supplierCode.toLocaleUpperCase() === PROJECT_IMPORT_UNKNOWN_VENDOR_CODE;
            const vendor = usesUnknownVendor
              ? unknownVendor!
              : await this.importStage(sourceRow, record, "vendor", () => this.repository.findOrCreateVendor(supplierCode));
            const device = await this.importStage(sourceRow, record, "device", () => this.repository.findOrCreateDevice(record, {
              id: vendor.id,
              unknownId: unknownVendor!.id,
              ...(record.preserveExistingSupplier ? { preserveExisting: true } : {}),
            }));
            conflicts.push(...[
              ...customer.conflicts,
              ...(usesUnknownVendor ? [] : vendor.conflicts),
              ...(po ? po.conflicts : []),
              ...device.conflicts,
            ].map(conflict => ({ ...conflict, sourceRow })));
            resolvedRows.push({ sourceRow, record, customerId: customer.id, poId: po?.id, deviceId: device.id, isNewDevice: device.created, isProjectOnly: false });
          }
        } catch (error) {
          failedRows.push({ sourceRow, message: error instanceof Error ? error.message : String(error) });
        }
      }
      resolvedCount++;
      onProgress(`Đang xử lý dữ liệu (${resolvedCount}/${rowsToImport.length})`, 5 + (resolvedCount / (rowsToImport.length || 1)) * 70);
    };

    await this.runWithConcurrency(rowsToImport, concurrency, resolveRow);

    // Phase 2: one write per distinct project, carrying every device and PO resolved for it —
    // avoids re-patching the same project's lookup arrays once per row.
    const projectGroups = this.groupByProjectCode(resolvedRows);
    let projectsWritten = 0;
    const writeProjectGroup = async (group: IResolvedRow[]): Promise<void> => {
      const representative = group[0];
      const poIds = Array.from(new Set(
        group
          .map(row => row.poId)
          .filter((poId): poId is number => Number.isInteger(poId) && poId > 0),
      ));
      const references = {
        customerId: representative.customerId,
        deviceIds: group.map(row => row.deviceId).filter((deviceId): deviceId is number => deviceId !== undefined),
        ...(poIds.length > 0 ? { poIds } : {}),
      };
      try {
        const projectConflicts = await this.importStage(representative.sourceRow, representative.record, "project", () => this.repository.upsertProject(representative.record, references));
        conflicts.push(...projectConflicts.map(conflict => ({ ...conflict, sourceRow: representative.sourceRow })));
        const newDeviceRowCount = group.filter(row => row.isNewDevice).length;
        const projectOnlyRowCount = group.filter(row => row.isProjectOnly).length;
        importedRows += newDeviceRowCount + projectOnlyRowCount;
        skippedRows += group.length - newDeviceRowCount - projectOnlyRowCount;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        group.forEach(row => failedRows.push({ sourceRow: row.sourceRow, message }));
      }
      projectsWritten++;
      onProgress(`Đang ghi dữ liệu dự án (${projectsWritten}/${projectGroups.length})`, 75 + (projectsWritten / (projectGroups.length || 1)) * 25);
    };

    await this.runWithConcurrency(projectGroups, concurrency, writeProjectGroup);

    return { importedRows, failedRows, conflicts, skippedRows };
  }

  private groupByProjectCode(rows: readonly IResolvedRow[]): IResolvedRow[][] {
    const groups = new Map<string, IResolvedRow[]>();
    rows.forEach(row => {
      const key = row.record.projectCode.trim().toLowerCase();
      const group = groups.get(key) || [];
      group.push(row);
      groups.set(key, group);
    });
    return Array.from(groups.values());
  }

  private async runWithConcurrency<T>(items: readonly T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
    let index = 0;
    const runners = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
      while (index < items.length) {
        const current = items[index++];
        await worker(current);
      }
    });
    await Promise.all(runners);
  }

  private async importStage<T>(sourceRow: number, record: IParsedProjectRecord, stage: ProjectDataImportStage, action: () => Promise<T>): Promise<T> {
    this.logInfo({ sourceRow, projectCode: record.projectCode, stage, status: "started", record });
    try {
      const result = await action();
      this.logInfo({ sourceRow, projectCode: record.projectCode, stage, status: "succeeded" });
      return result;
    } catch (error) {
      this.logError({
        sourceRow,
        projectCode: record.projectCode,
        stage,
        record,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  private logInfo(payload: Record<string, unknown>): void {
    console.info(JSON.stringify({ event: "project-data-import", ...payload }));
  }

  private logError(payload: Record<string, unknown>): void {
    console.error(JSON.stringify({ event: "project-data-import", status: "failed", ...payload }));
  }
}
