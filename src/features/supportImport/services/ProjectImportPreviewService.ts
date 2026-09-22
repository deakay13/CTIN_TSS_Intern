import type { IProjectImportPreviewService } from "../models/IProjectImportComparison";
import type { IProjectImportPreviewRepository } from "../repositories/ProjectImportPreviewRepository";
import type { IParsedProjectRecord } from "./ProjectDataParser";
import type { IProjectDeviceAuditResult } from "./ProjectDeviceAuditService";
import { buildProjectImportPreview } from "./ProjectImportComparison";

export class ProjectImportPreviewService implements IProjectImportPreviewService {
  public constructor(private readonly projectRepository: IProjectImportPreviewRepository) {}

  public async preview(records: readonly IParsedProjectRecord[], audit: IProjectDeviceAuditResult) {
    const [projects, projectPos, assignments] = await Promise.all([
      this.projectRepository.getProjects(),
      this.projectRepository.getProjectPos?.() || Promise.resolve([]),
      this.projectRepository.getProjectPoAssignments?.() || Promise.resolve([]),
    ]);
    return buildProjectImportPreview(records, audit.devices, projects, projectPos, assignments);
  }
}
