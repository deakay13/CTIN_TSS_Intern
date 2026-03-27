/**
 * Format an ISO string to a reliable vi-VN localized date/time.
 */
export const formatFullDateTime = (iso: string): string => {
  try {
    return new Date(iso).toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
};
