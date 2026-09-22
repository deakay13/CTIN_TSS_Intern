import type { IProjectDataImportResult } from "./ProjectDataImportService";

export const PROJECT_PO_IMPORT_SUMMARY_FILE_NAME = "project-po-import-summary.json";

export function serializeProjectPoImportSummary(result: IProjectDataImportResult): string {
  return JSON.stringify({
    projectPosCreated: result.projectPosCreated,
    projectPosUpdated: result.projectPosUpdated,
    assignmentsCreated: result.assignmentsCreated,
    assignmentsUpdated: result.assignmentsUpdated || 0,
    assignmentsSkipped: result.assignmentsSkipped,
    unassignedRows: result.unassignedRows,
  }, null, 2);
}
