import { SPHttpClient } from "@microsoft/sp-http";
import { ProjectDataImportRepository, type IProjectDataImportRepository, type IProjectImportConflict } from "../repositories/ProjectDataImportRepository";
import { IParsedProjectRecord, ProjectDataParser } from "./ProjectDataParser";
import { prepareProjectDeviceSource } from "./ProjectDeviceSourcePolicy";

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
  deviceId: number;
  isNewDevice: boolean;
}

const DEFAULT_IMPORT_CONCURRENCY = 5;

export class ProjectDataImportService {
  private readonly repository: IProjectDataImportRepository;

  public constructor(
    spHttpClient: SPHttpClient,
    siteUrl: string,
    repository?: IProjectDataImportRepository,
  ) {
    this.repository = repository || new ProjectDataImportRepository(spHttpClient, siteUrl);
  }

  public async importData(
    records: readonly IParsedProjectRecord[],
    onProgress: (message: string, percent: number) => void,
    concurrency: number = DEFAULT_IMPORT_CONCURRENCY,
  ): Promise<IProjectDataImportResult> {
    const failedRows: IProjectDataImportFailure[] = [];
    const conflicts: Array<IProjectImportConflict & { sourceRow: number }> = [];
    let importedRows = 0;

    onProgress("Đang kiểm tra tính nhất quán của dữ liệu thiết bị...", 2);
    const sourcePreparation = prepareProjectDeviceSource(records);
    if (sourcePreparation.issues.length > 0) {
      const affectedRows = new Set(sourcePreparation.issues.flatMap(issue => issue.sourceRows));
      throw new Error(
        `Không thể nhập dữ liệu vì có ${sourcePreparation.issues.length} lỗi thiết bị tại ${affectedRows.size} dòng. `
        + "Hãy tải báo cáo đối soát để kiểm tra và sửa tập tin Excel.",
      );
    }

    const rowsToImport = sourcePreparation.records;
    let skippedRows = 0;
    onProgress(`Dữ liệu thiết bị hợp lệ. Đang xử lý ${rowsToImport.length} dòng...`, 5);

    // Phase 1: resolve customer/vendor/po/device per row (cheap, one-off writes — safe to run per row).
    const resolvedRows: IResolvedRow[] = [];
    let resolvedCount = 0;
    const resolveRow = async (record: IParsedProjectRecord): Promise<void> => {
      const sourceRow = record.sourceRow || 0;
      const validationErrors = ProjectDataParser.getValidationErrors(record);
      if (validationErrors.length > 0) {
        failedRows.push({ sourceRow, message: validationErrors.join(" ") });
        this.logError({ sourceRow, projectCode: record.projectCode, stage: "validation", record, errors: validationErrors });
      } else {
        try {
          const customer = await this.importStage(sourceRow, record, "customer", () => this.repository.findOrCreateCustomer(record.customer));
          const vendor = record.supplier ? await this.importStage(sourceRow, record, "vendor", () => this.repository.findOrCreateVendor(record.supplier)) : undefined;
          const po = record.po ? await this.importStage(sourceRow, record, "po", () => this.repository.findOrCreateProjectPo(record.po)) : undefined;
          const device = await this.importStage(sourceRow, record, "device", () => this.repository.findOrCreateDevice(record, vendor?.id));
          conflicts.push(...[...customer.conflicts, ...(vendor ? vendor.conflicts : []), ...(po ? po.conflicts : []), ...device.conflicts].map(conflict => ({ ...conflict, sourceRow })));
          resolvedRows.push({ sourceRow, record, customerId: customer.id, poId: po?.id, deviceId: device.id, isNewDevice: device.created });
        } catch (error) {
          failedRows.push({ sourceRow, message: error instanceof Error ? error.message : String(error) });
        }
      }
      resolvedCount++;
      onProgress(`Đang xử lý thiết bị (${resolvedCount}/${rowsToImport.length})`, 5 + (resolvedCount / (rowsToImport.length || 1)) * 70);
    };

    await this.runWithConcurrency(rowsToImport, concurrency, resolveRow);

    // Phase 2: one write per distinct project, carrying every device resolved for it —
    // avoids re-patching the same project's DeviceId lookup array once per row.
    const projectGroups = this.groupByProjectCode(resolvedRows);
    let projectsWritten = 0;
    const writeProjectGroup = async (group: IResolvedRow[]): Promise<void> => {
      const representative = group[0];
      const references = {
        customerId: representative.customerId,
        deviceIds: group.map(row => row.deviceId),
        ...(representative.poId !== undefined ? { poId: representative.poId } : {}),
      };
      try {
        const projectConflicts = await this.importStage(representative.sourceRow, representative.record, "project", () => this.repository.upsertProject(representative.record, references));
        conflicts.push(...projectConflicts.map(conflict => ({ ...conflict, sourceRow: representative.sourceRow })));
        const newRowCount = group.filter(row => row.isNewDevice).length;
        importedRows += newRowCount;
        skippedRows += group.length - newRowCount;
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
