import type {
  IFormFieldDefinition,
  IFormTemplateRepository,
  IFormTemplateVersion,
} from "@features/dynamicForms";
import {
  getTemplateCodeVersionKey,
  normalizeTemplateCode,
} from "@features/dynamicForms/services/policies/templateVersionPolicy";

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

  public async get(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion | undefined> {
    const normalizedCode = normalizeTemplateCode(templateCode);
    const found = this.templates.find((item) =>
      normalizeTemplateCode(item.templateCode) === normalizedCode &&
      item.version === version);
    return found ? clone(found) : undefined;
  }

  public async saveDraft(
    template: IFormTemplateVersion,
  ): Promise<IFormTemplateVersion> {
    const normalizedCode = normalizeTemplateCode(template.templateCode);
    const duplicate = this.templates.find((item) =>
      normalizeTemplateCode(item.templateCode) === normalizedCode &&
      item.status === "Draft" &&
      item.version !== template.version);
    if (duplicate) {
      throw new Error(
        `Template '${template.templateCode}' already has a Draft version.`,
      );
    }
    const index = this.templates.findIndex((item) =>
      normalizeTemplateCode(item.templateCode) === normalizedCode &&
      item.version === template.version);
    const saved = clone({
      ...template,
      templateCode: normalizedCode,
    });
    if (index >= 0) this.templates[index] = saved;
    else this.templates.push(saved);
    return clone(saved);
  }

  public async publish(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    const normalizedCode = normalizeTemplateCode(templateCode);
    const target = this.require(templateCode, version);
    if (target.status !== "Draft") {
      throw new Error("Only Draft templates can be published.");
    }
    this.templates = this.templates.map((template) => {
      if (normalizeTemplateCode(template.templateCode) === normalizedCode &&
        template.status === "Published") {
        return { ...template, status: "Archived" };
      }
      if (normalizeTemplateCode(template.templateCode) === normalizedCode &&
        template.version === version) {
        return { ...template, status: "Published" };
      }
      return template;
    });
    return clone(this.require(templateCode, version));
  }

  public async archive(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    const target = this.require(templateCode, version);
    target.status = "Archived";
    return clone(target);
  }

  public async getFields(
    templateCode: string,
    version: number,
  ): Promise<readonly IFormFieldDefinition[]> {
    return clone(
      this.fields[getTemplateCodeVersionKey(templateCode, version)] || [],
    );
  }

  public async saveFields(
    templateCode: string,
    version: number,
    fields: readonly IFormFieldDefinition[],
  ): Promise<readonly IFormFieldDefinition[]> {
    this.require(templateCode, version);
    const identity = getTemplateCodeVersionKey(templateCode, version);
    this.fields[identity] =
      clone(fields) as IFormFieldDefinition[];
    return clone(this.fields[identity]);
  }

  private require(
    templateCode: string,
    version: number,
  ): IFormTemplateVersion {
    const normalizedCode = normalizeTemplateCode(templateCode);
    const found = this.templates.find((item) =>
      normalizeTemplateCode(item.templateCode) === normalizedCode &&
      item.version === version);
    if (!found) {
      throw new Error(`Template '${templateCode}' v${version} was not found.`);
    }
    return found;
  }
}
