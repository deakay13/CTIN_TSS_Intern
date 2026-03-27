import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import styles from "./AccessDenied.module.scss";

export interface IAccessDeniedProps {
    resourceCode?: string;
    message?: string;
}

export const AccessDenied: React.FC<IAccessDeniedProps> = ({
    message = "Bạn không có quyền truy cập trang này. Vui lòng liên hệ quản trị viên để được cấp quyền.",
}) => {
    const navigate = useNavigate();

    return (
        <div className={styles.accessDeniedContainer}>
            <Icon iconName="Lock" className={styles.accessDeniedIcon} />
            <h2 className={styles.accessDeniedTitle}>Không có quyền truy cập</h2>
            <p className={styles.accessDeniedMessage}>{message}</p>
            <button
                type="button"
                className={styles.accessDeniedButton}
                onClick={() => navigate("/")}
            >
                <Icon iconName="Home" />
                Về trang chủ
            </button>
        </div>
    );
};
