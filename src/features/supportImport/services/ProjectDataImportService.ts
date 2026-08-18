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
      } else {
        try {
          const rowConflicts = await this.importRecord(record);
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

  private async importRecord(record: IParsedProjectRecord): Promise<IProjectImportConflict[]> {
    const customer = await this.repository.findOrCreateCustomer(record.customer);
    const vendor = await this.repository.findOrCreateVendor(record.supplier);
    const po = await this.repository.findOrCreateProjectPo(record.po);
    const device = await this.repository.findOrCreateDevice(record, vendor.id);
    const projectConflicts = await this.repository.upsertProject(record, { customerId: customer.id, vendorId: vendor.id, poId: po.id, deviceId: device.id });
    return [...customer.conflicts, ...vendor.conflicts, ...po.conflicts, ...device.conflicts, ...projectConflicts];
  }
}
