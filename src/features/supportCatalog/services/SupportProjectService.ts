import { SUPPORT_REGIONS } from "@features/supportCore";

import type { ISupportCatalogManagement, ISupportProjectDraft } from "../models/ISupportCatalogManagement";
import type { ISupportProject } from "../models/ISupportProject";

const normalizeRequiredText = (value: string, label: string): string => {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${label} is required.`);
  return normalized;
};

export default class SupportProjectService {
  public constructor(private readonly catalog: ISupportCatalogManagement) {}

  public async save(draft: ISupportProjectDraft, id?: number): Promise<ISupportProject> {
    const project = this.normalize(draft);
    const projects = await this.catalog.listProjects();
    const duplicate = projects.find((item) => item.id !== id && item.code === project.code);
    if (duplicate) throw new Error("Support project code already exists.");
    return this.catalog.saveProject(project, id);
  }

  private normalize(draft: ISupportProjectDraft): ISupportProjectDraft {
    const code = normalizeRequiredText(draft.code, "Support project code").toUpperCase();
    const customerName = normalizeRequiredText(draft.customerName, "Customer name");
    if (SUPPORT_REGIONS.indexOf(draft.owningRegion) < 0) throw new Error("Support region is invalid.");
    if (draft.customerServiceEndAt <= draft.customerServiceStartAt) {
      throw new Error("Customer service end must be after its start.");
    }
    if (draft.vendorServiceStartAt && draft.vendorServiceEndAt && draft.vendorServiceEndAt <= draft.vendorServiceStartAt) {
      throw new Error("Vendor service end must be after its start.");
    }
    return { ...draft, code, customerName };
  }
}
