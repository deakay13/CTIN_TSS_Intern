import * as React from "react";
import { DefaultButton } from "@fluentui/react";
import { MOCK_USER_SESSION_KEY, MOCK_USER_URL_PARAM } from "../constants";
import styles from "./MockUserBar.module.scss";

export const MockForbiddenBanner: React.FC = () => {
  const handleDismiss = (): void => {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem(MOCK_USER_SESSION_KEY);
    }
    const url = new URL(window.location.href);
    url.searchParams.delete(MOCK_USER_URL_PARAM);

    if (window.location.hash.indexOf("?") > -1) {
      const hashPart = window.location.hash.substring(0, window.location.hash.indexOf("?"));
      const searchPart = window.location.hash.substring(window.location.hash.indexOf("?"));
      const hashParams = new URLSearchParams(searchPart);
      hashParams.delete(MOCK_USER_URL_PARAM);
      const newSearch = hashParams.toString();
      window.location.hash = newSearch ? `${hashPart}?${newSearch}` : hashPart;
    }

    window.location.href = url.toString();
  };

  return (
    <div className={styles.mockForbiddenBanner}>
      <span className={styles.text}>
        <span className={styles.warningIcon}>{String.fromCodePoint(0x26d4)}</span>
        Bạn không có quyền sử dụng chế độ giả lập. Chỉ quản trị viên TSS mới được sử dụng tính năng này.
      </span>
      <div className={styles.actions}>
        <DefaultButton
          text="Xóa tham số"
          onClick={handleDismiss}
          styles={{
            root: {
              height: 28,
              padding: "0 12px",
              minWidth: "auto",
              fontSize: 12,
              borderRadius: 4,
              backgroundColor: "#ffffff",
              border: "1px solid #d1d5db",
              color: "#374151",
            },
            rootHovered: {
              backgroundColor: "#f3f4f6",
            },
          }}
        />
      </div>
    </div>
  );
};
