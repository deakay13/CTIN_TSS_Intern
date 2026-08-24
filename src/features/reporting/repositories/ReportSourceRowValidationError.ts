import type {
  IReportQuarantineViolation,
  IReportSourceValidationDiagnostic,
  ReportSourceValidationReason,
} from "../domain/models/ReportDataQuality";

export class ReportSourceRowValidationError extends Error {
  public readonly code = "REPORT_SOURCE_ROW_INVALID" as const;

  public constructor(
    public readonly listCode: string,
    public readonly fieldCode: string,
    public readonly reason: ReportSourceValidationReason,
    public readonly itemId?: number,
    public readonly ticketId?: number,
    public readonly diagnostic?: IReportSourceValidationDiagnostic,
  ) {
    super(`REPORT_SOURCE_ROW_INVALID:${listCode}.${fieldCode}`);
    this.name = "ReportSourceRowValidationError";
    Object.setPrototypeOf(this, ReportSourceRowValidationError.prototype);
  }

  public withIdentity(
    itemId: number | undefined,
    ticketId: number | undefined,
  ): ReportSourceRowValidationError {
    return new ReportSourceRowValidationError(
      this.listCode,
      this.fieldCode,
      this.reason,
      this.itemId ?? itemId,
      this.ticketId ?? ticketId,
      this.diagnostic,
    );
  }

  public withDiagnostic(
    diagnostic: IReportSourceValidationDiagnostic,
  ): ReportSourceRowValidationError {
    return new ReportSourceRowValidationError(
      this.listCode,
      this.fieldCode,
      this.reason,
      this.itemId,
      this.ticketId,
      diagnostic,
    );
  }

  public toQuarantineViolation(
    ticketId = this.ticketId,
  ): IReportQuarantineViolation | undefined {
    if (ticketId === undefined) return undefined;
    return {
      ticketId,
      listCode: this.listCode,
      itemId: this.itemId,
      fieldCode: this.fieldCode,
      reason: this.reason,
      diagnostic: this.diagnostic,
    };
  }
}

export const isReportSourceRowValidationError = (
  error: unknown,
): error is ReportSourceRowValidationError => error instanceof ReportSourceRowValidationError;

export default ReportSourceRowValidationError;
