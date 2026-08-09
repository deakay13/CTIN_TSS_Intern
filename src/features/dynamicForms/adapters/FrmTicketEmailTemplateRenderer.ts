import type {
  ITicketEmailTemplateRenderer,
  ITicketEmailTemplateRenderContext,
} from "@features/tickets/contracts/ITicketDependencyGateways";
import { getEmailTemplateKey } from "../models/emailTemplate";
import RuntimeEmailTemplateService from "../services/RuntimeEmailTemplateService";

/** FRM implementation of the TKT-owned email rendering port. */
export class FrmTicketEmailTemplateRenderer
implements ITicketEmailTemplateRenderer {
  public constructor(
    private readonly runtimeEmailTemplates: RuntimeEmailTemplateService,
  ) {}

  public async render(context: ITicketEmailTemplateRenderContext): Promise<{
    templateType: "Acknowledgement" | "Progress" | "Resolution" | "Closure" | "Escalation";
    subject: string;
    body: string;
    templateKey: string;
  }> {
    const rendered = await this.runtimeEmailTemplates.resolveAndRender({
      templateType: context.templateType,
      customerKey: context.customerKey,
      projectKey: context.projectKey,
      ticketTypeKey: context.ticketTypeKey,
      severityCode: context.severityCode,
      statusKey: context.statusKey,
      variables: context.variables,
    });
    return {
      templateType: rendered.templateType,
      subject: rendered.subject,
      body: rendered.body,
      templateKey: getEmailTemplateKey(rendered.templateIdentity),
    };
  }
}
