import { SYSTEM_START_YEAR } from "@core/config/AppConfig";

/**
 * Lấy tên ngày trong tuần theo tiếng Việt từ một đối tượng Date
 * @param date Đối tượng Date cần lấy ngày trong tuần
 * @returns Tên ngày trong tuần (Chủ Nhật, Thứ Hai, ..., Thứ Bảy)
 */
export const getDayOfWeek = (date: Date | null): string => {
  if (!date) return "";

  const days = [
    "Chủ Nhật",
    "Thứ Hai",
    "Thứ Ba",
    "Thứ Tư",
    "Thứ Năm",
    "Thứ Sáu",
    "Thứ Bảy",
  ];

  return days[date.getDay()];
};

/**
 * Format date thành chuỗi theo định dạng Việt Nam
 * @param date Đối tượng Date cần format
 * @returns Chuỗi ngày tháng theo định dạng dd/mm/yyyy
 */
export const formatDateToVietnamese = (date: Date | null): string => {
  if (!date) return "";

  return date.toLocaleDateString("vi-VN");
};

/**
 * Kiểm tra một ngày có phải là ngày trong tương lai không
 * @param date Đối tượng Date cần kiểm tra
 * @returns true nếu là ngày trong tương lai, false nếu không
 */
export const isFutureDate = (date: Date | null): boolean => {
  if (!date) return false;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const selectedDate = new Date(date);
  selectedDate.setHours(0, 0, 0, 0);

  return selectedDate > today;
};

/**
 * Chuyển đổi Date thành chuỗi ISO format (YYYY-MM-DD) mà không bị lệch múi giờ
 * @param date Đối tượng Date cần chuyển đổi
 * @returns Chuỗi ngày tháng theo định dạng YYYY-MM-DD (dựa trên local date)
 */
export const formatDateToISOString = (date: Date | null): string => {
  if (!date) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

/**
 * Chuyển đổi chuỗi ISO date thành chuỗi theo định dạng Việt Nam
 * @param isoDateString Chuỗi ngày tháng theo định dạng ISO (ví dụ: "2025-11-23T00:00:00Z")
 * @returns Chuỗi ngày tháng theo định dạng dd/mm/yyyy
 */
export const formatISODateToVietnamese = (
  isoDateString: string | null | undefined,
): string => {
  if (!isoDateString) return "";

  const datePart = isoDateString.split("T")[0];
  if (!datePart) return "";

  const [y, m, d] = datePart.split("-").map(Number);

  const dd = d < 10 ? "0" + d : String(d);
  const mm = m < 10 ? "0" + m : String(m);

  return `${dd}/${mm}/${y}`;
};

/**
 * Chuyển đổi Date thành chuỗi theo định dạng dd/mm/yyyy
 * @param date Đối tượng Date cần chuyển đổi
 * @returns Chuỗi ngày tháng theo định dạng dd/mm/yyyy
 */
export const formatDateToString = (date?: Date | null): string => {
  if (!date) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
};

/**
 * Chuyển đổi chuỗi dd/mm/yyyy thành Date
 * @param value Chuỗi ngày tháng theo định dạng dd/mm/yyyy
 * @returns Đối tượng Date hoặc null nếu không hợp lệ
 */
export const parseDateFromString = (value: string): Date | null => {
  if (!value) return null;
  const parts = value.split("/");
  if (parts.length !== 3) return null;
  const [dayStr, monthStr, yearStr] = parts;
  const day = Number(dayStr);
  const month = Number(monthStr);
  const year = Number(yearStr);
  if (!day || !month || !year) return null;
  const date = new Date(year, month - 1, day);
  if (isNaN(date.getTime())) return null;
  return date;
};

/**
 * Sắp xếp danh sách ngày làm việc theo thứ tự trong tuần (Thứ 2 → Chủ nhật)
 *
 * ✔ Hỗ trợ các định dạng: "Thứ 2", "Thứ 3", ..., "Thứ 7", "Chủ nhật", "CN"
 * ✔ Tự động loại bỏ khoảng trắng dư thừa
 * ✔ Nếu giá trị không nằm trong danh sách hợp lệ, sẽ được đẩy xuống cuối danh sách
 *
 * @param workingDays Mảng các chuỗi biểu thị ngày làm việc
 * @returns Chuỗi ngày đã được sắp xếp theo thứ tự trong tuần, cách nhau bằng dấu phẩy.
 *          Trả về chuỗi rỗng nếu mảng rỗng hoặc không hợp lệ.
 */
export const sortWorkingDays = (workingDays?: string[]) => {
  if (!workingDays || workingDays.length === 0) return "";

  const daysOrder: Record<string, number> = {
    "Thứ 2": 1,
    "Thứ 3": 2,
    "Thứ 4": 3,
    "Thứ 5": 4,
    "Thứ 6": 5,
    "Thứ 7": 6,
    "Chủ nhật": 7,
    CN: 7,
  };

  const days = workingDays.map((d) => d.trim());

  days.sort((a, b) => {
    const orderA = daysOrder[a] || 999;
    const orderB = daysOrder[b] || 999;
    return orderA - orderB;
  });

  return days.join(", ");
};

/**
 * Tạo danh sách year options để dùng cho select
 *
 * @param startYear Năm bắt đầu (mặc định 2022)
 * @param endYear   Năm kết thúc (mặc định là năm hiện tại)
 * @returns Mảng [{ value: "2025", label: "2025" }, ...]
 *          sắp xếp từ năm mới nhất → cũ hơn
 */
export const generateYearOptions = (
  startYear: number = 2022,
  endYear?: number,
) => {
  const currentYear = endYear ?? new Date().getFullYear();

  return Array.from({ length: currentYear - startYear + 1 }, (_, i) => {
    const y = currentYear - i;
    return { value: y.toString(), label: y.toString() };
  });
};

/**
 * Tạo danh sách year options từ SYSTEM_START_YEAR đến currentYear
 * Dùng chung cho các trang có bộ lọc theo năm (assignProjectCode, ...)
 *
 * @param currentYear Năm hiện tại
 * @returns Mảng [{ value: "2026", label: "Năm 2026" }, ...] sắp xếp tăng dần
 */
export const buildYearOptions = (currentYear: number) => {
  const min = Math.min(SYSTEM_START_YEAR, currentYear);
  const max = Math.max(SYSTEM_START_YEAR, currentYear);

  const years: number[] = [];
  for (let y = min; y <= max; y++) {
    years.push(y);
  }

  return years.map((year) => ({
    value: String(year),
    label: `Năm ${year}`,
  }));
};

/**
 * Chuyển đổi chuỗi ngày thành định dạng Việt Nam (dd/mm/yyyy)
 * @param dateString Chuỗi ngày cần format (bất kỳ format nào có thể parse bởi Date constructor)
 * @returns Chuỗi ngày theo định dạng dd/mm/yyyy hoặc "" nếu không hợp lệ
 */
export const formatVietnameseDate = (
  dateString: string | null | undefined,
): string => {
  if (!dateString) return "";
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return "";
  const day = date.getDate().toString().padStart(2, "0");
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
};

/**
 * Chuyển đổi chuỗi ngày thành định dạng Việt Nam kèm giờ phút (HH:mm dd/mm/yyyy)
 * @param dateString Chuỗi ngày cần format (bất kỳ format nào có thể parse bởi Date constructor)
 * @returns Chuỗi ngày giờ theo định dạng HH:mm dd/mm/yyyy hoặc "" nếu không hợp lệ
 */
export const formatDateTime = (
  dateString: string | null | undefined,
): string => {
  if (!dateString) return "";
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return "";
  const day = date.getDate().toString().padStart(2, "0");
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const year = date.getFullYear();
  const hours = date.getHours().toString().padStart(2, "0");
  const minutes = date.getMinutes().toString().padStart(2, "0");
  return `${hours}:${minutes} ${day}/${month}/${year}`;
};

/**
 * Lấy giờ và phút từ chuỗi ngày tháng
 * @param dateString Chuỗi ngày tháng (ví dụ: "2025-12-20T22:00:00Z")
 * @param isUTC Nếu true sẽ lấy theo giờ quốc tế, false lấy theo giờ địa phương (mặc định false)
 * @returns Chuỗi định dạng HH:mm hoặc "" nếu không hợp lệ
 */
export const getTimeFromDateString = (
  dateString: string | null | undefined,
  isUTC: boolean = false,
): string => {
  if (!dateString) return "";

  const date = new Date(dateString);

  // Kiểm tra tính hợp lệ của ngày
  if (isNaN(date.getTime())) return "";

  // Lấy giờ và phút tùy theo tham số isUTC
  const hours = isUTC ? date.getUTCHours() : date.getHours();
  const minutes = isUTC ? date.getUTCMinutes() : date.getMinutes();

  // Định dạng có thêm số 0 ở trước nếu cần (padStart)
  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");

  return `${hh}:${mm}`;
};

/**
 * Xử lý logic hiển thị giờ vào/ra khi chúng trùng nhau
 * - Nếu giờ vào và giờ ra giống nhau và < 12:00 (buổi sáng): chỉ có giờ vào, hiển thị "Không chấm ra"
 * - Nếu giờ vào và giờ ra giống nhau và >= 12:00 (buổi chiều): chỉ có giờ ra, hiển thị "Không chấm vào"
 * - Nếu không có giờ vào: hiển thị "Không chấm vào"
 * - Nếu không có giờ ra: hiển thị "Không chấm ra"
 * @param checkInTime Giờ vào (datetime string)
 * @param checkOutTime Giờ ra (datetime string)
 * @returns Object với displayCheckIn và displayCheckOut đã được xử lý
 */
export const formatCheckInOutTimes = (
  checkInTime: string | null | undefined,
  checkOutTime: string | null | undefined,
): { displayCheckIn: string; displayCheckOut: string } => {
  const checkIn = getTimeFromDateString(checkInTime);
  const checkOut = getTimeFromDateString(checkOutTime);

  // Nếu không có cả hai
  if (!checkIn && !checkOut) {
    return {
      displayCheckIn: "Không chấm vào",
      displayCheckOut: "Không chấm ra",
    };
  }

  // Nếu chỉ có giờ vào, không có giờ ra
  if (checkIn && !checkOut) {
    return {
      displayCheckIn: checkIn,
      displayCheckOut: "Không chấm ra",
    };
  }

  // Nếu chỉ có giờ ra, không có giờ vào
  if (!checkIn && checkOut) {
    return {
      displayCheckIn: "Không chấm vào",
      displayCheckOut: checkOut,
    };
  }

  // Nếu giờ vào và giờ ra khác nhau, trả về bình thường
  if (checkIn !== checkOut) {
    return {
      displayCheckIn: checkIn,
      displayCheckOut: checkOut,
    };
  }

  // Giờ vào và giờ ra trùng nhau - xác định buổi sáng hay chiều
  const date = new Date(checkInTime!);
  if (isNaN(date.getTime())) {
    return {
      displayCheckIn: checkIn,
      displayCheckOut: checkOut,
    };
  }

  const hours = date.getHours();

  if (hours < 12) {
    // Buổi sáng: chỉ có giờ vào, không có giờ ra
    return {
      displayCheckIn: checkIn,
      displayCheckOut: "Không chấm ra",
    };
  } else {
    // Buổi chiều: chỉ có giờ ra, không có giờ vào
    return {
      displayCheckIn: "Không chấm vào",
      displayCheckOut: checkOut,
    };
  }
};

/**
 * Format ngày để lưu vào SharePoint mà không bị lệch múi giờ.
 * Sử dụng 12:00:00 UTC để tránh ngày bị lệch ở bất kỳ múi giờ nào (UTC-12 đến UTC+14).
 * @param dateInput Chuỗi ngày (YYYY-MM-DD) hoặc đối tượng Date
 * @returns Chuỗi ISO format: YYYY-MM-DDT12:00:00Z
 */
export const toSharePointDateOnly = (
  dateInput: string | Date | null | undefined,
): string | null => {
  if (!dateInput) return null;
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;

  if (isNaN(date.getTime())) {
    console.error("[toSharePointDateOnly] Invalid date input:", dateInput);
    return null;
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}T12:00:00Z`;
};

/**
 * Format ngày giờ để lưu vào SharePoint, chuyển đổi local time sang UTC.
 * @param date Đối tượng Date cần format (local time)
 * @returns Chuỗi ISO format đã chuyển sang UTC: YYYY-MM-DDTHH:mm:ss.sssZ
 */
export const toSharePointDateTime = (date: Date): string => {
  return date.toISOString();
};

/**
 * Chuyển đổi một danh sách các ngày thành chuỗi thu gọn (ví dụ: "01/01/2024 - 05/01/2024" hoặc "01/01, 03/01")
 * @param dates Mảng các chuỗi ngày (YYYY-MM-DD hoặc ISO)
 * @returns Chuỗi đã được định dạng
 */
export const formatDateGroup = (dates: string[]): string => {
  if (!dates || dates.length === 0) return "";
  if (dates.length === 1) return formatVietnameseDate(dates[0]);

  const sortedDates = [...dates].sort(
    (a, b) => new Date(a).getTime() - new Date(b).getTime(),
  );

  // Kiểm tra xem các ngày có liên tiếp không
  let isConsecutive = true;
  for (let i = 0; i < sortedDates.length - 1; i++) {
    const current = new Date(sortedDates[i]);
    current.setHours(0, 0, 0, 0);
    const next = new Date(sortedDates[i + 1]);
    next.setHours(0, 0, 0, 0);

    const diffTime = Math.abs(next.getTime() - current.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays !== 1) {
      isConsecutive = false;
      break;
    }
  }

  if (isConsecutive) {
    return `${formatVietnameseDate(sortedDates[0])} - ${formatVietnameseDate(
      sortedDates[sortedDates.length - 1],
    )}`;
  } else {
    return sortedDates.map((d) => formatVietnameseDate(d)).join(", ");
  }
};

/**
 * Chuyển đổi giá trị ngày (Date object hoặc chuỗi thời gian từ SharePoint) thành chuỗi YYYY-MM-DD.
 * Sử dụng giờ hệ thống (Local Time) để giữ nguyên ngày khi chuyển đổi từ UTC của SharePoint về múi giờ VN (GMT+7).
 * Giải quyết vấn đề lệch ngày (bị lùi 1 ngày) khi dùng toISOString().
 *
 * @param value Giá trị ngày (Date | string | number | undefined | null)
 * @returns Chuỗi YYYY-MM-DD hoặc undefined nếu giá trị không hợp lệ
 */
export const formatSharePointDateToISO = (value: any): string | undefined => {
  if (!value) return undefined;
  const d = new Date(value);
  if (isNaN(d.getTime())) return undefined;

  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};
