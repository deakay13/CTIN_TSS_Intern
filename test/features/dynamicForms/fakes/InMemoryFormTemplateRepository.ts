import type {
  IFormFieldDefinition,
  IFormTemplateRepository,
  IFormTemplateVersion,
} from "@features/dynamicForms";

const clone = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value)) as T;

const key = (templateCode: string, version: number): string =>
  `${templateCode.trim().toUpperCase()}::${version}`;

export default class InMemoryFormTemplateRepository
implements IFormTemplateRepository {
  public constructor(
    private templates: IFormTemplateVersion[],
    private readonly fields: Record<string, IFormFieldDefinition[]>,
  ) {}

  public async list(): Promise<readonly IFormTemplateVersion[]> {
    return clone(this.templates);
  }

  public async get(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion | undefined> {
    const found = this.templates.find((item) =>
      item.templateCode === templateCode && item.version === version);
    return found ? clone(found) : undefined;
  }

  public async saveDraft(
    template: IFormTemplateVersion,
  ): Promise<IFormTemplateVersion> {
    const duplicate = this.templates.find((item) =>
      item.templateCode === template.templateCode &&
      item.status === "Draft" &&
      item.version !== template.version);
    if (duplicate) {
      throw new Error(
        `Template '${template.templateCode}' already has a Draft version.`,
      );
    }
    const index = this.templates.findIndex((item) =>
      item.templateCode === template.templateCode &&
      item.version === template.version);
    const saved = clone(template);
    if (index >= 0) this.templates[index] = saved;
    else this.templates.push(saved);
    return clone(saved);
  }

  public async publish(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    const target = this.require(templateCode, version);
    if (target.status !== "Draft") {
      throw new Error("Only Draft templates can be published.");
    }
    this.templates = this.templates.map((template) => {
      if (template.templateCode === templateCode &&
        template.status === "Published") {
        return { ...template, status: "Archived" };
      }
      if (template.templateCode === templateCode &&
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
    return clone(this.fields[key(templateCode, version)] || []);
  }

  public async saveFields(
    templateCode: string,
    version: number,
    fields: readonly IFormFieldDefinition[],
  ): Promise<readonly IFormFieldDefinition[]> {
    this.require(templateCode, version);
    this.fields[key(templateCode, version)] =
      clone(fields) as IFormFieldDefinition[];
    return clone(this.fields[key(templateCode, version)]);
  }

  private require(
    templateCode: string,
    version: number,
  ): IFormTemplateVersion {
    const found = this.templates.find((item) =>
      item.templateCode === templateCode && item.version === version);
    if (!found) {
      throw new Error(`Template '${templateCode}' v${version} was not found.`);
    }
    return found;
  }
}

