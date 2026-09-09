import { IntakeFilterHelper } from "../../../../src/features/intakeRequest/helpers/IntakeFilterHelper";
import {
  getIntakeStatusLabel,
  hasCreatedTicket,
  isActionableIntake,
} from "../../../../src/features/intakeRequest/helpers/intakeStatus";
import type { IIntakeRequest } from "../../../../src/features/intakeRequest/models/IIntakeRequest";

const intake = (
  id: number,
  status: IIntakeRequest["status"],
  extra: Partial<IIntakeRequest> = {},
): IIntakeRequest => ({
  id,
  intakeCode: `INT-${id}`,
  requestNumber: `INT-${id}`,
  sourceType: "Portal",
  source: "Portal",
  status,
  subject: `Yêu cầu ${id}`,
  senderName: "Nguyễn Văn A",
  senderEmail: "a@example.com",
  bodyOriginal: "Nội dung",
  content: "Nội dung",
  receivedAt: "2026-08-28T00:00:00.000Z",
  ...extra,
});

describe("intakeStatus", () => {
  it("treats a confirmed intake without a ticket as actionable", () => {
    const item = intake(1, "Confirmed");

    expect(isActionableIntake(item)).toBe(true);
    expect(hasCreatedTicket(item)).toBe(false);
    expect(getIntakeStatusLabel(item)).toBe("Đã xác nhận");
  });

  it("treats the linked ticket reference as the terminal handoff", () => {
    const item = intake(2, "Confirmed", { confirmedTicketId: 42 });

    expect(isActionableIntake(item)).toBe(false);
    expect(hasCreatedTicket(item)).toBe(true);
    expect(getIntakeStatusLabel(item)).toBe("Đã tạo Ticket");
  });

  it("groups legacy New/InReview rows into the confirmed workflow and separates created tickets", () => {
    const items = [
      intake(1, "Confirmed"),
      intake(2, "New"),
      intake(3, "InReview"),
      intake(4, "Confirmed", { confirmedTicketId: 44 }),
      intake(5, "Rejected"),
    ];

    expect(IntakeFilterHelper.filterList(items, { status: "ConfirmedPending" }).map((item) => item.id))
      .toEqual([1, 2, 3]);
    expect(IntakeFilterHelper.filterList(items, { status: "TicketCreated" }).map((item) => item.id))
      .toEqual([4]);
  });

  it("keeps NeedsReview outside the automatic conversion workflow", () => {
    const item = intake(6, "NeedsReview");

    expect(isActionableIntake(item)).toBe(false);
    expect(getIntakeStatusLabel(item)).toBe("Chờ xem xét");
    expect(IntakeFilterHelper.filterList([item], { status: "NeedsReview" })).toEqual([item]);
  });
});
