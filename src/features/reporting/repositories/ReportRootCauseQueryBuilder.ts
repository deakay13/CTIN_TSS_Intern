import { REPORT_ROOT_CAUSE_FIELDS } from "../config/reportRootCauseSharePointSchema";

export class ReportRootCauseQueryBuilder {
  public ticketIds(ids: readonly number[]): string {
    const normalized = Array.from(new Set(ids));
    normalized.forEach((id) => {
      if (!Number.isInteger(id) || id <= 0) {
        throw new Error("REPORT_ROOT_CAUSE_SOURCE_INVALID");
      }
    });
    normalized.sort((left, right) => left - right);
    if (normalized.length === 0) {
      throw new Error("REPORT_ROOT_CAUSE_SOURCE_INVALID");
    }
    const clauses = normalized.map((id) => `${REPORT_ROOT_CAUSE_FIELDS.ticket}/Id eq ${id}`);
    return clauses.length === 1 ? clauses[0] : `(${clauses.join(" or ")})`;
  }
}

export default ReportRootCauseQueryBuilder;
