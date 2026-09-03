export type TicketProjectServiceWindowState = "Active" | "NotStarted" | "Expired" | "Invalid";

const toDateOnly = (value: unknown): string | undefined => {
  const raw = value instanceof Date
    ? (Number.isNaN(value.getTime()) ? undefined : value.toISOString().slice(0, 10))
    : typeof value === "number"
      ? (Number.isNaN(new Date(value).getTime()) ? undefined : new Date(value).toISOString().slice(0, 10))
      : typeof value === "string"
        ? value.trim().slice(0, 10)
        : undefined;
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const parsed = new Date(`${raw}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw
    ? undefined
    : raw;
};

/** SharePoint stores the Project service boundary as DateTime, but TKT applies it as an inclusive DateOnly window. */
export const getTicketProjectServiceWindowState = (
  serviceStartDate: unknown,
  serviceEndDate: unknown,
  asOf: Date | number = new Date(),
): TicketProjectServiceWindowState => {
  const start = toDateOnly(serviceStartDate);
  const end = toDateOnly(serviceEndDate);
  const today = toDateOnly(asOf);
  if (!start || !end || !today || start > end) return "Invalid";
  if (today < start) return "NotStarted";
  if (today > end) return "Expired";
  return "Active";
};

export const isTicketProjectServiceActive = (
  serviceStartDate: unknown,
  serviceEndDate: unknown,
  asOf: Date | number = new Date(),
): boolean => getTicketProjectServiceWindowState(serviceStartDate, serviceEndDate, asOf) === "Active";
