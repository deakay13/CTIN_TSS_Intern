import { useState, useEffect } from "react";

/**
 * Hook debounce giá trị — trả về giá trị sau khi ngừng thay đổi một khoảng thời gian.
 *
 * Dùng cho tìm kiếm client-side để tránh filter lại mỗi keystroke.
 *
 * @param value Giá trị cần debounce
 * @param delay Thời gian chờ (ms), mặc định 300ms
 * @returns Giá trị đã debounce
 *
 * @example
 * ```tsx
 * const [searchTerm, setSearchTerm] = useState("");
 * const debouncedSearch = useDebounce(searchTerm, 300);
 *
 * // debouncedSearch chỉ cập nhật sau 300ms ngừng gõ
 * const filtered = useMemo(() => {
 *   return items.filter(item => item.name.includes(debouncedSearch));
 * }, [items, debouncedSearch]);
 * ```
 */
export function useDebounce<T>(value: T, delay = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(timer);
    };
  }, [value, delay]);

  return debouncedValue;
}
