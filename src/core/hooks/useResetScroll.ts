import * as React from "react";

/**
 * Tự động reset thanh cuộn dọc (scrollTop = 0) của một phần tử 
 * mỗi khi một giá trị phụ thuộc (dependency) thay đổi.
 */
export function useResetScroll(
  ref: React.RefObject<HTMLElement | null>,
  dependency: any
): void {
  React.useEffect(() => {
    if (ref.current) {
      ref.current.scrollTop = 0;
    }
  }, [dependency]);
}
