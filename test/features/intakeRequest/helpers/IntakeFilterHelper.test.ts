import { IntakeFilterHelper } from "../../../../src/features/intakeRequest/helpers/IntakeFilterHelper";
import type { IIntakeRequest } from "../../../../src/features/intakeRequest/models/IIntakeRequest";

const intakeAt = (receivedAt: string): IIntakeRequest => ({
  id: 1,
  intakeCode: "INT-2026-1",
  requestNumber: "INT-2026-1",
  sourceType: "Portal",
  source: "Portal",
  status: "New",
  subject: "Yêu cầu hỗ trợ",
  senderName: "Nguyễn Văn Minh",
  senderEmail: "minhnv@ctin.vn",
  bodyOriginal: "Nội dung yêu cầu",
  content: "Nội dung yêu cầu",
  receivedAt,
});

describe("IntakeFilterHelper", () => {
  it("shows only actionable requests with a dynamic exclusion match", () => {
    const baseRequest = intakeAt("2026-01-07T12:00:00.000Z");
    const matching = {
      ...baseRequest,
      id: 10,
      emailExclusionMatch: { intakeId: 10, ruleId: 2, matchType: "Domain" as const, value: "example.com", label: "Khớp tên miền: example.com" },
    };
    const terminal = { ...matching, id: 11, status: "Rejected" as const };
    const noMatch = { ...baseRequest, id: 12 };
    expect(IntakeFilterHelper.filterList([matching, terminal, noMatch], { status: "ExcludedSender" }))
      .toEqual([matching]);
  });
  it("includes requests received on the selected end date", () => {
    const selectedDate = new Date(2026, 0, 7);
    const receivedAt = new Date(2026, 0, 7, 23, 30).toISOString();
    const result = IntakeFilterHelper.filterList(
      [intakeAt(receivedAt)],
      { toDate: selectedDate.toISOString() },
    );

    expect(result).toHaveLength(1);
  });

  it("excludes requests received after the selected end date", () => {
    const selectedDate = new Date(2026, 0, 7);
    const receivedAt = new Date(2026, 0, 8).toISOString();
    const result = IntakeFilterHelper.filterList(
      [intakeAt(receivedAt)],
      { toDate: selectedDate.toISOString() },
    );

    expect(result).toHaveLength(0);
  });

  it("shows only items awaiting employee review in the NeedsReview filter", () => {
    const result = IntakeFilterHelper.filterList([
      { ...intakeAt("2026-01-07T12:00:00.000Z"), id: 1, status: "NeedsReview" },
      { ...intakeAt("2026-01-07T12:00:00.000Z"), id: 2, status: "Confirmed" },
    ], { status: "NeedsReview" });

    expect(result.map((item) => item.id)).toEqual([1]);
  });

  it("shows only ticket requests without an email reply in the Unreplied filter", () => {
    const result = IntakeFilterHelper.filterList([
      { ...intakeAt("2026-01-07T12:00:00.000Z"), id: 1, confirmedTicketId: 101 },
      { ...intakeAt("2026-01-07T12:00:00.000Z"), id: 2, confirmedTicketId: 102, isReplied: true },
      { ...intakeAt("2026-01-07T12:00:00.000Z"), id: 3, isReplied: false },
    ], { status: "Unreplied" });

    expect(result.map((item) => item.id)).toEqual([1]);
  });
});
