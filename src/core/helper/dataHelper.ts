/**
 * Loại bỏ dấu tiếng Việt và các ký tự đặc biệt từ chuỗi.
 *
 * Chức năng:
 * - Chuẩn hóa ký tự Unicode dạng NFD để tách dấu khỏi chữ.
 * - Xóa toàn bộ dấu thanh và dấu mũ (́ ̀ ̃ ̉ ̣ ...).
 * - Chuyển đổi các ký tự đặc biệt của tiếng Việt như "đ", "Đ" thành "d", "D".
 * - Loại bỏ tất cả ký tự không phải chữ cái Latin, số hoặc khoảng trắng.
 * - Kết quả trả về là chuỗi không dấu, phù hợp để sử dụng cho tìm kiếm (search) không phân biệt dấu.
 *
 * @param str Chuỗi đầu vào (có thể chứa tiếng Việt có dấu)
 * @returns Chuỗi đã được loại bỏ dấu và ký tự đặc biệt
 *
 * Ví dụ:
 * ```ts
 * removeVietnameseTones("Đơn xin nghỉ phép") // "Don xin nghi phep"
 * removeVietnameseTones("Nghỉ việc!!!")      // "Nghi viec"
 * removeVietnameseTones("phép năm 2024")     // "phep nam 2024"
 * ```
 */
export const removeVietnameseTones = (str: string) => {
  return str
    .normalize("NFD") // Tách ký tự và dấu thành 2 thành phần
    .replace(/[\u0300-\u036f]/g, "") // Xóa toàn bộ dấu
    .replace(/đ/g, "d") // Chuyển đ → d
    .replace(/Đ/g, "D") // Chuyển Đ → D
    .replace(/[^0-9a-zA-Z\s]/g, "") // Xóa ký tự đặc biệt (chỉ giữ chữ, số, khoảng trắng)
    .trim(); // Xóa khoảng trắng dư
};

/**
 * Format số và loại bỏ trailing zeros sau dấu thập phân.
 *
 * Chức năng:
 * - Chấp nhận số hoặc chuỗi số
 * - Loại bỏ các số 0 thừa sau dấu thập phân (ví dụ: "940.000000000000" → "940")
 * - Trả về "" nếu giá trị không hợp lệ
 *
 * @param value Số hoặc chuỗi số cần format
 * @returns Chuỗi số đã được format hoặc "" nếu không hợp lệ
 *
 * Ví dụ:
 * ```ts
 * formatNumber(940.000000000000) // "940"
 * formatNumber("123.450")        // "123.45"
 * formatNumber(null)             // ""
 * formatNumber("abc")            // ""
 * ```
 */
export const formatNumber = (value: number | string | null | undefined): string => {
  if (value === null || value === undefined || value === "") return "";
  const num = typeof value === "string" ? parseFloat(value) : value;
  if (isNaN(num)) return "";
  return num.toString().replace(/\.0+$/, "").replace(/(\.\\d*[1-9])0+$/, "$1");
};

/**
 * Chuyển đổi ngày từ format ISO (YYYY-MM-DD) sang format tiếng Việt (dd/MM/yyyy).
 *
 * @param isoDate Ngày dạng ISO (YYYY-MM-DD)
 * @returns Ngày dạng tiếng Việt (dd/MM/yyyy) hoặc "" nếu không hợp lệ
 *
 * Ví dụ:
 * ```ts
 * convertToVietnameseFormat("2026-01-02") // "02/01/2026"
 * convertToVietnameseFormat("")           // ""
 * ```
 */
export const convertToVietnameseFormat = (isoDate: string): string => {
  if (!isoDate) return "";
  // Split by "T" or " " to remove time part if present (e.g., "2026-01-14T17:00:00Z")
  const datePart = isoDate.split(/T|\s/)[0];
  const [year, month, day] = datePart.split("-");
  if (!year || !month || !day) return "";
  return `${day}/${month}/${year}`;
};

/**
 * Chuyển đổi ngày từ format tiếng Việt (dd/MM/yyyy) sang format ISO (YYYY-MM-DD).
 *
 * @param vnDate Ngày dạng tiếng Việt (dd/MM/yyyy)
 * @returns Ngày dạng ISO (YYYY-MM-DD) hoặc undefined nếu không hợp lệ
 *
 * Ví dụ:
 * ```ts
 * convertFromVietnameseFormat("02/01/2026") // "2026-01-02"
 * convertFromVietnameseFormat("")           // undefined
 * ```
 */
export const convertFromVietnameseFormat = (vnDate: string): string | undefined => {
  if (!vnDate) return undefined;
  const parts = vnDate.split("/");
  if (parts.length !== 3) return undefined;

  const [dayStr, monthStr, yearStr] = parts;
  const day = parseInt(dayStr, 10);
  const month = parseInt(monthStr, 10);
  const year = parseInt(yearStr, 10);

  if (isNaN(day) || isNaN(month) || isNaN(year)) return undefined;
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

/**
 * Lấy ngày hôm nay dạng ISO (YYYY-MM-DD).
 *
 * @returns Ngày hôm nay dạng YYYY-MM-DD
 *
 * Ví dụ:
 * ```ts
 * getTodayString() // "2026-01-02"
 * ```
 */
export const getTodayString = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

/**
 * Lấy chữ cái đầu từ tên (tối đa 2 ký tự) để hiển thị trong avatar fallback.
 *
 * @param name Tên đầy đủ (ví dụ: "Nguyễn Văn An")
 * @returns Chữ cái đầu viết hoa (ví dụ: "NA")
 *
 * Ví dụ:
 * ```ts
 * getInitials("Nguyễn Văn An")  // "NA"
 * getInitials("An")             // "A"
 * getInitials("")               // ""
 * ```
 */
export const getInitials = (name: string | null | undefined): string => {
  if (!name || !name.trim()) return "";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (
    parts[0].charAt(0).toUpperCase() +
    parts[parts.length - 1].charAt(0).toUpperCase()
  );
};

/**
 * Format số thành chuỗi tiền tệ VND (có dấu chấm phân cách hàng nghìn).
 *
 * @param value Số hoặc chuỗi số cần format
 * @returns Chuỗi đã format (ví dụ: "1.500.000.000") hoặc "—" nếu không hợp lệ
 *
 * Ví dụ:
 * ```ts
 * formatCurrency(1500000000)   // "1.500.000.000"
 * formatCurrency("2000000")    // "2.000.000"
 * formatCurrency(null)         // "—"
 * ```
 */
export const formatCurrency = (
  value: number | string | null | undefined,
): string => {
  if (value === null || value === undefined || value === "") return "—";
  const num =
    typeof value === "string"
      ? parseInt(value.replace(/\D/g, ""), 10)
      : value;
  if (isNaN(num)) return "—";
  return num.toLocaleString("vi-VN");
};
