import {
  EmailTemplateResolutionError,
  FrmTicketEmailTemplateRenderer,
  RuntimeEmailTemplateService,
  type IEmailTemplate,
} from "@features/dynamicForms";
import InMemoryEmailTemplateRepository from "../fakes/InMemoryEmailTemplateRepository";

const published = (
  changes: Partial<IEmailTemplate> = {},
): IEmailTemplate => ({
  name: "Cập nhật tiến độ",
  templateType: "Progress",
  status: "Published",
  scope: { type: "Default" },
  priority: 100,
  subject: "{{TicketNumber}} - {{Status}}",
  body: "{{Summary}}",
  ...changes,
});

const context = {
  templateType: "Progress" as const,
  customerKey: "CUS-01",
  projectKey: "PROJECT-01",
  ticketTypeKey: "INCIDENT",
  severityCode: "CRITICAL",
  statusKey: "IN_PROGRESS",
  variables: {
    TicketNumber: "TKT-0001",
    Status: "In progress",
    Summary: "Network outage",
  },
};

describe("RuntimeEmailTemplateService", () => {
  it("prepares every eligible Published choice and recommends the highest-ranked template", async () => {
    const service = new RuntimeEmailTemplateService(
      new InMemoryEmailTemplateRepository([
        published({
          id: 1,
          name: "Mẫu mặc định",
          subject: "Default {{TicketNumber}}",
        }),
        published({
          id: 2,
          name: "Mẫu dự án",
          scope: { type: "Project", valueKey: "PROJECT-01" },
          subject: "Project {{TicketNumber}}",
        }),
        published({
          id: 3,
          name: "Mẫu khách hàng",
          scope: { type: "Customer", valueKey: "CUS-01" },
          subject: "Customer {{TicketNumber}}",
        }),
        published({
          id: 4,
          name: "Mẫu nháp",
          status: "Draft",
        }),
        published({
          id: 5,
          name: "Mẫu dự án khác",
          scope: { type: "Project", valueKey: "PROJECT-02" },
        }),
      ]),
    );

    const result = await service.prepareChoices(context);

    expect(result.recommendedKey).toBe(result.choices[0].key);
    expect(result.isAmbiguous).toBe(false);
    expect(result.choices.map((choice) => choice.scope.type)).toEqual([
      "Customer",
      "Project",
      "Default",
    ]);
    expect(result.choices[0]).toEqual(expect.objectContaining({
      key: "EMAIL_TEMPLATE_ID::3",
      name: "Mẫu khách hàng",
      subject: "Customer TKT-0001",
    }));
  });

  it("returns manual choices without a recommendation when top templates are ambiguous", async () => {
    const service = new RuntimeEmailTemplateService(
      new InMemoryEmailTemplateRepository([
        published({ id: 10, name: "Mẫu A" }),
        published({ id: 11, name: "Mẫu B", subject: "B {{TicketNumber}}" }),
      ]),
    );

    const result = await service.prepareChoices(context);

    expect(result.recommendedKey).toBeUndefined();
    expect(result.isAmbiguous).toBe(true);
    expect(result.choices.map((choice) => choice.name)).toEqual(["Mẫu A", "Mẫu B"]);
  });

  it("uses the most specific Published scope and renders whitelisted variables", async () => {
    const service = new RuntimeEmailTemplateService(
      new InMemoryEmailTemplateRepository([
        published(),
        published({
          scope: { type: "Project", valueKey: "project-01" },
          priority: 200,
          subject: "Project {{TicketNumber}}",
        }),
      ]),
    );

    await expect(service.resolveAndRender(context)).resolves.toMatchObject({
      scope: { type: "Project", valueKey: "project-01" },
      subject: "Project TKT-0001",
      body: "Network outage",
    });
  });

  it("uses the lower priority within the same scope", async () => {
    const service = new RuntimeEmailTemplateService(
      new InMemoryEmailTemplateRepository([
        published({ priority: 20, subject: "First {{TicketNumber}}" }),
        published({ priority: 30, subject: "Second {{TicketNumber}}" }),
      ]),
    );

    await expect(service.resolveAndRender(context)).resolves.toMatchObject({
      priority: 20,
      subject: "First TKT-0001",
    });
  });

  it("ignores the same scope type with a different value and falls back to Default", async () => {
    const service = new RuntimeEmailTemplateService(
      new InMemoryEmailTemplateRepository([
        published({ subject: "Default {{TicketNumber}}" }),
        published({
          scope: { type: "TicketType", valueKey: "REQUEST" },
          priority: 1,
          subject: "Request {{TicketNumber}}",
        }),
      ]),
    );

    await expect(service.resolveAndRender(context)).resolves.toMatchObject({
      scope: { type: "Default" },
      subject: "Default TKT-0001",
    });
  });

  it("reports NO_TEMPLATE when a scoped value differs and no Default exists", async () => {
    const service = new RuntimeEmailTemplateService(
      new InMemoryEmailTemplateRepository([
        published({ scope: { type: "TicketType", valueKey: "REQUEST" } }),
      ]),
    );

    await expect(service.resolveAndRender(context)).rejects.toMatchObject({
      code: "NO_TEMPLATE",
    } as Partial<EmailTemplateResolutionError>);
  });

  it("ignores Draft templates and reports no Published match", async () => {
    const service = new RuntimeEmailTemplateService(
      new InMemoryEmailTemplateRepository([
        published({ status: "Draft" }),
      ]),
    );

    await expect(service.resolveAndRender(context)).rejects.toMatchObject({
      name: "EmailTemplateResolutionError",
      code: "NO_TEMPLATE",
    } as Partial<EmailTemplateResolutionError>);
  });

  it("rejects ambiguous templates at the same scope and priority", async () => {
    const service = new RuntimeEmailTemplateService(
      new InMemoryEmailTemplateRepository([
        published(),
        published({ subject: "Duplicate {{TicketNumber}}" }),
      ]),
    );

    await expect(service.resolveAndRender(context)).rejects.toMatchObject({
      name: "EmailTemplateResolutionError",
      code: "AMBIGUOUS_TEMPLATE",
    } as Partial<EmailTemplateResolutionError>);
  });

  it("blocks unknown variables and unsafe rendered content", async () => {
    const unknownVariableService = new RuntimeEmailTemplateService(
      new InMemoryEmailTemplateRepository([
        published({ subject: "{{UnknownVariable}}" }),
      ]),
    );
    await expect(unknownVariableService.resolveAndRender(context))
      .rejects.toThrow();

    const unsafeContentService = new RuntimeEmailTemplateService(
      new InMemoryEmailTemplateRepository([published()]),
    );
    await expect(unsafeContentService.resolveAndRender({
      ...context,
      variables: { ...context.variables, Summary: "<script>alert(1)</script>" },
    })).rejects.toThrow();
  });

  it("renders a missing optional value as empty and returns its warning", async () => {
    const service = new RuntimeEmailTemplateService(
      new InMemoryEmailTemplateRepository([
        published({ body: "Assignee: {{AssigneeEmail}}" }),
      ]),
    );
    const result = await service.resolveAndRender(context);

    expect(result.body).toBe("Assignee: ");
    expect(result.findings.some((finding) =>
      finding.code === "EMAIL_SAMPLE_VALUE_MISSING")).toBe(true);
  });

  it("implements the TKT-owned renderer port without exposing FRM services", async () => {
    const renderer = new FrmTicketEmailTemplateRenderer(
      new RuntimeEmailTemplateService(
        new InMemoryEmailTemplateRepository([published()]),
      ),
    );

    await expect(renderer.render({
      templateType: "Progress",
      projectKey: "PROJECT-01",
      severityCode: "CRITICAL",
      statusKey: "IN_PROGRESS",
      variables: context.variables,
    })).resolves.toEqual(expect.objectContaining({
      templateType: "Progress",
      templateKey: "EMAIL::PROGRESS::DEFAULT::DEFAULT",
      subject: "TKT-0001 - In progress",
      body: "Network outage",
    }));
  });
});
