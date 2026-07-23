import { canPerformSupportAction, type ISupportAccess } from "@features/supportAccess";

import type {
  IHrmDirectorySynchronizationResult,
  ISupportOrganizationRepository,
  ISupportStaff,
  ISupportStaffDraft,
} from "../models/ISupportOrganization";

export default class SupportOrganizationService {
  public constructor(private readonly repository: ISupportOrganizationRepository) {}

  public async synchronize(actor: ISupportAccess): Promise<IHrmDirectorySynchronizationResult> {
    this.ensureOrganizationManager(actor);
    return this.repository.synchronizeDirectory();
  }

  public async saveStaff(
    actor: ISupportAccess,
    draft: ISupportStaffDraft,
    id?: number,
  ): Promise<ISupportStaff> {
    this.ensureOrganizationManager(actor);
    const employeeKey = draft.employeeKey.trim().toLowerCase();
    const employee = (await this.repository.getDirectory()).find(
      (candidate) => candidate.employeeKey === employeeKey && candidate.isInTttk && candidate.syncState === "Synced",
    );
    if (!employee) throw new Error("Employee is not an active TTTK directory member.");
    if (draft.effectiveTo && draft.effectiveTo < draft.effectiveFrom) {
      throw new Error("Support staff effective end must be after its start.");
    }
    if (draft.supportedRegions.length === 0) throw new Error("Select at least one support region.");

    return this.repository.saveStaff({
      ...draft,
      employeeKey,
      emailSnapshot: employee.email,
      displayNameSnapshot: employee.displayName,
      supportedRegions: draft.supportedRegions.slice(),
      note: draft.note?.trim() || undefined,
      configuredByEmail: actor.email,
      configuredAt: new Date(),
    }, id);
  }

  private ensureOrganizationManager(actor: ISupportAccess): void {
    if (!canPerformSupportAction(actor, "ManageSupportOrganization")) {
      throw new Error("Actor is not permitted to manage the support organization.");
    }
  }
}
