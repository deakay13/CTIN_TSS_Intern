import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { TextField, PrimaryButton, DefaultButton } from "@fluentui/react";
import { Modal, Spinner } from "@core/ui";
import {
  SharePointSupportTeamRepository,
  SupportTeamRepositoryMock,
  SharePointTssEmployeeRepository,
  TssEmployeeRepositoryMock,
} from "@features/supportOrganization/repositories";
import { IMockUserOption } from "../types";
import { MOCK_USER_SESSION_KEY, MOCK_USER_URL_PARAM } from "../constants";
import { MockUserCandidateService } from "../services/MockUserCandidateService";
import styles from "./MockUserSwitcher.module.scss";

export interface IMockUserSwitcherProps {
  context: WebPartContext;
  isSharePointLive: boolean;
  currentMockEmail: string | null;
  onDismiss: () => void;
}

export const MockUserSwitcher: React.FC<IMockUserSwitcherProps> = ({
  context,
  isSharePointLive,
  currentMockEmail,
  onDismiss,
}) => {
  const [searchEmail, setSearchEmail] = React.useState("");
  const [mockUsers, setMockUsers] = React.useState<IMockUserOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState(false);
  const loadRequestId = React.useRef(0);

  const candidateService = React.useMemo(() => {
    const teamRepository = isSharePointLive
      ? new SharePointSupportTeamRepository(context)
      : new SupportTeamRepositoryMock();
    const employeeRepository = isSharePointLive
      ? new SharePointTssEmployeeRepository(context)
      : new TssEmployeeRepositoryMock();
    return new MockUserCandidateService(teamRepository, employeeRepository);
  }, [context, isSharePointLive]);

  const loadMockUsers = React.useCallback(async (): Promise<void> => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    setLoadError(false);

    try {
      const options = await candidateService.listCandidates();
      if (requestId !== loadRequestId.current) return;
      setMockUsers(options);
    } catch (err) {
      if (requestId !== loadRequestId.current) return;
      console.error("[TSS] Failed to load dynamic mock users:", err);
      setMockUsers([]);
      setLoadError(true);
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  }, [candidateService]);

  React.useEffect(() => {
    void loadMockUsers();
    return () => {
      loadRequestId.current += 1;
    };
  }, [loadMockUsers]);

  const handleSwitchUser = (email: string): void => {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(MOCK_USER_SESSION_KEY, email);
    }
    const url = new URL(window.location.href);
    url.searchParams.set(MOCK_USER_URL_PARAM, email);

    if (window.location.hash.indexOf("?") > -1) {
      const hashPart = window.location.hash.substring(0, window.location.hash.indexOf("?"));
      const searchPart = window.location.hash.substring(window.location.hash.indexOf("?"));
      const hashParams = new URLSearchParams(searchPart);
      hashParams.set(MOCK_USER_URL_PARAM, email);
      window.location.hash = `${hashPart}?${hashParams.toString()}`;
    } else if (window.location.hash) {
      window.location.hash = `${window.location.hash}?${MOCK_USER_URL_PARAM}=${email}`;
    }

    window.location.href = url.toString();
  };

  const handleCustomSwitch = (): void => {
    let trimmed = searchEmail.trim();
    if (!trimmed) return;
    if (!trimmed.includes("@")) {
      trimmed = `${trimmed}@ctin.vn`;
    }
    handleSwitchUser(trimmed);
  };

  const getInitials = (name: string): string => {
    const parts = name.split(" ");
    if (parts.length >= 2) {
      return (parts[parts.length - 2][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  const filteredMockUsers = mockUsers.filter(
    (user) =>
      user.email.toLowerCase().includes(searchEmail.toLowerCase()) ||
      user.displayName.toLowerCase().includes(searchEmail.toLowerCase()),
  );

  return (
    <Modal
      isOpen={true}
      onClose={onDismiss}
      title="Đổi User Giả Lập"
      size="medium"
      footer={
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <DefaultButton text="Đóng" onClick={onDismiss} styles={{ root: { borderRadius: 4 } }} />
        </div>
      }
    >
      <div className={styles.switcherContent}>
        <div className={styles.searchWrapper}>
          <TextField
            placeholder="Nhập tên, email (bỏ qua @ctin.vn nếu cần)..."
            value={searchEmail}
            onChange={(_, val) => setSearchEmail(val || "")}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCustomSwitch();
            }}
            className={styles.searchInput}
          />
          <PrimaryButton
            text="Áp dụng"
            onClick={handleCustomSwitch}
            disabled={!searchEmail.trim()}
            styles={{ root: { borderRadius: 4 } }}
          />
        </div>

        <span className={styles.label}>Danh sách tài khoản quản trị / trưởng nhóm</span>
        <div className={styles.userGrid}>
          {loading ? (
            <div style={{ display: "flex", justifyContent: "center", padding: "20px 0", width: "100%" }}>
              <Spinner size="medium" label="Đang tải danh sách tài khoản thực tế..." />
            </div>
          ) : loadError ? (
            <div
              role="alert"
              style={{
                alignItems: "center",
                display: "flex",
                flexDirection: "column",
                gap: 12,
                padding: "20px 12px",
                textAlign: "center",
              }}
            >
              <span>Không thể tải danh sách tài khoản. Vui lòng thử lại.</span>
              <DefaultButton text="Thử lại" onClick={() => void loadMockUsers()} />
            </div>
          ) : filteredMockUsers.length === 0 ? (
            <div style={{ padding: "10px 0", color: "#605e5c", textAlign: "center", width: "100%" }}>
              Không tìm thấy tài khoản nào khớp với từ khóa.
            </div>
          ) : (
            filteredMockUsers.map((user) => {
              const isActive = user.email === currentMockEmail;
              return (
                <div
                  key={user.email}
                  className={`${styles.userCard} ${isActive ? styles.userCardActive : ""}`}
                  onClick={() => handleSwitchUser(user.email)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") handleSwitchUser(user.email);
                  }}
                >
                  <div className={styles.avatar}>{getInitials(user.displayName)}</div>
                  <div className={styles.info}>
                    <div className={styles.name}>{user.displayName}</div>
                    <div className={styles.email}>{user.email}</div>
                    <div className={styles.description}>{user.description}</div>
                  </div>
                  {isActive && <span className={styles.activeBadge}>Đang dùng</span>}
                </div>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
};
