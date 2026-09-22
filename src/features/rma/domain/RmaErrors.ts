export const RMA_ERROR_CODES = [
  "RMA_PERMISSION_DENIED",
  "RMA_OUT_OF_SCOPE",
  "RMA_TICKET_TYPE_NOT_SUPPORTED",
  "RMA_TICKET_TERMINAL",
  "RMA_TICKET_NOT_IN_PROGRESS",
  "RMA_TICKET_SCOPE_INCOMPLETE",
  "RMA_DEVICE_PROJECT_MISMATCH",
  "RMA_ACTIVE_CASE_EXISTS",
  "RMA_INVALID_TRANSITION",
  "RMA_REQUIRED_FIELD_MISSING",
  "RMA_DUPLICATE_DEVICE_SELECTION",
  "RMA_BULK_LIMIT_EXCEEDED",
  "RMA_INVALID_DATE_ORDER",
  "RMA_FUTURE_DATE_NOT_ALLOWED",
  "RMA_REPAIR_NEW_SERIAL_NOT_ALLOWED",
  "RMA_REPLACEMENT_NEW_SERIAL_REQUIRED",
  "RMA_NEW_SERIAL_DUPLICATE",
  "RMA_CONCURRENT_UPDATE",
  "RMA_REOPEN_DEVICE_BUSY",
  "RMA_OPERATION_PENDING",
  "RMA_OPERATION_FAILED",
  "RMA_COMMUNICATION_UNAVAILABLE",
  "RMA_COMMUNICATION_PERMISSION_DENIED",
  "RMA_COMMUNICATION_REFERENCE_INVALID",
] as const;

export type RmaErrorCode = (typeof RMA_ERROR_CODES)[number];

export class RmaDomainError extends Error {
  public constructor(
    public readonly code: RmaErrorCode,
    message: string,
    public readonly context?: Readonly<Record<string, string | number>>,
  ) {
    super(message);
    this.name = "RmaDomainError";
    Object.setPrototypeOf(this, RmaDomainError.prototype);
  }
}
