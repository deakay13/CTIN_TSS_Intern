import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type { IFrmRuntimeCapabilities } from "../contracts/IFrmRuntimeCapabilities";
import type { IFrmScopeCatalogPort } from "../contracts/IFrmScopeCatalogPort";
import type { IFormTemplateRepository } from "../contracts/IFormTemplateRepository";
import type { IFormTemplateVersion } from "../models/formTemplate";
import { validateFieldDefinitions } from "./policies/fieldConfigurationPolicy";
import {
  assertDraftEditable,
  validateTemplateDraft,
} from "./policies/templateLifecyclePolicy";

export default class FormTemplateLifecycleService {
  public constructor(
    private readonly templates: IFormTemplateRepository,
    private readonly authorization: IFrmAuthorizationPort,
    private readonly scopes: IFrmScopeCatalogPort,
    private readonly capabilities: IFrmRuntimeCapabilities,
  ) {}

  public async list(signal?: AbortSignal): Promise<readonly IFormTemplateVersion[]> {
    this.require("ViewTemplates");
    return this.templates.list(signal);
  }

  public async get(
    templateCode: string,
    version: number,
    signal?: AbortSignal,
  ): Promise<IFormTemplateVersion | undefined> {
    this.require("ViewTemplates");
    return this.templates.get(templateCode, version, signal);
  }




  public async saveDraft(
    draft: IFormTemplateVersion,
  ): Promise<IFormTemplateVersion> {
    this.require("ManageTemplates");
    assertDraftEditable(draft);
    const findings = validateTemplateDraft(draft);
    if (findings.length) throw new Error(findings.join(" "));
    if (
      draft.scope.type !== "Default" &&
      !await this.scopes.isActiveScopeKey(
        draft.scope.type,
        draft.scope.valueKey || "",
      )
    ) {
      throw new Error(`Khóa phạm vi ${draft.scope.type} '${draft.scope.valueKey}' không hoạt động.`);
    }
    return this.templates.saveDraft(draft);
  }

  public async createNextDraft(
    templateCode: string,
  ): Promise<IFormTemplateVersion> {
    this.require("ManageTemplates");
    if (!this.capabilities.canCreateIndependentFormVersions) {
      throw new Error(
        "Cấu hình SharePoint hiện tại chỉ hỗ trợ một phiên bản cho mỗi mã mẫu. " +
        "Không thể tạo phiên bản mới cho tới khi khóa dữ liệu được điều chỉnh.",
      );
    }
    const versions = (await this.templates.list())
      .filter((template) => template.templateCode === templateCode);
    if (!versions.length) throw new Error(`Không tìm thấy mẫu '${templateCode}'.`);
    if (versions.some((template) => template.status === "Draft")) {
      throw new Error(`Mẫu '${templateCode}' đã có một phiên bản Bản nháp.`);
    }
    const source = versions.slice().sort((left, right) => right.version - left.version)[0];
    const draft: IFormTemplateVersion = {
      ...source,
      version: source.version + 1,
      status: "Draft",
    };
    await this.templates.saveDraft(draft);
    const fields = await this.templates.getFields(source.templateCode, source.version);
    await this.templates.saveFields(draft.templateCode, draft.version, fields);
    return draft;
  }

  public async publish(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    this.require("PublishTemplates");
    const draft = await this.requireTemplate(templateCode, version);
    assertDraftEditable(draft);
    const fields = await this.templates.getFields(templateCode, version);
    const findings = [
      ...validateTemplateDraft(draft),
      ...validateFieldDefinitions(fields),
    ];
    if (findings.length) throw new Error(findings.join(" "));
    return this.templates.publish(templateCode, version);
  }

  public async archive(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    this.require("ManageTemplates");
    const template = await this.requireTemplate(templateCode, version);
    if (template.status === "Archived") return template;
    return this.templates.archive(templateCode, version);
  }

  private require(permission: Parameters<IFrmAuthorizationPort["can"]>[0]): void {
    if (!this.authorization.can(permission)) {
      throw new Error(`Cần quyền '${permission}' để thực hiện thao tác này.`);
    }
  }

  private async requireTemplate(
    templateCode: string,
    version: number,
  ): Promise<IFormTemplateVersion> {
    const template = await this.templates.get(templateCode, version);
    if (!template) throw new Error(`Không tìm thấy mẫu '${templateCode}' v${version}.`);
    return template;
  }
}
