import {
  initializeTicketDynamicFormAnswers,
  supplementalFormFields,
  syncTicketResolutionAnswers,
  validateTicketResolutionFields,
} from "@features/tickets/components/TicketActionPanel/ticketResolutionFormSync";
import type { ITicketDynamicFormField } from "@features/tickets/contracts/ITicketDependencyGateways";

describe("ticketResolutionFormSync", () => {
  it("keeps existing answers, applies defaults, and omits fields without values", () => {
    const fields: ITicketDynamicFormField[] = [
      { fieldCode: "Existing", label: "Existing", type: "SingleLine", required: false, defaultValue: "default" },
      { fieldCode: "Defaulted", label: "Defaulted", type: "YesNo", required: false, defaultValue: false },
      { fieldCode: "Unanswered", label: "Unanswered", type: "MultipleLines", required: false },
    ];

    expect(initializeTicketDynamicFormAnswers(fields, { Existing: "current" })).toEqual({
      Existing: "current",
      Defaulted: false,
    });
  });

  const fields: readonly ITicketDynamicFormField[] = [
    { fieldCode: "RootCause", label: "Nguyên nhân", type: "MultipleLines", required: true },
    { fieldCode: "Workaround", label: "Tạm thời", type: "MultipleLines", required: true },
    { fieldCode: "Resolution", label: "Cuối cùng", type: "MultipleLines", required: true },
    { fieldCode: "CustomerConfirmed", label: "Xác nhận", type: "YesNo", required: false },
  ];

  it("hides reserved fields from the dynamic area and stores them in the pinned response", () => {
    expect(supplementalFormFields(fields).map((field) => field.fieldCode)).toEqual(["CustomerConfirmed"]);
    expect(syncTicketResolutionAnswers(fields, { CustomerConfirmed: true }, {
      rootCause: "Cause",
      workaround: "Temporary",
      resolution: "Permanent",
    })).toEqual({
      CustomerConfirmed: true,
      RootCause: "Cause",
      Workaround: "Temporary",
      Resolution: "Permanent",
    });
  });

  it("allows templates without reserved fields", () => {
    const supplemental = fields.slice(3);
    expect(validateTicketResolutionFields(supplemental)).toBeUndefined();
    expect(syncTicketResolutionAnswers(supplemental, { CustomerConfirmed: false }, { resolution: "Fixed" }))
      .toEqual({ CustomerConfirmed: false });
  });

  it("rejects a reserved field configured with a non-MultipleLines type", () => {
    expect(validateTicketResolutionFields([
      { fieldCode: "Resolution", label: "Cuối cùng", type: "SingleLine", required: true },
    ])).toContain("MultipleLines");
  });
});
