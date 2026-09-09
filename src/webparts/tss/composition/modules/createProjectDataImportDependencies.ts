import type { SPHttpClient } from "@microsoft/sp-http";
import type { IProjectDataImportDependencies } from "@features/supportImport/models/IProjectDataImportDependencies";
import { ProjectDataImportRepository } from "@features/supportImport/repositories/ProjectDataImportRepository";
import { ProjectDeviceAuditRepository } from "@features/supportImport/repositories/ProjectDeviceAuditRepository";
import { ProjectImportPreviewRepository } from "@features/supportImport/repositories/ProjectImportPreviewRepository";
import { ImportBatchLogRepository } from "@features/supportImport/repositories/ImportBatchLogRepository";
import { ProjectImportHistoryRepository } from "@features/supportImport/repositories/ProjectImportHistoryRepository";
import { ProjectDataImportService } from "@features/supportImport/services/ProjectDataImportService";
import { ProjectDeviceAuditService } from "@features/supportImport/services/ProjectDeviceAuditService";
import { ProjectImportPreviewService } from "@features/supportImport/services/ProjectImportPreviewService";
import { ProjectImportHistoryService } from "@features/supportImport/services/ProjectImportHistoryService";

export function createProjectDataImportDependencies(client: SPHttpClient, siteUrl: string): IProjectDataImportDependencies {
  return {
    // Each confirmation re-reads the business data; a prior import's cache cannot become the next run's baseline.
    importService: { importData: (records, onProgress, options) => new ProjectDataImportService(
      client, siteUrl, new ProjectDataImportRepository(client, siteUrl),
    ).importData(records, onProgress, options) },
    deviceAuditService: new ProjectDeviceAuditService(new ProjectDeviceAuditRepository(client, siteUrl)),
    previewService: new ProjectImportPreviewService(new ProjectImportPreviewRepository(client, siteUrl)),
    historyService: new ProjectImportHistoryService(
      new ImportBatchLogRepository(client, siteUrl), new ProjectImportHistoryRepository(client, siteUrl),
    ),
  };
}
