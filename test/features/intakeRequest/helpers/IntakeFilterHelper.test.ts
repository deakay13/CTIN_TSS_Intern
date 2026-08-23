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
});
