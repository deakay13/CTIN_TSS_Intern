import {
  REPORT_MAX_ELAPSED_MS,
  REPORT_MAX_RELATED_ROWS,
  REPORT_MAX_TICKETS,
} from "../../config/reportSharePointSchema";

/** Shared, infrastructure-neutral work budget for one report read use case. */
export class ReportWorkBudget {
  private readonly startedAt: number;
  private ticketCount = 0;
  private relatedCount = 0;

  public constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly signal?: AbortSignal,
  ) {
    this.startedAt = this.now();
  }

  public consumeTickets(rowCount: number): void {
    this.assertActive();
    this.assertRowCount(rowCount);
    this.ticketCount += rowCount;
    if (this.ticketCount > REPORT_MAX_TICKETS) throw new Error("REPORT_TICKET_BUDGET_EXCEEDED");
    this.assertActive();
  }

  public consumeRelated(rowCount: number): void {
    this.assertActive();
    this.assertRowCount(rowCount);
    this.relatedCount += rowCount;
    if (this.relatedCount > REPORT_MAX_RELATED_ROWS) throw new Error("REPORT_RELATED_BUDGET_EXCEEDED");
    this.assertActive();
  }

  public assertActive(): void {
    if (this.signal?.aborted) {
      const error = new Error("Aborted");
      error.name = "AbortError";
      throw error;
    }
    if (this.now() - this.startedAt > REPORT_MAX_ELAPSED_MS) throw new Error("REPORT_TIMEOUT");
  }

  private assertRowCount(rowCount: number): void {
    if (!Number.isInteger(rowCount) || rowCount < 0) throw new Error("REPORT_BUDGET_COUNT_INVALID");
  }
}

export default ReportWorkBudget;
