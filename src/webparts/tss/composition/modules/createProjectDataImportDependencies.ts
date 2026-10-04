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
import { ProjectPoImportRepository } from "@features/supportImport/repositories/ProjectPoImportRepository";
import { ProjectPoDeviceImportRepository } from "@features/supportImport/repositories/ProjectPoDeviceImportRepository";
import { ENV_TSS_PROJECT_POS_LIST_TITLE, ENV_TSS_PROJECT_PO_DEVICES_LIST_TITLE } from "@config/EnvConfig";

export function createProjectDataImportDependencies(
  client: SPHttpClient,
  siteUrl: string,
  onImported?: () => void,
): IProjectDataImportDependencies {
  // Both the audit (duplicate-Project-Code check) and the preview need the Project list; each still
  // re-fetches it independently on every reconcile — same no-caching policy as importService above —
  // this just avoids constructing the repository twice.
  const projectPreviewRepository = new ProjectImportPreviewRepository(client, siteUrl);
  return {
    // Each confirmation re-reads the business data; a prior import's cache cannot become the next run's baseline.
    importService: { importData: async (records, onProgress, options) => {
      const result = await new ProjectDataImportService(
        client, siteUrl, new ProjectDataImportRepository(client, siteUrl),
        undefined,
        new ProjectPoImportRepository(client, siteUrl, ENV_TSS_PROJECT_POS_LIST_TITLE || "TSS_ProjectPOs"),
        new ProjectPoDeviceImportRepository(client, siteUrl, ENV_TSS_PROJECT_PO_DEVICES_LIST_TITLE || "TSS_ProjectPODevices"),
      ).importData(records, onProgress, options);
      onImported?.();
      return result;
    } },
    deviceAuditService: new ProjectDeviceAuditService(
      new ProjectDeviceAuditRepository(client, siteUrl), undefined, projectPreviewRepository,
    ),
    previewService: new ProjectImportPreviewService(projectPreviewRepository),
    historyService: new ProjectImportHistoryService(
      new ImportBatchLogRepository(client, siteUrl), new ProjectImportHistoryRepository(client, siteUrl),
    ),
  };
}
