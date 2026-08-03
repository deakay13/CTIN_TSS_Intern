import { REPORT_TYPES, type IReportSavedView, type ReportType } from "../domain/models/ReportSavedView";
import { REPORT_SAVED_VIEW_FIELDS } from "../config/reportSavedViewSharePointSchema";

export class ReportSavedViewMapper {
  public map(row: Record<string, unknown>): IReportSavedView {
    const owner = this.requiredRecord(row[REPORT_SAVED_VIEW_FIELDS.owner]);
    const metadata = this.isRecord(row.__metadata) ? row.__metadata : undefined;
    const etag = row["@odata.etag"] ?? metadata?.etag;

    return {
      id: this.positiveId(row[REPORT_SAVED_VIEW_FIELDS.id]),
      etag: this.requiredText(etag),
      viewName: this.requiredText(row[REPORT_SAVED_VIEW_FIELDS.viewName]),
      ownerEmail: this.requiredEmail(owner.EMail),
      reportType: this.reportType(row[REPORT_SAVED_VIEW_FIELDS.reportType]),
      filterJson: this.requiredText(row[REPORT_SAVED_VIEW_FIELDS.filterJson]),
      sharedScope: this.optionalText(row[REPORT_SAVED_VIEW_FIELDS.sharedScope]),
    };
  }

  private positiveId(value: unknown): number {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 1) this.fail();
    return value;
  }

  private requiredText(value: unknown): string {
    if (typeof value !== "string" || value.trim().length === 0) this.fail();
    return value;
  }

  private optionalText(value: unknown): string | undefined {
    return value === undefined || value === null ? undefined : this.requiredText(value);
  }

  private requiredEmail(value: unknown): string {
    const email = this.requiredText(value).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) this.fail();
    return email;
  }

  private reportType(value: unknown): ReportType {
    if (typeof value !== "string" || REPORT_TYPES.indexOf(value as ReportType) < 0) this.fail();
    return value as ReportType;
  }

  private requiredRecord(value: unknown): Record<string, unknown> {
    if (!this.isRecord(value)) this.fail();
    return value;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private fail(): never {
    throw new Error("SAVED_VIEW_SOURCE_INVALID");
  }
}

export default ReportSavedViewMapper;
