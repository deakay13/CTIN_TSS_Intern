import * as React from "react";
import { AccessDenied } from "../AccessDenied";
import styles from "./DataLoader.module.scss";

export interface IDataLoaderProps {
    loading: boolean;
    hasAccess?: boolean;
    loadingMessage?: string;
    accessDeniedMessage?: string;
    showBackButton?: boolean;
    fullScreen?: boolean;
    children: React.ReactNode;
}

export const DataLoader: React.FC<IDataLoaderProps> = ({
    loading,
    hasAccess = true,
    loadingMessage = "Đang tải dữ liệu...",
    accessDeniedMessage,
    showBackButton = true,
    fullScreen = false,
    children,
}) => {
    if (loading) {
        const containerClass = fullScreen
            ? `${styles.loadingContainer} ${styles.fullScreen}`
            : styles.loadingContainer;
        return (
            <div className={containerClass}>
                <div className={styles.spinner} />
                {loadingMessage && (
                    <span className={styles.spinnerLabel}>{loadingMessage}</span>
                )}
            </div>
        );
    }

    if (!hasAccess) {
        return <AccessDenied message={accessDeniedMessage} />;
    }

    return <>{children}</>;
};
