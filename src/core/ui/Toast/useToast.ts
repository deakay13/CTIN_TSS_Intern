import * as React from "react";
import { ToastContext, IToastContext } from "./ToastContext";

/**
 * Custom hook to access toast functionality
 * 
 * @example
 * ```tsx
 * const { success, error, warning, info } = useToast();
 * 
 * // Show a success toast
 * success("Lưu thành công!");
 * 
 * // Show an error toast with title
 * error("Có lỗi xảy ra khi lưu dữ liệu", { 
 *   title: "Lỗi",
 *   duration: 8000 
 * });
 * 
 * // Show an info toast
 * info("Bạn có 3 thông báo mới");
 * ```
 */
export const useToast = (): IToastContext => {
    const context = React.useContext(ToastContext);

    if (!context) {
        throw new Error(
            "useToast phải được sử dụng bên trong ToastProvider. " +
            "Hãy đảm bảo rằng component của bạn được bao bọc bởi ToastProvider."
        );
    }

    return context;
};

export default useToast;
