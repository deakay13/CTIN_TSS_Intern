export type CustomerServiceWarning =
  | "SERVICE NOT PURCHASED"
  | "EXPIRED"
  | "WARNING"
  | "ACTIVE";

const WARNING_THRESHOLD_DAYS = 45;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export class CustomerServiceWarningPolicy {
  public static calculate(
    endDate?: Date,
    now: Date = new Date(),
  ): CustomerServiceWarning {
    if (!endDate || Number.isNaN(endDate.getTime())) {
      return "SERVICE NOT PURCHASED";
    }

    const today = this.getTodayStart(now);
    const serviceEndDate = this.getTodayStart(endDate);
    const remainingDays = Math.round(
      (serviceEndDate.getTime() - today.getTime()) / MILLISECONDS_PER_DAY,
    );

    if (remainingDays <= 0) return "EXPIRED";
    if (remainingDays <= WARNING_THRESHOLD_DAYS) return "WARNING";
    return "ACTIVE";
  }

  public static getTodayStart(now: Date = new Date()): Date {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  public static getTodayEnd(now: Date = new Date()): Date {
    const today = this.getTodayStart(now);
    today.setHours(23, 59, 59, 999);
    return today;
  }
}
