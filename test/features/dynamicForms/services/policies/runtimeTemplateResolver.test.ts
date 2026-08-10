import type { IFormTemplateVersion } from "@features/dynamicForms";
import {
  resolveRuntimeTemplate,
  TemplateResolutionError,
} from "@features/dynamicForms/services/policies/runtimeTemplateResolver";

const template = (
  overrides: Partial<IFormTemplateVersion>,
): IFormTemplateVersion => ({
  templateCode: "CLOSE-DEFAULT",
  name: "Default close",
  action: "Close",
  scope: { type: "Default" },
  priority: 100,
  version: 1,
  status: "Published",
  ...overrides,
});

describe("runtimeTemplateResolver", () => {
  it("prefers an exact SeverityCode scope over Default without using lookup id", () => {
    const result = resolveRuntimeTemplate([
      template({}),
      template({
        templateCode: "CLOSE-SEVERITY",
        scope: { type: "Severity", valueKey: "SEV-CRITICAL" },
        priority: 200,
      }),
    ], {
      action: "Close",
      severityCode: "SEV-CRITICAL",
    });

    expect(result.templateCode).toBe("CLOSE-SEVERITY");
  });

  it.each([
    ["Customer", "customerKey", "CUSTOMER-01"],
    ["Project", "projectKey", "PROJECT-01"],
    ["TicketType", "ticketTypeKey", "INCIDENT"],
    ["Severity", "severityCode", "SEV-HIGH"],
    ["Status", "statusKey", "IN-PROGRESS"],
  ] as const)(
    "matches the %s business key and otherwise retains the Default fallback",
    (scopeType, contextKey, valueKey) => {
      const scoped = template({
        templateCode: `CLOSE-${scopeType.toUpperCase()}`,
        scope: { type: scopeType, valueKey },
      });
      const matching = resolveRuntimeTemplate([
        template({}),
        scoped,
      ], {
        action: "Close",
        [contextKey]: valueKey,
      });
      const fallback = resolveRuntimeTemplate([
        template({}),
        scoped,
      ], {
        action: "Close",
        [contextKey]: "OTHER",
      });

      expect(matching.templateCode).toBe(scoped.templateCode);
      expect(fallback.templateCode).toBe("CLOSE-DEFAULT");
    },
  );

  it("uses the lower priority number among equally specific scopes", () => {
    const result = resolveRuntimeTemplate([
      template({ templateCode: "CLOSE-P20", priority: 20 }),
      template({ templateCode: "CLOSE-P10", priority: 10 }),
    ], { action: "Close" });

    expect(result.templateCode).toBe("CLOSE-P10");
  });

  it("excludes Draft, Archived, future, and expired versions", () => {
    const result = resolveRuntimeTemplate([
      template({ status: "Draft", priority: 1 }),
      template({ status: "Archived", priority: 2 }),
      template({ effectiveFrom: "2030-01-01T00:00:00.000Z", priority: 3 }),
      template({ effectiveTo: "2020-01-01T00:00:00.000Z", priority: 4 }),
      template({ templateCode: "CLOSE-ELIGIBLE", priority: 5 }),
    ], {
      action: "Close",
      at: new Date("2026-07-29T00:00:00.000Z"),
    });

    expect(result.templateCode).toBe("CLOSE-ELIGIBLE");
  });

  it("reports an ambiguous top-ranked result instead of choosing arbitrarily", () => {
    expect(() => resolveRuntimeTemplate([
      template({ templateCode: "CLOSE-A", priority: 10 }),
      template({ templateCode: "CLOSE-B", priority: 10 }),
    ], { action: "Close" })).toThrow(TemplateResolutionError);
  });

  it("reports no template when no Published fallback exists", () => {
    try {
      resolveRuntimeTemplate([], { action: "Resolve" });
      throw new Error("Expected resolver to fail.");
    } catch (error) {
      expect(error).toBeInstanceOf(TemplateResolutionError);
      expect((error as TemplateResolutionError).code).toBe("NO_TEMPLATE");
      expect((error as Error).message).toBe(
        "Không có biểu mẫu đã phát hành phù hợp với thao tác 'Resolve'. " +
        "Hãy phát hành ít nhất một biểu mẫu Action=Resolve, Scope=Default còn hiệu lực.",
      );
    }
  });
});
