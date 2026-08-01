import * as React from "react";
import {
  TextField,
  ComboBox,
  Dropdown,
  IComboBoxOption,
  IDropdownOption,
  MessageBar,
  MessageBarType,
  Stack,
  Text,
  ActionButton,
  Icon,
} from "@fluentui/react";
import { Modal, ModalPrimaryButton, ModalButton } from "@core/ui/Modal";
import { PermissionSet, PrincipalType } from "../../domain/models";
import { DataScopeConfigValidator } from "../../domain/policies/DataScopeConfigValidator";

export type TeamSuggestionState = "loading" | "ready" | "empty" | "error";

export type CreateAssignmentResult =
  | { success: true }
  | { success: false; message: string };

export interface IPrincipalSuggestion {
  name: string;
  key: string;
  title: string;
}

export interface CreateAssignmentParams {
  principalKey: string;
  principalType: PrincipalType;
  permissionSetId: number | string;
  permissionSetCode: string;
  dataScopeJson: string;
}

export interface ICreateAssignmentDialogProps {
  isOpen: boolean;
  permissionSets: PermissionSet[];
  userSuggestions?: IPrincipalSuggestion[];
  teamSuggestions: IPrincipalSuggestion[];
  teamSuggestionState: TeamSuggestionState;
  onReloadTeamSuggestions: () => Promise<void> | void;
  isLoading: boolean;
  onDismiss: () => void;
  onSave: (params: CreateAssignmentParams) => Promise<CreateAssignmentResult>;
}

const DEFAULT_PERMISSION_SETS: PermissionSet[] = [
  { id: 1, permissionSetCode: "SYS_ADMIN", title: "Quản trị viên hệ thống", description: "Quyền toàn năng quản trị hệ thống ADM", actionCodes: [] },
  { id: 2, permissionSetCode: "TL_L1", title: "Trưởng nhóm HTKT L1 (TL_L1)", description: "Duyệt ticket và phân công kỹ sư", actionCodes: [] },
  { id: 3, permissionSetCode: "ENG_L1", title: "Kỹ sư HTKT L1 (ENG_L1)", description: "Tiếp nhận và xử lý sự cố ticket", actionCodes: [] },
  { id: 4, permissionSetCode: "DISPATCHER", title: "Điều phối viên Ticket (DISPATCHER)", description: "Phân loại và định tuyến ticket", actionCodes: [] },
];

const MOCK_USER_SUGGESTIONS = [
  { name: "Nguyễn Văn Minh", key: "minhnv@ctin.vn", title: "Kỹ sư HTKT Miền Bắc" },
  { name: "Trần Nhật Minh", key: "minhtn@ctin.vn", title: "Trưởng nhóm L1" },
  { name: "Lê Văn Triết", key: "trietlv@ctin.vn", title: "Kỹ sư Cao cấp L2" },
  { name: "Phạm Hoàng Nam", key: "namph@ctin.vn", title: "Điều phối viên TSS" },
  { name: "Đỗ Anh Tuấn", key: "tuanda@ctin.vn", title: "Kỹ sư HTKT Miền Nam" },
  { name: "Nguyễn Thị Huệ", key: "huent@ctin.vn", title: "Chuyên viên QLCL" },
];

const SCOPE_TYPE_OPTIONS: IDropdownOption[] = [
  { key: "All", text: "Toàn hệ thống (All)" },
  { key: "Region", text: "Theo khu vực (Region)" },
  { key: "Team", text: "Theo Đội HTKT (Team)" },
  { key: "Project", text: "Theo dự án (Project)" },
  { key: "Customer", text: "Theo khách hàng (Customer)" },
  { key: "Own", text: "Ticket do tôi tạo (Own)" },
  { key: "Assigned", text: "Ticket được giao cho tôi (Assigned)" },
  { key: "Participating", text: "Ticket tôi tham gia (Participating)" },
];

const REQUIRES_KEYS = ["Region", "Team", "Project", "Customer"];

function buildScopeJson(scopeType: string, keysInput: string): string {
  if (!REQUIRES_KEYS.includes(scopeType)) {
    return JSON.stringify({ scopeType });
  }
  const keys = keysInput
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  return JSON.stringify({ scopeType, keys });
}

export const CreateAssignmentDialog: React.FC<ICreateAssignmentDialogProps> = ({
  isOpen,
  permissionSets,
  userSuggestions,
  teamSuggestions,
  teamSuggestionState,
  onReloadTeamSuggestions,
  isLoading,
  onDismiss,
  onSave,
}) => {
  const [principalType, setPrincipalType] = React.useState<PrincipalType>("User");
  const [principalKey, setPrincipalKey] = React.useState<string>("");
  const [selectedSetKey, setSelectedSetKey] = React.useState<string | number>("");
  const [selectedScopeType, setSelectedScopeType] = React.useState<string>("All");
  const [keysInputValue, setKeysInputValue] = React.useState<string>("");
  const [dataScopeJson, setDataScopeJson] = React.useState<string>('{"scopeType":"All"}');
  const [isAdvancedJsonOpen, setIsAdvancedJsonOpen] = React.useState<boolean>(false);
  const [validationError, setValidationError] = React.useState<string | null>(null);
  const [isSuggestionsOpen, setIsSuggestionsOpen] = React.useState<boolean>(false);

  const effectiveUserSuggestions = React.useMemo(() => {
    return userSuggestions && userSuggestions.length > 0 ? userSuggestions : MOCK_USER_SUGGESTIONS;
  }, [userSuggestions]);

  const effectivePermissionSets = React.useMemo(() => {
    return permissionSets && permissionSets.length > 0 ? permissionSets : DEFAULT_PERMISSION_SETS;
  }, [permissionSets]);

  const teamOptions: IComboBoxOption[] = React.useMemo(
    () => teamSuggestions.map((team) => ({
      key: team.key,
      text: `${team.name} - ${team.key}`,
      data: team,
    })),
    [teamSuggestions]
  );

  React.useEffect(() => {
    if (isOpen) {
      setPrincipalType("User");
      setPrincipalKey("");
      const initialSets = effectivePermissionSets;
      setSelectedSetKey(initialSets.length > 0 ? initialSets[0].permissionSetCode || initialSets[0].id : "");
      setSelectedScopeType("All");
      setKeysInputValue("");
      setDataScopeJson('{"scopeType":"All"}');
      setIsAdvancedJsonOpen(false);
      setValidationError(null);
      setIsSuggestionsOpen(false);
    }
  }, [isOpen, effectivePermissionSets]);

  const handleScopeTypeChange = (newType: string) => {
    setSelectedScopeType(newType);
    const newJson = buildScopeJson(newType, keysInputValue);
    setDataScopeJson(newJson);
  };

  const handleKeysInputChange = (newKeysStr: string) => {
    setKeysInputValue(newKeysStr);
    const newJson = buildScopeJson(selectedScopeType, newKeysStr);
    setDataScopeJson(newJson);
  };

  const handleRawJsonChange = (newRawJson: string) => {
    setDataScopeJson(newRawJson);
    try {
      const parsed = JSON.parse(newRawJson);
      if (parsed && typeof parsed.scopeType === "string") {
        setSelectedScopeType(parsed.scopeType);
        if (Array.isArray(parsed.keys)) {
          setKeysInputValue(parsed.keys.join(", "));
        }
      }
    } catch {
      // Ignore JSON parse errors while user is typing in raw JSON mode
    }
  };

  const setOptions: IDropdownOption[] = React.useMemo(() => {
    return effectivePermissionSets.map((s) => ({
      key: s.permissionSetCode || String(s.id),
      text: `${s.permissionSetCode || s.title} ${s.description ? `- ${s.description}` : ""}`,
      data: s,
    }));
  }, [effectivePermissionSets]);

  const placeholderText = React.useMemo(() => {
    switch (principalType) {
      case "User":
        return "Nhập Email công vụ hoặc gõ để tìm kiếm nhân sự (ví dụ: minhnv@ctin.vn)";
      case "M365Group":
        return "Nhóm M365 đang tạm hoãn triển khai.";
      case "SupportTeam":
        return "Chọn Đội HTKT";
      default:
        return "Nhập thông tin định danh đối tượng";
    }
  }, [principalType]);

  const suggestions = React.useMemo(() => {
    const kw = principalKey.trim().toLowerCase();
    let list: Array<{ name: string; key: string; title: string }> = [];

    if (principalType === "User") {
      list = effectiveUserSuggestions;
    }

    if (!kw) return list.slice(0, 5);

    return list
      .filter(
        (item) =>
          item.name.toLowerCase().includes(kw) ||
          item.key.toLowerCase().includes(kw) ||
          item.title.toLowerCase().includes(kw)
      )
      .slice(0, 5);
  }, [principalType, principalKey]);

  const handleSave = async (): Promise<void> => {
    setValidationError(null);

    if (principalType === "M365Group") {
      setValidationError("Nhóm M365 đang tạm hoãn triển khai.");
      return;
    }
    if (principalType === "SupportTeam" && !principalKey) {
      setValidationError("Vui lòng chọn một Đội HTKT trong danh sách.");
      return;
    }

    const trimmedKey = principalKey.trim();
    if (!trimmedKey) {
      setValidationError("Vui lòng nhập Định danh đối tượng (Email / ID Nhóm / Mã Đội).");
      return;
    }

    if (!selectedSetKey) {
      setValidationError("Vui lòng chọn Tập quyền hệ thống.");
      return;
    }

    const chosenSet = effectivePermissionSets.find(
      (s) => s.permissionSetCode === selectedSetKey || String(s.id) === String(selectedSetKey)
    );
    const setCode = chosenSet?.permissionSetCode || String(selectedSetKey);
    const setId = chosenSet?.id || selectedSetKey;

    const validation = DataScopeConfigValidator.parse(dataScopeJson.trim() || '{"scopeType":"All"}');
    if (!validation.isValid) {
      setValidationError((validation as { issue: { message: string } }).issue.message);
      return;
    }
    const formattedScopeJson = JSON.stringify(validation.config);

    const result = await onSave({
      principalKey: trimmedKey,
      principalType,
      permissionSetId: setId,
      permissionSetCode: setCode,
      dataScopeJson: formattedScopeJson,
    });

    if (result.success === true) {
      onDismiss();
    } else {
      setValidationError(result.message);
    }
  };

  const isTeamSelectionBlocked =
    principalType === "SupportTeam" &&
    (teamSuggestionState !== "ready" || !principalKey);

  const modalFooter = (
    <Stack className="adm-data-scope-footer" horizontal horizontalAlign="end" tokens={{ childrenGap: 10 }}>
      <ModalButton
        variant="ghost"
        onClick={onDismiss}
        disabled={isLoading}
        style={{
          borderRadius: "6px",
          height: "36px",
          padding: "0 16px",
          fontSize: "13px",
          fontWeight: 600,
          backgroundColor: "#f8fafc",
          color: "#475569",
          border: "1px solid #cbd5e1",
        }}
      >
        Hủy bỏ
      </ModalButton>
      <ModalPrimaryButton
        onClick={handleSave}
        loading={isLoading}
        disabled={isLoading || isTeamSelectionBlocked}
        style={{
          borderRadius: "6px",
          height: "36px",
          padding: "0 18px",
          fontSize: "13px",
          fontWeight: 600,
          backgroundColor: "#0078d4",
          boxShadow: "0 2px 6px rgba(0, 120, 212, 0.25)",
        }}
      >
        Lưu Gán quyền
      </ModalPrimaryButton>
    </Stack>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onDismiss}
      title="Tạo Gán phân quyền Mới"
      headerIcon="Lock"
      size="medium"
      footer={modalFooter}
    >
      <Stack tokens={{ childrenGap: 14 }}>
        <Text style={{ fontSize: "13px", color: "#64748b", display: "block", marginBottom: "2px" }}>
          Thêm bản ghi liên kết đối tượng với tập quyền và phạm vi dữ liệu.
        </Text>
        <style>{`
          .adm-principal-type-grid {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 10px;
            margin-bottom: 4px;
          }
          @media (max-width: 1024px) {
            .adm-principal-type-grid {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }
          }
          @media (max-width: 768px) {
            .adm-principal-type-grid {
              grid-template-columns: 1fr;
            }
            .adm-data-scope-footer {
              flex-direction: column-reverse;
              align-items: stretch;
            }
            .adm-data-scope-footer button {
              width: 100%;
            }
          }
          .adm-principal-status-badge {
            border: 1px solid #cbd5e1;
            border-radius: 999px;
            background: #f8fafc;
            color: #64748b;
            font-size: 10px;
            font-weight: 600;
            padding: 1px 6px;
          }
        `}</style>

        {validationError && (
          <MessageBar messageBarType={MessageBarType.error} isMultiline={false}>
            {validationError}
          </MessageBar>
        )}

        <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginBottom: "6px", display: "block" }}>
          1. Chọn Loại đối tượng được gán quyền <span style={{ color: "#ef4444", fontWeight: 700 }}>*</span>
        </Text>

        <div className="adm-principal-type-grid">
          {[
            { key: "User" as PrincipalType, label: "Cá nhân", icon: "Contact", disabled: false },
            { key: "M365Group" as PrincipalType, label: "Nhóm M365", icon: "Group", disabled: true },
            { key: "SupportTeam" as PrincipalType, label: "Đội HTKT", icon: "People", disabled: false },
          ].map((card) => {
            const isSelected = principalType === card.key;
            return (
              <button
                key={card.key}
                type="button"
                aria-label={card.label}
                aria-pressed={isSelected}
                aria-disabled={card.disabled}
                disabled={card.disabled}
                onClick={() => {
                  if (card.disabled) return;
                  setPrincipalType(card.key);
                  setPrincipalKey("");
                  setIsSuggestionsOpen(false);
                }}
                style={{
                  minWidth: 0,
                  minHeight: "72px",
                  padding: "12px 8px",
                  borderRadius: "8px",
                  border: `1px solid ${isSelected ? "#0078d4" : "#cbd5e1"}`,
                  backgroundColor: card.disabled ? "#f1f5f9" : isSelected ? "#0078d4" : "#ffffff",
                  color: card.disabled ? "#94a3b8" : isSelected ? "#ffffff" : "#1e293b",
                  cursor: card.disabled ? "not-allowed" : "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                  boxShadow: card.disabled ? "none" : "0 1px 3px rgba(15, 23, 42, 0.12)",
                  transition: "all 0.15s ease-in-out",
                }}
              >
                <Icon iconName={card.icon} style={{ color: "inherit", display: "block", fontSize: 22, margin: "0 auto 6px" }} />
                <span style={{ fontSize: "12px", fontWeight: 600, color: "inherit", whiteSpace: "nowrap" }}>
                  {card.label}
                </span>
                {card.disabled && (
                  <span className="adm-principal-status-badge">Tạm hoãn</span>
                )}
              </button>
            );
          })}
        </div>

        <div style={{ position: "relative" }}>
          {principalType === "SupportTeam" ? (
            <Stack tokens={{ childrenGap: 8 }}>
              <ComboBox
                label="2. Định danh đối tượng"
                ariaLabel="Chọn Đội HTKT"
                selectedKey={principalKey || undefined}
                options={teamOptions}
                allowFreeform={false}
                autoComplete="on"
                disabled={isLoading || teamSuggestionState !== "ready"}
                placeholder={teamSuggestionState === "loading"
                  ? "Đang tải danh sách Đội HTKT..."
                  : "Chọn Đội HTKT"}
                onChange={(_, option) => setPrincipalKey(option ? String(option.key) : "")}
              />
              {teamSuggestionState === "empty" && (
                <MessageBar messageBarType={MessageBarType.warning}>
                  Chưa có Đội HTKT đang hoạt động.
                </MessageBar>
              )}
              {teamSuggestionState === "error" && (
                <Stack tokens={{ childrenGap: 8 }}>
                  <MessageBar messageBarType={MessageBarType.error}>
                    Không thể tải danh sách Đội HTKT. Vui lòng thử lại.
                  </MessageBar>
                  <ActionButton
                    aria-label="Tải lại danh sách Đội HTKT"
                    onClick={onReloadTeamSuggestions}
                    styles={{
                      root: {
                        alignSelf: "flex-start",
                        background: "#ffffff",
                        border: "1px solid #0078d4",
                        borderRadius: "6px",
                        boxShadow: "0 1px 3px rgba(15, 23, 42, 0.16)",
                        color: "#0078d4",
                        fontWeight: 600,
                      },
                    }}
                  >
                    Tải lại
                  </ActionButton>
                </Stack>
              )}
            </Stack>
          ) : (
            <TextField
              placeholder={placeholderText}
              value={principalKey}
              disabled={principalType === "M365Group"}
              onChange={(_, val) => {
                setPrincipalKey(val || "");
                setIsSuggestionsOpen(true);
              }}
              onFocus={() => setIsSuggestionsOpen(true)}
              onBlur={() => setTimeout(() => setIsSuggestionsOpen(false), 200)}
              onRenderLabel={() => (
                <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginBottom: "4px", display: "block" }}>
                  2. Định danh đối tượng <span style={{ color: "#ef4444", fontWeight: 700 }}>*</span>
                </Text>
              )}
              styles={{
                fieldGroup: {
                  height: "38px",
                  borderRadius: "6px",
                  borderColor: "#cbd5e1",
                  backgroundColor: "#f8fafc",
                  transition: "all 0.15s ease-in-out",
                  selectors: {
                    ":hover": {
                      borderColor: "#94a3b8",
                      backgroundColor: "#ffffff",
                    },
                    ":focus-within": {
                      borderColor: "#0078d4",
                      backgroundColor: "#ffffff",
                      boxShadow: "0 0 0 3px rgba(0, 120, 212, 0.15)",
                    },
                  },
                },
                field: {
                  fontSize: "13px",
                  color: "#0f172a",
                },
              }}
            />
          )}

          {principalType === "User" && isSuggestionsOpen && suggestions.length > 0 && (
            <div
              style={{
                position: "absolute",
                top: "calc(100% + 4px)",
                left: 0,
                right: 0,
                zIndex: 1000,
                backgroundColor: "#ffffff",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                boxShadow: "0 6px 20px rgba(0, 0, 0, 0.12)",
                maxHeight: "220px",
                overflowY: "auto",
                padding: "4px 0",
              }}
            >
              {suggestions.map((item) => (
                <div
                  key={item.key}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setPrincipalKey(item.key);
                    setIsSuggestionsOpen(false);
                  }}
                  style={{
                    padding: "8px 14px",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    gap: "2px",
                    transition: "background 0.15s ease",
                    borderBottom: "1px solid #f1f5f9",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#f0f7ff")}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                >
                  <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
                    <Text style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}>
                      {item.name}
                    </Text>
                    <span
                      style={{
                        fontSize: "11px",
                        color: "#0078d4",
                        fontWeight: 600,
                        backgroundColor: "#eff6ff",
                        padding: "1px 6px",
                        borderRadius: "4px",
                        border: "1px solid #bfdbfe",
                      }}
                    >
                      {item.key}
                    </span>
                  </Stack>
                  <Text style={{ fontSize: "11px", color: "#64748b" }}>
                    {item.title}
                  </Text>
                </div>
              ))}
            </div>
          )}
        </div>

        <Dropdown
          selectedKey={selectedSetKey}
          options={setOptions}
          onChange={(_, option) => option && setSelectedSetKey(option.key)}
          placeholder="-- Chọn tập quyền --"
          onRenderLabel={() => (
            <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginBottom: "4px", display: "block" }}>
              3. Chọn Tập quyền / Vai trò hệ thống <span style={{ color: "#ef4444", fontWeight: 700 }}>*</span>
            </Text>
          )}
          styles={{
            title: {
              height: "38px",
              lineHeight: "36px",
              borderRadius: "6px",
              borderColor: "#cbd5e1",
              backgroundColor: "#f8fafc",
              fontSize: "13px",
              color: "#0f172a",
              transition: "all 0.15s ease-in-out",
              selectors: {
                ":hover": {
                  borderColor: "#94a3b8",
                  backgroundColor: "#ffffff",
                },
                ":focus": {
                  borderColor: "#0078d4",
                  backgroundColor: "#ffffff",
                  boxShadow: "0 0 0 3px rgba(0, 120, 212, 0.15)",
                },
              },
            },
            dropdown: {
              fontSize: "13px",
            },
            caretDownWrapper: {
              height: "38px",
              lineHeight: "36px",
            },
          }}
        />

        <Stack tokens={{ childrenGap: 8 }}>
          <Text style={{ fontWeight: 600, fontSize: "13px", color: "#1e293b" }}>
            4. Cấu hình phạm vi dữ liệu <span style={{ color: "#ef4444", fontWeight: 700 }}>*</span>
          </Text>
          <Text style={{ fontSize: "12px", color: "#64748b" }}>
            Chọn loại phạm vi truy cập dữ liệu áp dụng cho đối tượng được gán quyền:
          </Text>

          <Dropdown
            selectedKey={selectedScopeType}
            options={SCOPE_TYPE_OPTIONS}
            onChange={(_, opt) => opt && handleScopeTypeChange(String(opt.key))}
            styles={{
              title: {
                height: "38px",
                lineHeight: "36px",
                borderRadius: "6px",
                borderColor: "#cbd5e1",
                backgroundColor: "#f8fafc",
                fontSize: "13px",
                color: "#0f172a",
                transition: "all 0.15s ease-in-out",
                selectors: {
                  ":hover": {
                    borderColor: "#94a3b8",
                    backgroundColor: "#ffffff",
                  },
                  ":focus": {
                    borderColor: "#0078d4",
                    backgroundColor: "#ffffff",
                    boxShadow: "0 0 0 3px rgba(0, 120, 212, 0.15)",
                  },
                },
              },
              dropdown: {
                fontSize: "13px",
              },
              caretDownWrapper: {
                height: "38px",
                lineHeight: "36px",
              },
            }}
          />

          {REQUIRES_KEYS.includes(selectedScopeType) && (
            <TextField
              label="Danh sách Mã / Key đối tượng áp dụng:"
              placeholder={
                selectedScopeType === "Customer"
                  ? "Nhập mã khách hàng, phân cách bởi dấu phẩy (vd: CTIN, VNPT)"
                  : selectedScopeType === "Region"
                  ? "Nhập mã khu vực (vd: North, South, Central)"
                  : selectedScopeType === "Team"
                  ? "Nhập mã Đội HTKT (vd: TEAM_NORTH_L1)"
                  : "Nhập mã Dự án (vd: PRJ_TSS_01)"
              }
              value={keysInputValue}
              onChange={(_, val) => handleKeysInputChange(val || "")}
              styles={{
                fieldGroup: {
                  height: "38px",
                  borderRadius: "6px",
                  borderColor: "#cbd5e1",
                  backgroundColor: "#ffffff",
                  transition: "all 0.15s ease-in-out",
                  selectors: {
                    ":hover": {
                      borderColor: "#94a3b8",
                    },
                    ":focus-within": {
                      borderColor: "#0078d4",
                      boxShadow: "0 0 0 3px rgba(0, 120, 212, 0.15)",
                    },
                  },
                },
                field: {
                  fontSize: "13px",
                  color: "#0f172a",
                },
              }}
            />
          )}

          <div>
            <ActionButton
              iconProps={{ iconName: isAdvancedJsonOpen ? "ChevronDown" : "ChevronRight" }}
              onClick={() => setIsAdvancedJsonOpen(!isAdvancedJsonOpen)}
              styles={{
                root: {
                  padding: 0,
                  height: "28px",
                  color: "#0078d4",
                  fontWeight: 600,
                  fontSize: "12px",
                  selectors: {
                    ":hover": {
                      color: "#106ebe",
                      backgroundColor: "transparent",
                    },
                  },
                },
              }}
            >
              {isAdvancedJsonOpen ? "Thu gọn JSON nâng cao" : "Cấu hình JSON nâng cao (Advanced)"}
            </ActionButton>

            {isAdvancedJsonOpen && (
              <TextField
                multiline
                rows={3}
                value={dataScopeJson}
                onChange={(_, val) => handleRawJsonChange(val || "")}
                styles={{
                  fieldGroup: {
                    borderRadius: "8px",
                    borderColor: "#cbd5e1",
                    backgroundColor: "#f8fafc",
                    marginTop: "6px",
                    transition: "all 0.15s ease-in-out",
                    selectors: {
                      ":hover": {
                        borderColor: "#94a3b8",
                        backgroundColor: "#ffffff",
                      },
                      ":focus-within": {
                        borderColor: "#0078d4",
                        backgroundColor: "#ffffff",
                        boxShadow: "0 0 0 3px rgba(0, 120, 212, 0.15)",
                      },
                    },
                  },
                  field: {
                    fontFamily: "Consolas, Monaco, monospace",
                    fontSize: "12px",
                    color: "#0f172a",
                    padding: "8px 10px",
                  },
                }}
              />
            )}
          </div>
        </Stack>
      </Stack>
    </Modal>
  );
};
