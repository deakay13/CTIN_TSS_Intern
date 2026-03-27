// @ts-ignore
import vnNum2Words from "vn-num2words";

/**
 * Chuyển số tiền thành chuỗi chữ tiếng Việt (viết hoa chữ đầu, kèm "đồng").
 *
 * @param budget Số hoặc chuỗi số cần chuyển
 * @returns Chuỗi chữ (ví dụ: "Một tỷ năm trăm triệu đồng") hoặc `null` nếu invalid
 *
 * Ví dụ:
 * ```ts
 * budgetToWords(1500000000)   // "Một tỷ năm trăm triệu đồng"
 * budgetToWords("2000000")    // "Hai triệu đồng"
 * budgetToWords(0)            // null
 * budgetToWords(null)         // null
 * ```
 */
export const budgetToWords = (
  budget: number | string | null | undefined,
): string | null => {
  if (budget === null || budget === undefined) return null;

  const num =
    typeof budget === "string"
      ? parseInt(budget.replace(/\D/g, ""), 10)
      : budget;

  if (isNaN(num) || num === 0) return null;

  try {
    const str: string = vnNum2Words(num);
    return str.charAt(0).toUpperCase() + str.slice(1) + " đồng";
  } catch {
    return null;
  }
};
