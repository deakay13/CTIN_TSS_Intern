import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type { IFormTemplateRepository } from "../contracts/IFormTemplateRepository";
import type { IFormFieldDefinition } from "../models/formField";
import {
  sortFieldDefinitions,
  validateFieldDefinitions,
} from "./policies/fieldConfigurationPolicy";
import { isFrmScopeAllowed } from "./policies/frmAuthorizationPolicy";
import { assertDraftEditable } from "./policies/templateLifecyclePolicy";

export default class FieldDefinitionService {
  public constructor(
    private readonly templates: IFormTemplateRepository,
    private readonly authorization: IFrmAuthorizationPort,
  ) {}

  public async getFields(
    templateCode: string,
    version: number,
    signal?: AbortSignal,
  ): Promise<readonly IFormFieldDefinition[]> {
    if (!this.authorization.can("ViewTemplates")) {
      throw new Error("Cần quyền 'ViewTemplates' để xem biểu mẫu.");
    }
    const template = await this.templates.get(templateCode, version, signal);
    if (template && !isFrmScopeAllowed(this.authorization, "ViewTemplates", template.scope)) {
      throw new Error("Bạn không có phạm vi dữ liệu để xem biểu mẫu này.");
    }
    return sortFieldDefinitions(
      await this.templates.getFields(templateCode, version, signal),
    );
  }

  public async getCurrentFields(
    templateCode: string,
    signal?: AbortSignal,
  ): Promise<readonly IFormFieldDefinition[]> {
    if (!this.authorization.can("ViewTemplates")) {
      throw new Error("Cần quyền 'ViewTemplates' để xem biểu mẫu.");
    }
    const template = (await this.templates.listByTemplateCode(templateCode, signal))[0];
    if (!template) return [];
    if (!isFrmScopeAllowed(this.authorization, "ViewTemplates", template.scope)) {
      throw new Error("Bạn không có phạm vi dữ liệu để xem biểu mẫu này.");
    }
    return sortFieldDefinitions(
      await this.templates.getFields(templateCode, template.version, signal),
    );
  }

  public async saveFields(
    templateCode: string,
    version: number,
    fields: readonly IFormFieldDefinition[],
  ): Promise<readonly IFormFieldDefinition[]> {
    if (!this.authorization.can("ManageTemplates")) {
      throw new Error("Cần quyền 'ManageTemplates' để cấu hình trường.");
    }
    const template = await this.templates.get(templateCode, version);
    if (!template) throw new Error(`Không tìm thấy biểu mẫu '${templateCode}', Phiên bản ${version}.`);
    if (!isFrmScopeAllowed(this.authorization, "ManageTemplates", template.scope)) {
      throw new Error("Bạn không có phạm vi dữ liệu để cấu hình biểu mẫu này.");
    }
    assertDraftEditable(template);
    const sorted = sortFieldDefinitions(fields);
    const findings = validateFieldDefinitions(sorted);
    if (findings.length) throw new Error(findings.join(" "));
    return this.templates.saveFields(templateCode, version, sorted);
  }

  public validateFields(
    fields: readonly IFormFieldDefinition[],
  ): readonly string[] {
    return validateFieldDefinitions(sortFieldDefinitions(fields));
  }
}
