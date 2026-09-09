import type { ProjectDataImportService } from "../services/ProjectDataImportService";
import type { ProjectDeviceAuditService } from "../services/ProjectDeviceAuditService";
import type { IProjectImportPreviewService } from "./IProjectImportComparison";
import type { IProjectImportHistoryService } from "./IProjectImportHistory";

export interface IProjectDataImportDependencies {
  importService: Pick<ProjectDataImportService, "importData">;
  deviceAuditService: Pick<ProjectDeviceAuditService, "audit" | "createCsv">;
  previewService: IProjectImportPreviewService;
  historyService: IProjectImportHistoryService;
}
