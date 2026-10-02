import {
  REPORT_ROOT_CAUSE_CATEGORY_FIELD_CODE,
  REPORT_ROOT_CAUSE_FIELDS,
} from "../config/reportRootCauseSharePointSchema";
import type { IReportRootCauseResponse } from "../domain/models/ReportRootCause";
import { unwrapSharePointRichText } from "../../dynamicForms/repositories/mappers/sharePointRichText";

const REPORT_ROOT_CAUSE_ANSWER_FIELD_CODE = "RootCause";

export class ReportRootCauseSharePointMapper {
  public map(row: Record<string, unknown>): IReportRootCauseResponse | undefined {
    const answers = this.answers(row[REPORT_ROOT_CAUSE_FIELDS.responseJson]);
    const category = answers[REPORT_ROOT_CAUSE_CATEGORY_FIELD_CODE] ??
      answers[REPORT_ROOT_CAUSE_ANSWER_FIELD_CODE];
    if (category === undefined || category === null) {
      return undefined;
    }
    if (typeof category !== "string") {
      this.fail();
    }
    const normalizedCategory = category.trim();
    if (!normalizedCategory) {
      return undefined;
    }
    return {
      responseId: this.positiveId(row[REPORT_ROOT_CAUSE_FIELDS.id]),
      ticketId: this.positiveId(this.record(row[REPORT_ROOT_CAUSE_FIELDS.ticket]).Id),
      submittedAt: this.instant(row[REPORT_ROOT_CAUSE_FIELDS.created]),
      category: normalizedCategory,
    };
  }

  private answers(value: unknown): Record<string, unknown> {
    if (typeof value !== "string" || !value.trim()) {
      this.fail();
    }
    try {
      const parsed = this.record(JSON.parse(unwrapSharePointRichText(value)));
      if (Object.prototype.hasOwnProperty.call(parsed, "answers")) {
        return this.record(parsed.answers);
      }
      return {
        [REPORT_ROOT_CAUSE_CATEGORY_FIELD_CODE]: parsed[REPORT_ROOT_CAUSE_CATEGORY_FIELD_CODE],
      };
    } catch {
      return this.fail();
    }
  }

  private positiveId(value: unknown): number {
    if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
      this.fail();
    }
    return value;
  }

  private instant(value: unknown): string {
    if (typeof value !== "string" || !Number.isFinite(Date.parse(value)) || new Date(Date.parse(value)).toISOString() !== value) {
      this.fail();
    }
    return value;
  }

  private record(value: unknown): Record<string, unknown> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      this.fail();
    }
    return value as Record<string, unknown>;
  }

  private fail(): never {
    throw new Error("REPORT_ROOT_CAUSE_SOURCE_INVALID");
  }
}

export default ReportRootCauseSharePointMapper;
