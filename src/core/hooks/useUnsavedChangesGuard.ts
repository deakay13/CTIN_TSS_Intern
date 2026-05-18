import * as React from "react";

/**
 * Hook để cảnh báo khi người dùng cố rời trang trong khi có dữ liệu chưa lưu.
 * - Hiện browser confirmation dialog khi refresh/close tab
 * - Trả về `isDirty` state để component có thể sử dụng (ví dụ: confirm khi click "Huỷ")
 *
 * @param currentData - Dữ liệu hiện tại của form
 * @param originalData - Dữ liệu ban đầu (snapshot lúc load)
 * @param isActive - Chỉ tracking khi active (ví dụ: không tracking khi đang saving)
 */
export function useUnsavedChangesGuard<T>(
  currentData: T,
  originalData: T | null,
  isActive: boolean = true,
): boolean {
  const isDirty = React.useMemo(() => {
    if (!originalData || !isActive) return false;
    return JSON.stringify(currentData) !== JSON.stringify(originalData);
  }, [currentData, originalData, isActive]);

  React.useEffect(() => {
    if (!isDirty) return;

    const handler = (e: BeforeUnloadEvent): void => {
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  return isDirty;
}

export default useUnsavedChangesGuard;
