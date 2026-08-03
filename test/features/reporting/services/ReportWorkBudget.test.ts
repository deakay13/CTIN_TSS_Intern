import { runInThisContext } from "vm";

import ReportWorkBudget from "../../../../src/features/reporting/domain/policies/ReportWorkBudget";

const NodeAbortController = runInThisContext(
  "AbortController",
) as typeof AbortController;

describe("ReportWorkBudget", () => {
  it("allows exactly 5,000 tickets and rejects the next ticket", () => {
    const budget = new ReportWorkBudget(() => 0);

    budget.consumeTickets(5000);

    expect(() => budget.consumeTickets(1))
      .toThrow("REPORT_TICKET_BUDGET_EXCEEDED");
  });

  it("allows exactly 25,000 related rows and rejects the next row", () => {
    const budget = new ReportWorkBudget(() => 0);

    budget.consumeRelated(25000);

    expect(() => budget.consumeRelated(1))
      .toThrow("REPORT_RELATED_BUDGET_EXCEEDED");
  });

  it("allows exactly 60,000 ms and rejects work after the timeout", () => {
    let currentTime = 1000;
    const budget = new ReportWorkBudget(() => currentTime);

    currentTime += 60000;
    expect(() => budget.assertActive()).not.toThrow();

    currentTime += 1;
    expect(() => budget.assertActive()).toThrow("REPORT_TIMEOUT");
  });

  it("throws AbortError when the signal is aborted", () => {
    const controller = new NodeAbortController();
    const budget = new ReportWorkBudget(() => 0, controller.signal);
    controller.abort();

    expect(() => budget.assertActive()).toThrow(
      expect.objectContaining({ name: "AbortError" }),
    );
  });

  it.each([-1, 1.5, Number.NaN])(
    "rejects an invalid row count %p without corrupting counters",
    (rowCount) => {
      const budget = new ReportWorkBudget(() => 0);

      expect(() => budget.consumeTickets(rowCount))
        .toThrow("REPORT_BUDGET_COUNT_INVALID");
      expect(() => budget.consumeTickets(5000)).not.toThrow();
    },
  );
});
