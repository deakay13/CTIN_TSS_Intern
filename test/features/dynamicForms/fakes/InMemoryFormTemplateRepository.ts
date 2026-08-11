import type {
  IFormFieldDefinition,
  IFormTemplateRepository,
  IFormTemplateRevision,
  IFormTemplateVersion,
} from "@features/dynamicForms";
import { normalizeTemplateCode } from "@features/dynamicForms/services/policies/templateVersionPolicy";

const clone = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value)) as T;

export default class InMemoryFormTemplateRepository
implements IFormTemplateRepository {
  public constructor(
    private templates: IFormTemplateVersion[],
    private readonly fields: Record<string, IFormFieldDefinition[]>,
  ) {}

  public async list(): Promise<readonly IFormTemplateVersion[]> {
    return clone(this.templates);
  }

  public async listByTemplateCode(
    templateCode: string,
  ): Promise<readonly IFormTemplateVersion[]> {
    const normalizedCode = normalizeTemplateCode(templateCode);
    return clone(this.templates.filter((item) =>
      normalizeTemplateCode(item.templateCode) === normalizedCode));
  }

  public async listVersions(itemId: number): Promise<readonly IFormTemplateRevision[]> {
    const template = this.templates.find((item) => item.id === itemId);
    if (!template) return [];
    return [{
      versionId: template.version * 512,
      revisionLabel: template.revisionLabel || `${template.version}.0`,
      created: "2026-08-10T00:00:00.000Z",
      isCurrentVersion: true,
      template: clone(template),
    }];
  }

  public async get(
    templateCode: string,
    _version: number,
  ): Promise<IFormTemplateVersion | undefined> {
    const normalizedCode = normalizeTemplateCode(templateCode);
    const found = this.templates.find((item) =>
      normalizeTemplateCode(item.templateCode) === normalizedCode);
    return found ? clone(found) : undefined;
  }

  public async saveDraft(
    template: IFormTemplateVersion,
  ): Promise<IFormTemplateVersion> {
    const normalizedCode = normalizeTemplateCode(template.templateCode);
    const index = this.templates.findIndex((item) =>
      normalizeTemplateCode(item.templateCode) === normalizedCode);
    if (index >= 0 && this.templates[index].status !== "Draft") {
      throw new Error("Bản nháp mới được phép chỉnh sửa.");
    }
    const version = index >= 0 ? this.templates[index].version : 0;
    const technicalRevision = index >= 0
      ? this.getTechnicalRevision(this.templates[index].revisionLabel) + 1
      : 1;
    const saved = clone({
      ...template,
      templateCode: normalizedCode,
      id: index >= 0 ? this.templates[index].id : this.templates.length + 1,
      version,
      revisionLabel: `${technicalRevision}.0`,
    });
    if (index >= 0) this.templates[index] = saved;
    else this.templates.push(saved);
    return clone(saved);
  }

  public async setStatus(
    templateCode: string,
    _version: number,
    status: IFormTemplateVersion["status"],
  ): Promise<IFormTemplateVersion> {
    const target = this.require(templateCode);
    if (target.status === status) return clone(target);
    target.status = status;
    if (status === "Published") target.version += 1;
    target.revisionLabel = `${this.getTechnicalRevision(target.revisionLabel) + 1}.0`;
    return clone(target);
  }

  public async getFields(
    templateCode: string,
    _version: number,
  ): Promise<readonly IFormFieldDefinition[]> {
    return clone(
      this.fields[normalizeTemplateCode(templateCode)] || [],
    );
  }

  public async saveFields(
    templateCode: string,
    _version: number,
    fields: readonly IFormFieldDefinition[],
  ): Promise<readonly IFormFieldDefinition[]> {
    this.require(templateCode);
    const identity = normalizeTemplateCode(templateCode);
    this.fields[identity] =
      clone(fields) as IFormFieldDefinition[];
    return clone(this.fields[identity]);
  }

  private require(
    templateCode: string,
  ): IFormTemplateVersion {
    const normalizedCode = normalizeTemplateCode(templateCode);
    const found = this.templates.find((item) =>
      normalizeTemplateCode(item.templateCode) === normalizedCode);
    if (!found) {
      throw new Error(`Template '${templateCode}' was not found.`);
    }
    return found;
  }

  private getTechnicalRevision(revisionLabel?: string): number {
    const value = Number((revisionLabel || "0.0").split(".")[0]);
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  }
}
