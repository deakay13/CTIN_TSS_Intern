import * as React from "react";
import {
  TextField,
  Dropdown,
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

export interface ICreateAssignmentDialogProps {
  isOpen: boolean;
  permissionSets: PermissionSet[];
  userSuggestions?: Array<{ name: string; key: string; title: string }>;
  teamSuggestions?: Array<{ name: string; key: string; title: string }>;
  groupSuggestions?: Array<{ name: string; key: string; title: string }>;
  isLoading: boolean;
  onDismiss: () => void;
  onSave: (params: {
    principalKey: string;
    principalType: PrincipalType;
    permissionSetId: number | string;
    permissionSetCode: string;
    dataScopeJson: string;
  }) => Promise<boolean>;
}

const PRESETS = [
  { label: "Toàn hệ thống", icon: "Globe", value: '{"all": true}' },
  { label: "Theo Vùng miền", icon: "MapPin", value: '{"keyedScopes": {"Region": ["North", "South"]}}' },
  { label: "Theo Đội HTKT", icon: "Group", value: '{"keyedScopes": {"Team": ["TEAM_NORTH_L1"]}}' },
  { label: "Theo Khách hàng", icon: "Org", value: '{"keyedScopes": {"Customer": ["CTIN"]}}' },
];

const DEFAULT_PERMISSION_SETS: PermissionSet[] = [
  { id: 1, permissionSetCode: "SYS_ADMIN", title: "Quản trị viên Hệ thống (SYS_ADMIN)", description: "Quyền toàn năng quản trị hệ thống ADM", actionCodes: [] },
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

const MOCK_GROUP_SUGGESTIONS = [
  { name: "Nhóm Hỗ trợ Kỹ thuật L1", key: "sec-group-support-l1", title: "M365 Group / Security" },
  { name: "Nhóm Hỗ trợ Kỹ thuật L2", key: "sec-group-support-l2", title: "M365 Group / Security" },
  { name: "Nhóm Quản trị ADM", key: "sec-group-admins", title: "M365 Group" },
  { name: "Nhóm Điều phối viên", key: "sec-group-dispatchers", title: "M365 Group" },
];

const MOCK_TEAM_SUGGESTIONS = [
  { name: "Đội HTKT Miền Bắc", key: "TEAM_NORTH_TSS", title: "Mã Đội HTKT" },
  { name: "Đội HTKT Miền Nam", key: "TEAM_SOUTH_TSS", title: "Mã Đội HTKT" },
  { name: "Đội HTKT Miền Trung", key: "TEAM_CENTER_TSS", title: "Mã Đội HTKT" },
];

export const CreateAssignmentDialog: React.FC<ICreateAssignmentDialogProps> = ({
  isOpen,
  permissionSets,
  userSuggestions,
  teamSuggestions,
  groupSuggestions,
  isLoading,
  onDismiss,
  onSave,
}) => {
  const [principalType, setPrincipalType] = React.useState<PrincipalType>("User");
  const [principalKey, setPrincipalKey] = React.useState<string>("");
  const [selectedSetKey, setSelectedSetKey] = React.useState<string | number>("");
  const [dataScopeJson, setDataScopeJson] = React.useState<string>('{"all": true}');
  const [validationError, setValidationError] = React.useState<string | null>(null);
  const [isSuggestionsOpen, setIsSuggestionsOpen] = React.useState<boolean>(false);

  const effectiveUserSuggestions = React.useMemo(() => {
    return userSuggestions && userSuggestions.length > 0 ? userSuggestions : MOCK_USER_SUGGESTIONS;
  }, [userSuggestions]);

  const effectiveTeamSuggestions = React.useMemo(() => {
    return teamSuggestions && teamSuggestions.length > 0 ? teamSuggestions : MOCK_TEAM_SUGGESTIONS;
  }, [teamSuggestions]);

  const effectiveGroupSuggestions = React.useMemo(() => {
    return groupSuggestions && groupSuggestions.length > 0 ? groupSuggestions : MOCK_GROUP_SUGGESTIONS;
  }, [groupSuggestions]);

  const effectivePermissionSets = React.useMemo(() => {
    return permissionSets && permissionSets.length > 0 ? permissionSets : DEFAULT_PERMISSION_SETS;
  }, [permissionSets]);

  React.useEffect(() => {
    if (isOpen) {
      setPrincipalType("User");
      setPrincipalKey("");
      const initialSets = effectivePermissionSets;
      setSelectedSetKey(initialSets.length > 0 ? initialSets[0].permissionSetCode || initialSets[0].id : "");
      setDataScopeJson('{"all": true}');
      setValidationError(null);
      setIsSuggestionsOpen(false);
    }
  }, [isOpen, effectivePermissionSets]);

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
        return "Nhập ID hoặc tìm nhóm M365 (ví dụ: sec-group-support-l1)";
      case "SupportTeam":
        return "Nhập hoặc tìm Mã Đội HTKT (ví dụ: TEAM_NORTH_TSS)";
      default:
        return "Nhập thông tin định danh đối tượng";
    }
  }, [principalType]);

  const suggestions = React.useMemo(() => {
    const kw = principalKey.trim().toLowerCase();
    let list: Array<{ name: string; key: string; title: string }> = [];

    if (principalType === "User") {
      list = effectiveUserSuggestions;
    } else if (principalType === "M365Group") {
      list = effectiveGroupSuggestions;
    } else if (principalType === "SupportTeam") {
      list = effectiveTeamSuggestions;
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

    let formattedScopeJson = dataScopeJson.trim();
    if (!formattedScopeJson) {
      formattedScopeJson = '{"all": true}';
    } else {
      try {
        JSON.parse(formattedScopeJson);
      } catch {
        setValidationError("Cấu hình Phễu lọc Phạm vi Dữ liệu không phải chuỗi JSON hợp lệ.");
        return;
      }
    }

    const success = await onSave({
      principalKey: trimmedKey,
      principalType,
      permissionSetId: setId,
      permissionSetCode: setCode,
      dataScopeJson: formattedScopeJson,
    });

    if (success) {
      onDismiss();
    }
  };

  const modalFooter = (
    <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 10 }}>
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
          Thêm bản ghi liên kết đối tượng (Cá nhân / Nhóm M365 / Đội HTKT) với Tập quyền và Phễu lọc dữ liệu.
        </Text>

        {validationError && (
          <MessageBar messageBarType={MessageBarType.error} isMultiline={false}>
            {validationError}
          </MessageBar>
        )}

        <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginBottom: "6px", display: "block" }}>
          1. Chọn Loại đối tượng được gán quyền <span style={{ color: "#ef4444", fontWeight: 700 }}>*</span>
        </Text>

        <Stack horizontal tokens={{ childrenGap: 10 }} style={{ marginBottom: "4px" }}>
          {[
            { key: "User" as PrincipalType, label: "Cá nhân", icon: "Contact" },
            { key: "M365Group" as PrincipalType, label: "Nhóm M365", icon: "Group" },
            { key: "SupportTeam" as PrincipalType, label: "Đội HTKT", icon: "People" },
          ].map((card) => {
            const isSelected = principalType === card.key;
            return (
              <div
                key={card.key}
                onClick={() => {
                  setPrincipalType(card.key);
                  setPrincipalKey("");
                  setIsSuggestionsOpen(false);
                }}
                style={{
                  flex: 1,
                  minWidth: 0,
                  padding: "12px 8px",
                  borderRadius: "8px",
                  border: `1px solid ${isSelected ? "#0078d4" : "#cbd5e1"}`,
                  backgroundColor: isSelected ? "#eff6ff" : "#f8fafc",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                  boxShadow: isSelected ? "0 2px 8px rgba(0, 120, 212, 0.15)" : "none",
                  transition: "all 0.15s ease-in-out",
                }}
              >
                <Icon iconName={card.icon} style={{ fontSize: 22, color: "#0078d4" }} />
                <Text style={{ fontSize: "12px", fontWeight: 600, color: "#1e293b", whiteSpace: "nowrap" }}>
                  {card.label}
                </Text>
              </div>
            );
          })}
        </Stack>

        <div style={{ position: "relative" }}>
          <TextField
            placeholder={placeholderText}
            value={principalKey}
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

          {isSuggestionsOpen && suggestions.length > 0 && (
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

        <Stack tokens={{ childrenGap: 6 }}>
          <Text style={{ fontWeight: 600, fontSize: "13px", color: "#1e293b" }}>
            4. Cấu hình Phễu lọc Phạm vi Dữ liệu (JSON)
          </Text>
          <Text style={{ fontSize: "12px", color: "#64748b" }}>
            Chọn cấu hình nhanh hoặc chỉnh sửa trực tiếp chuỗi phễu lọc JSON:
          </Text>

          <Stack horizontal wrap tokens={{ childrenGap: 8 }}>
            {PRESETS.map((p) => {
              const isSelected = dataScopeJson.trim() === p.value.trim();
              return (
                <ActionButton
                  key={p.label}
                  iconProps={{ iconName: p.icon }}
                  onClick={() => setDataScopeJson(p.value)}
                  styles={{
                    root: {
                      height: "30px",
                      padding: "0 10px",
                      borderRadius: "6px",
                      backgroundColor: isSelected ? "#eff6ff" : "#f8fafc",
                      border: `1px solid ${isSelected ? "#0078d4" : "#cbd5e1"}`,
                      color: isSelected ? "#0078d4" : "#334155",
                      fontWeight: isSelected ? 600 : 400,
                      boxShadow: isSelected ? "0 1px 3px rgba(0, 120, 212, 0.15)" : "none",
                      transition: "all 0.15s ease-in-out",
                      selectors: {
                        ":hover": {
                          backgroundColor: "#f0f7ff",
                          borderColor: "#0078d4",
                          color: "#106ebe",
                        },
                      },
                    },
                  }}
                >
                  {p.label}
                </ActionButton>
              );
            })}
          </Stack>

          <TextField
            multiline
            rows={3}
            value={dataScopeJson}
            onChange={(_, val) => setDataScopeJson(val || "")}
            styles={{
              fieldGroup: {
                borderRadius: "8px",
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
                fontFamily: "Consolas, Monaco, monospace",
                fontSize: "12px",
                color: "#0f172a",
                padding: "8px 10px",
              },
            }}
          />
        </Stack>
      </Stack>
    </Modal>
  );
};
