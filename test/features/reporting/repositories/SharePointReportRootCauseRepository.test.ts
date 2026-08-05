import type { IListQueryOptions } from "../../../../src/core/models/IListQuery";
import ReportWorkBudget from "../../../../src/features/reporting/domain/policies/ReportWorkBudget";
import SharePointReportRootCauseRepository from "../../../../src/features/reporting/repositories/SharePointReportRootCauseRepository";

jest.mock("@core/repositories/ListRepository", () => {
  const BaseListRepository = jest.requireActual(
    "../../../__mocks__/core/repositories/ListRepository",
  ).default;
  return { __esModule: true, default: BaseListRepository };
});

const formResponse = (id: number, ticketId: number, category = "Network") => ({
  Id: id,
  Created: `2026-07-${String(id).padStart(2, "0")}T00:00:00.000Z`,
  TicketId: { Id: ticketId },
  ResponseJson: JSON.stringify({ RootCauseCategory: category }),
});

describe("SharePointReportRootCauseRepository", () => {
  afterEach(() => jest.restoreAllMocks());

  it("reads only scoped Ticket lookup rows with the required projection and pagination", async () => {
    const repository = new SharePointReportRootCauseRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [formResponse(1, 3)],
      nextLink: "opaque-next",
    });
    const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl").mockResolvedValue({
      items: [formResponse(2, 7)],
    });
    const budget = new ReportWorkBudget();

    await expect(repository.loadByTicketIds([7, 3], budget)).resolves.toEqual([
      expect.objectContaining({ ticketId: 3, category: "Network" }),
      expect.objectContaining({ ticketId: 7, category: "Network" }),
    ]);

    const options = getItems.mock.calls[0][1] as IListQueryOptions;
    expect(getItems.mock.calls[0][0]).toBe("TSS_FormResponses");
    expect(options).toMatchObject({
      select: ["Id", "Created", "TicketId/Id", "ResponseJson"],
      expand: ["TicketId"],
      top: 200,
    });
    expect(options.filter).toContain("TicketId/Id eq 3");
    expect(options.filter).toContain("TicketId/Id eq 7");
    expect(options.filter).not.toContain(" ne ");
    expect(getItemsByUrl).toHaveBeenCalledWith("opaque-next", undefined);
  });

  it("rejects a repeated continuation and prevents a broad empty query", async () => {
    const repository = new SharePointReportRootCauseRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [],
      nextLink: "opaque-repeat",
    });
    jest.spyOn(repository, "getItemsByUrl").mockResolvedValue({
      items: [],
      nextLink: "opaque-repeat",
    });

    await expect(repository.loadByTicketIds([1], new ReportWorkBudget()))
      .rejects.toThrow("REPORT_ROOT_CAUSE_CONTINUATION_REPEATED");
    await expect(repository.loadByTicketIds([], new ReportWorkBudget())).resolves.toEqual([]);
    expect(getItems).toHaveBeenCalledTimes(1);
  });

  it("shares work budget and preserves AbortError while sanitizing source failures", async () => {
    const repository = new SharePointReportRootCauseRepository({} as never);
    const budget = new ReportWorkBudget();
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [formResponse(1, 1)] });
    const consumeRelated = jest.spyOn(budget, "consumeRelated");

    await repository.loadByTicketIds([1], budget);
    expect(consumeRelated).toHaveBeenCalledWith(1);

    const unavailable = new SharePointReportRootCauseRepository({} as never);
    jest.spyOn(unavailable, "getItems").mockRejectedValue(new Error("tenant details"));
    await expect(unavailable.loadByTicketIds([1], new ReportWorkBudget()))
      .rejects.toThrow("REPORT_ROOT_CAUSE_SOURCE_UNAVAILABLE");

    const aborted = new SharePointReportRootCauseRepository({} as never);
    const abortError = new Error("Aborted");
    abortError.name = "AbortError";
    jest.spyOn(aborted, "getItems").mockRejectedValue(abortError);
    await expect(aborted.loadByTicketIds([1], new ReportWorkBudget()))
      .rejects.toBe(abortError);
  });
});
