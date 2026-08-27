import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { DefaultButton } from "@fluentui/react";
import { MockUserSwitcher } from "./MockUserSwitcher";
import { MOCK_USER_SESSION_KEY, MOCK_USER_URL_PARAM } from "../constants";
import styles from "./MockUserBar.module.scss";

export interface IMockUserBarProps {
  context: WebPartContext;
  isSharePointLive: boolean;
  mockUserEmail: string;
  mockUserDisplayName: string;
}

const buttonStyles = {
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
};

export const MockUserBar: React.FC<IMockUserBarProps> = ({
  context,
  isSharePointLive,
  mockUserEmail,
  mockUserDisplayName,
}) => {
  const [isSwitcherOpen, setIsSwitcherOpen] = React.useState(false);

  const handleExitMockMode = (): void => {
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
    <>
      <div className={styles.mockUserBar}>
        <span className={styles.warningIcon}>{String.fromCodePoint(0x26a0)}</span>
        <span className={styles.text}>
          CHẾ ĐỘ GIẢ LẬP — Bạn đang thao tác với tư cách <strong>{mockUserDisplayName}</strong> ({mockUserEmail})
        </span>
        <div className={styles.actions}>
          <DefaultButton text="Đổi user" onClick={() => setIsSwitcherOpen(true)} styles={buttonStyles} />
          <DefaultButton text="Thoát chế độ giả lập" onClick={handleExitMockMode} styles={buttonStyles} />
        </div>
      </div>
      {isSwitcherOpen && (
        <MockUserSwitcher
          context={context}
          isSharePointLive={isSharePointLive}
          currentMockEmail={mockUserEmail}
          onDismiss={() => setIsSwitcherOpen(false)}
        />
      )}
    </>
  );
};
