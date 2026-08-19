import { SPHttpClient } from "@microsoft/sp-http";
import { ProjectDataImportRepository, type IProjectDataImportRepository, type IProjectImportConflict } from "../repositories/ProjectDataImportRepository";
import { IParsedProjectRecord, ProjectDataParser } from "./ProjectDataParser";

export interface IProjectDataImportFailure {
  sourceRow: number;
  message: string;
}

export interface IProjectDataImportResult {
  importedRows: number;
  failedRows: IProjectDataImportFailure[];
  conflicts: Array<IProjectImportConflict & { sourceRow: number }>;
}

type ProjectDataImportStage = "validation" | "customer" | "vendor" | "po" | "device" | "project";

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
  ): Promise<IProjectDataImportResult> {
    const failedRows: IProjectDataImportFailure[] = [];
    const conflicts: Array<IProjectImportConflict & { sourceRow: number }> = [];
    let importedRows = 0;
    onProgress("Đang nhập dữ liệu dự án...", 5);

    for (let index = 0; index < records.length; index++) {
      const record = records[index];
      const sourceRow = record.sourceRow || index + 2;
      const validationErrors = ProjectDataParser.getValidationErrors(record);
      if (validationErrors.length > 0) {
        failedRows.push({ sourceRow, message: validationErrors.join(" ") });
        this.logError({
          sourceRow,
          projectCode: record.projectCode,
          stage: "validation",
          record,
          errors: validationErrors,
        });
      } else {
        try {
          const rowConflicts = await this.importRecord(record, sourceRow);
          conflicts.push(...rowConflicts.map(conflict => ({ ...conflict, sourceRow })));
          importedRows++;
        } catch (error) {
          failedRows.push({ sourceRow, message: error instanceof Error ? error.message : String(error) });
        }
      }
      onProgress(`Đang nhập dữ liệu dự án (${index + 1}/${records.length})`, 5 + ((index + 1) / records.length) * 95);
    }

    return { importedRows, failedRows, conflicts };
  }

  private async importRecord(record: IParsedProjectRecord, sourceRow: number): Promise<IProjectImportConflict[]> {
    const customer = await this.importStage(sourceRow, record, "customer", () => this.repository.findOrCreateCustomer(record.customer));
    const vendor = await this.importStage(sourceRow, record, "vendor", () => this.repository.findOrCreateVendor(record.supplier));
    const po = record.po ? await this.importStage(sourceRow, record, "po", () => this.repository.findOrCreateProjectPo(record.po)) : undefined;
    const device = await this.importStage(sourceRow, record, "device", () => this.repository.findOrCreateDevice(record, vendor.id));
    const references = {
      customerId: customer.id, vendorId: vendor.id, deviceId: device.id,
      supStartDate: record.startDateSup, supEndDate: record.endDateSup, ...(po ? { poId: po.id } : {}),
    };
    const projectConflicts = await this.importStage(sourceRow, record, "project", () => this.repository.upsertProject(record, references));
    return [...customer.conflicts, ...vendor.conflicts, ...(po ? po.conflicts : []), ...device.conflicts, ...projectConflicts];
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
