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
  SearchBox,
} from "@fluentui/react";
import { Modal, ModalPrimaryButton, ModalButton } from "@core/ui/Modal";
import { PermissionAssignment, PermissionSet, PrincipalType } from "../../domain/models";
import { DataScopeConfigValidator } from "../../domain/policies/DataScopeConfigValidator";
import type {
  IDataScopeCatalogOption,
  IDataScopeCatalogSearchProvider,
  KeyedDataScopeType,
} from "../../services/IDataScopeCatalogSearchProvider";
import { DataScopeCatalogPicker } from "./DataScopeCatalogPicker";

export type TeamSuggestionState = "loading" | "ready" | "empty" | "error";

export type CreateAssignmentResult =
  | { success: true }
  | { success: false; message: string };

export interface IPrincipalSuggestion {
  name: string;
  key: string;
  title?: string;
  imageUrl?: string;
}

function getInitials(name: string): string {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export interface IPrincipalAvatarProps {
  name: string;
  userKey?: string;
  imageUrl?: string;
  size?: number;
}

export const PrincipalAvatar: React.FC<IPrincipalAvatarProps> = ({
  name,
  userKey,
  imageUrl,
  size = 34,
}) => {
  const [imageError, setImageError] = React.useState<boolean>(false);

  const resolvedSrc = React.useMemo(() => {
    if (imageUrl) return imageUrl;
    const email = userKey && userKey.includes("@") ? userKey.trim() : undefined;
    if (email) {
      return `/_layouts/15/userphoto.aspx?size=M&accountname=${encodeURIComponent(email)}`;
    }
    return undefined;
  }, [imageUrl, userKey]);

  React.useEffect(() => {
    setImageError(false);
  }, [resolvedSrc]);

  if (resolvedSrc && !imageError) {
    return (
      <img
        src={resolvedSrc}
        alt={name}
        onError={() => setImageError(true)}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: "50%",
          objectFit: "cover",
          flexShrink: 0,
          border: "1px solid #cbd5e1",
          backgroundColor: "#f1f5f9",
          display: "block",
        }}
      />
    );
  }

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: "50%",
        backgroundColor: "#0078d4",
        color: "#ffffff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: 700,
        fontSize: size <= 28 ? "10px" : "12px",
        flexShrink: 0,
        userSelect: "none",
      }}
    >
      {getInitials(name)}
    </div>
  );
};

export interface CreateAssignmentParams {
  id?: number | string;
  principalKey: string;
  principalKeys?: string[];
  principalType: PrincipalType;
  permissionSetId: number | string;
  permissionSetCode: string;
  dataScopeJson: string;
}

export interface ICreateAssignmentDialogProps {
  isOpen: boolean;
  editingAssignment: PermissionAssignment | null;
  prefillPrincipalKey?: string;
  prefillPermissionSetCode?: string;
  permissionSets: PermissionSet[];
  userSuggestions?: IPrincipalSuggestion[];
  teamSuggestions: IPrincipalSuggestion[];
  teamSuggestionState: TeamSuggestionState;
  onReloadTeamSuggestions: () => Promise<void> | void;
  dataScopeCatalogProvider: IDataScopeCatalogSearchProvider;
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

const normalizeVietnameseText = (str?: string | null): string => {
  if (!str) return "";
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .trim();
};

const MOCK_USER_SUGGESTIONS: IPrincipalSuggestion[] = [
  { name: "Nguyễn Văn Minh", key: "minhnv@ctin.vn", title: "Kỹ sư HTKT Miền Bắc" },
  { name: "Trần Nhật Minh", key: "minhtn@ctin.vn", title: "Trưởng nhóm L1" },
  { name: "Lê Văn Triết", key: "trietlv@ctin.vn", title: "Kỹ sư Cao cấp L2" },
  { name: "Phạm Hoàng Nam", key: "namph@ctin.vn", title: "Điều phối viên TSS" },
  { name: "Đỗ Anh Tuấn", key: "tuanda@ctin.vn", title: "Kỹ sư HTKT Miền Nam" },
  { name: "Nguyễn Thị Huệ", key: "huent@ctin.vn", title: "Chuyên viên QLCL" },
];

const SCOPE_TYPE_OPTIONS: IDropdownOption[] = [
  { key: "All", text: "Toàn hệ thống" },
  { key: "Region", text: "Theo khu vực" },
  { key: "Team", text: "Theo Đội HTKT" },
  { key: "Project", text: "Theo dự án" },
  { key: "Customer", text: "Theo khách hàng" },
  { key: "Own", text: "Ticket do tôi tạo" },
  { key: "Assigned", text: "Ticket được giao cho tôi" },
  { key: "Participating", text: "Ticket tôi tham gia" },
];

const REQUIRES_KEYS = ["Region", "Team", "Project", "Customer"];

const SCOPE_PICKER_COPY: Record<KeyedDataScopeType, { label: string; helperText: string }> = {
  Region: { label: "Chọn khu vực", helperText: "Chọn một hoặc nhiều khu vực áp dụng." },
  Team: { label: "Chọn Đội HTKT", helperText: "Tìm theo tên hoặc mã đội." },
  Project: { label: "Chọn dự án", helperText: "Tìm theo tên hoặc mã dự án." },
  Customer: { label: "Chọn khách hàng", helperText: "Tìm theo tên hoặc mã khách hàng." },
};

const ENABLE_MULTIPLE_PRINCIPAL_TYPES = false;

export const CreateAssignmentDialog: React.FC<ICreateAssignmentDialogProps> = ({
  isOpen,
  editingAssignment,
  prefillPrincipalKey,
  prefillPermissionSetCode,
  permissionSets,
  userSuggestions,
  teamSuggestions,
  teamSuggestionState,
  onReloadTeamSuggestions,
  dataScopeCatalogProvider,
  isLoading,
  onDismiss,
  onSave,
}) => {
  const isEditing = Boolean(editingAssignment);
  const [principalType, setPrincipalType] = React.useState<PrincipalType>("User");
  const [principalKey, setPrincipalKey] = React.useState<string>("");
  const [selectedUsers, setSelectedUsers] = React.useState<IPrincipalSuggestion[]>([]);
  const [selectedSetKey, setSelectedSetKey] = React.useState<string | number>("");
  const [selectedScopeType, setSelectedScopeType] = React.useState<string>("All");
  const [selectedScopeOptions, setSelectedScopeOptions] = React.useState<IDataScopeCatalogOption[]>([]);
  const [dataScopeJson, setDataScopeJson] = React.useState<string>('{"scopeType":"All"}');
  const [isAdvancedJsonOpen, setIsAdvancedJsonOpen] = React.useState<boolean>(false);
  const [validationError, setValidationError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<{ principalKey?: string; selectedSetKey?: string }>({});
  const [isSuggestionsOpen, setIsSuggestionsOpen] = React.useState<boolean>(false);
  const [teamSearchText, setTeamSearchText] = React.useState<string>("");
  const [permissionSetSearchText, setPermissionSetSearchText] = React.useState<string>("");
  const [isEditingUser, setIsEditingUser] = React.useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);
  const [isConfirmingBulk, setIsConfirmingBulk] = React.useState<boolean>(false);

  const effectiveUserSuggestions = React.useMemo<IPrincipalSuggestion[]>(() => {
    return userSuggestions && userSuggestions.length > 0 ? userSuggestions : MOCK_USER_SUGGESTIONS;
  }, [userSuggestions]);

  const effectivePermissionSets = React.useMemo(() => {
    return permissionSets && permissionSets.length > 0 ? permissionSets : DEFAULT_PERMISSION_SETS;
  }, [permissionSets]);

  const teamOptions: IDropdownOption[] = React.useMemo(() => {
    return teamSuggestions.map((team) => {
      const displayText =
        team.name && team.name.trim() !== team.key.trim()
          ? `${team.name} (${team.key})`
          : team.key || team.name;

      return {
        key: team.key,
        text: displayText,
        data: team,
      };
    });
  }, [teamSuggestions]);

  const filteredTeamOptions: IDropdownOption[] = React.useMemo(() => {
    if (!teamSearchText.trim()) return teamOptions;
    const kw = teamSearchText.trim().toLowerCase();
    return teamOptions.filter(
      (opt) =>
        opt.text.toLowerCase().includes(kw) ||
        String(opt.key).toLowerCase().includes(kw)
    );
  }, [teamOptions, teamSearchText]);

  const selectedUser = React.useMemo<IPrincipalSuggestion | null>(() => {
    if (principalType !== "User" || !principalKey.trim()) return null;
    const keyLower = principalKey.trim().toLowerCase();
    const keyNorm = normalizeVietnameseText(principalKey);
    const found = effectiveUserSuggestions.find(
      (u: IPrincipalSuggestion) =>
        u.key.trim().toLowerCase() === keyLower ||
        normalizeVietnameseText(u.name) === keyNorm
    );
    if (found) return found;
    if (principalKey.trim().length > 3) {
      const email = principalKey.trim();
      return {
        name: email.includes("@") ? email.split("@")[0] : email,
        key: email,
        title: "",
        imageUrl: email.includes("@") ? `/_layouts/15/userphoto.aspx?size=M&accountname=${encodeURIComponent(email)}` : undefined,
      };
    }
    return null;
  }, [principalType, principalKey, effectiveUserSuggestions]);

  const selectedPrincipalKeys = React.useMemo<string[]>(() => {
    if (isEditing || principalType !== "User") {
      return principalKey.trim() ? [principalKey.trim()] : [];
    }
    const values = selectedUsers.map((user) => user.key.trim()).filter(Boolean);
    if (values.length === 0 && principalKey.trim()) values.push(principalKey.trim());
    return values.filter(
      (value, index) => values.findIndex((item) => item.toLowerCase() === value.toLowerCase()) === index,
    );
  }, [isEditing, principalKey, principalType, selectedUsers]);

  React.useEffect(() => {
    if (isOpen) {
      if (editingAssignment) {
        setPrincipalType(!ENABLE_MULTIPLE_PRINCIPAL_TYPES ? "User" : editingAssignment.principalType);
        setPrincipalKey(editingAssignment.principalKey);
        setSelectedUsers([]);
        setSelectedSetKey(
          editingAssignment.permissionSetCode || editingAssignment.permissionSetId
        );
        const rawJson = editingAssignment.dataScopeJson || '{"scopeType":"All"}';
        setDataScopeJson(rawJson);
        try {
          const parsed = JSON.parse(rawJson);
          if (parsed && typeof parsed.scopeType === "string") {
            setSelectedScopeType(parsed.scopeType);
            if (Array.isArray(parsed.keys)) {
              setSelectedScopeOptions(
                parsed.keys
                  .filter((k: unknown): k is string => typeof k === "string" && k.trim().length > 0)
                  .map((k: string) => ({ key: k.trim(), label: k.trim() }))
              );
            } else {
              setSelectedScopeOptions([]);
            }
          } else {
            setSelectedScopeType("All");
            setSelectedScopeOptions([]);
          }
        } catch (e) {
          console.warn("Lỗi parse DataScopeJson:", e);
          setSelectedScopeType("All");
          setSelectedScopeOptions([]);
        }
      } else {
        setPrincipalType("User");
        setPrincipalKey("");
        setSelectedUsers([]);
        const initialSets = effectivePermissionSets;
        setSelectedSetKey(initialSets.length > 0 ? initialSets[0].permissionSetCode || initialSets[0].id : "");
        setSelectedScopeType("All");
        setSelectedScopeOptions([]);
        setDataScopeJson('{"scopeType":"All"}');
      }
      setIsAdvancedJsonOpen(false);
      setValidationError(null);
      setFieldErrors({});
      setIsSuggestionsOpen(false);
      setTeamSearchText("");
      setPermissionSetSearchText("");
      setIsEditingUser(false);
      setIsConfirmingBulk(false);
    }
  }, [isOpen, editingAssignment, effectivePermissionSets]);

  const handleScopeTypeChange = (newType: string) => {
    setIsConfirmingBulk(false);
    setSelectedScopeType(newType);
    setSelectedScopeOptions([]);
    setDataScopeJson(JSON.stringify({ scopeType: newType }));
  };

  const handleCatalogSelectionChange = (options: IDataScopeCatalogOption[]) => {
    setIsConfirmingBulk(false);
    setSelectedScopeOptions(options);
    setDataScopeJson(JSON.stringify({
      scopeType: selectedScopeType,
      keys: options.map((option) => option.key),
    }));
  };

  const handleRawJsonChange = (newRawJson: string) => {
    setIsConfirmingBulk(false);
    setDataScopeJson(newRawJson);
    try {
      const parsed = JSON.parse(newRawJson);
      if (parsed && typeof parsed.scopeType === "string") {
        setSelectedScopeType(parsed.scopeType);
        if (Array.isArray(parsed.keys)) {
          setSelectedScopeOptions(
            parsed.keys
              .filter((key: unknown): key is string => typeof key === "string" && key.trim().length > 0)
              .map((key: string) => ({ key: key.trim(), label: key.trim() })),
          );
        } else {
          setSelectedScopeOptions([]);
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

  const filteredSetOptions: IDropdownOption[] = React.useMemo(() => {
    if (!permissionSetSearchText.trim()) return setOptions;
    const kw = permissionSetSearchText.trim().toLowerCase();
    return setOptions.filter((opt) => {
      const s = opt.data as PermissionSet | undefined;
      const code = (s?.permissionSetCode || String(opt.key)).toLowerCase();
      const title = (s?.title || "").toLowerCase();
      const description = (s?.description || "").toLowerCase();
      const text = (opt.text || "").toLowerCase();
      return code.includes(kw) || title.includes(kw) || description.includes(kw) || text.includes(kw);
    });
  }, [setOptions, permissionSetSearchText]);

  const renderPermissionSetOption = React.useCallback((option?: IDropdownOption): JSX.Element | null => {
    if (!option) return null;
    if (option.key === "__EMPTY__") {
      return (
        <div style={{ padding: "10px 12px", color: "#94a3b8", fontStyle: "italic", fontSize: "13px", textAlign: "center" }}>
          {option.text}
        </div>
      );
    }
    const s = option.data as PermissionSet | undefined;
    const code = s?.permissionSetCode || String(option.key);
    const title = s?.title && s.title !== code ? s.title : code;
    const description = s?.description || "";
    const isAdmin = String(code).includes("ADMIN") || String(code).includes("SYS");

    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "3px",
          padding: "6px 0",
          width: "100%",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span
            style={{
              fontSize: "11px",
              fontWeight: 700,
              fontFamily: "Consolas, Monaco, monospace",
              padding: "1px 7px",
              borderRadius: "4px",
              backgroundColor: isAdmin ? "#fef3c7" : "#eff6ff",
              color: isAdmin ? "#b45309" : "#0078d4",
              border: isAdmin ? "1px solid #fde68a" : "1px solid #bfdbfe",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
            }}
          >
            {isAdmin && <Icon iconName="ShieldSolid" style={{ fontSize: "10px" }} />}
            {code}
          </span>
          <span style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}>
            {title}
          </span>
        </div>
        {description && (
          <span
            style={{
              fontSize: "11px",
              color: "#64748b",
              lineHeight: "1.4",
              whiteSpace: "normal",
              wordBreak: "break-word",
            }}
          >
            {description}
          </span>
        )}
      </div>
    );
  }, []);

  const renderPermissionSetTitle = React.useCallback((options?: IDropdownOption[]): JSX.Element | null => {
    const option = options && options.length > 0 && options[0].key !== "__EMPTY__" ? options[0] : undefined;
    const fallbackSet = effectivePermissionSets.find(
      (s) => s.permissionSetCode === selectedSetKey || String(s.id) === String(selectedSetKey)
    );

    if (!option && !fallbackSet) return null;

    const s = (option?.data as PermissionSet | undefined) || fallbackSet;
    const code = s?.permissionSetCode || (option ? String(option.key) : String(selectedSetKey));
    const title = s?.title && s.title !== code ? s.title : (s?.description || option?.text || code);
    const isAdmin = String(code).includes("ADMIN") || String(code).includes("SYS");

    return (
      <div style={{ display: "flex", alignItems: "center", gap: "8px", overflow: "hidden", height: "100%", width: "100%" }}>
        <span
          style={{
            fontSize: "11px",
            fontWeight: 700,
            fontFamily: "Consolas, Monaco, monospace",
            padding: "2px 7px",
            borderRadius: "4px",
            backgroundColor: isAdmin ? "#fef3c7" : "#eff6ff",
            color: isAdmin ? "#b45309" : "#0078d4",
            border: isAdmin ? "1px solid #fde68a" : "1px solid #bfdbfe",
            flexShrink: 0,
            display: "inline-flex",
            alignItems: "center",
            alignSelf: "center",
            lineHeight: "1.2",
            height: "auto",
            maxHeight: "22px",
            gap: "3px",
            boxSizing: "border-box",
          }}
        >
          {isAdmin && <Icon iconName="ShieldSolid" style={{ fontSize: "9px", lineHeight: "1" }} />}
          {code}
        </span>
        <span
          style={{
            fontSize: "13px",
            fontWeight: 600,
            color: "#0f172a",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            lineHeight: "1.2",
            alignSelf: "center",
          }}
        >
          {title}
        </span>
      </div>
    );
  }, [effectivePermissionSets, selectedSetKey]);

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

  const suggestions = React.useMemo<IPrincipalSuggestion[]>(() => {
    const rawKw = principalKey.trim();
    let list: IPrincipalSuggestion[] = [];

    if (principalType === "User") {
      list = effectiveUserSuggestions;
    }

    if (!rawKw) return list;

    const kw = normalizeVietnameseText(rawKw);

    return list.filter((item) => {
      const nameNorm = normalizeVietnameseText(item.name);
      const keyNorm = normalizeVietnameseText(item.key);
      const titleNorm = normalizeVietnameseText(item.title);
      return (
        nameNorm.includes(kw) ||
        keyNorm.includes(kw) ||
        titleNorm.includes(kw)
      );
    });
  }, [principalType, principalKey, effectiveUserSuggestions]);

  const handleSave = async (): Promise<void> => {
    setValidationError(null);
    const errors: { principalKey?: string; selectedSetKey?: string } = {};

    if (principalType === "M365Group") {
      setValidationError("Nhóm M365 đang tạm hoãn triển khai.");
      return;
    }

    if (principalType === "SupportTeam" && !principalKey) {
      errors.principalKey = "Vui lòng chọn một Đội HTKT trong danh sách.";
    } else if (principalType === "User" && selectedPrincipalKeys.length === 0) {
      errors.principalKey = "Vui lòng chọn ít nhất một nhân sự.";
    } else if (principalType !== "User" && !principalKey.trim()) {
      errors.principalKey = "Vui lòng nhập mã định danh đối tượng.";
    }

    if (!selectedSetKey) {
      errors.selectedSetKey = "Vui lòng chọn Tập quyền / Vai trò hệ thống.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    const trimmedKey = principalKey.trim();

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
    if (!isEditing && !isConfirmingBulk) {
      setIsConfirmingBulk(true);
      return;
    }
    try {
      setIsSubmitting(true);
      let formattedScopeJson = JSON.stringify(validation.config);
      if (REQUIRES_KEYS.includes(validation.config.scopeType)) {
        const resolution = await dataScopeCatalogProvider.resolveKeys(
          validation.config.scopeType as KeyedDataScopeType,
          validation.config.keys || [],
        );
        if (resolution.unavailableKeys.length > 0) {
          setValidationError(`${resolution.unavailableKeys.join(", ")} không còn khả dụng.`);
          return;
        }
        formattedScopeJson = JSON.stringify({
          scopeType: validation.config.scopeType,
          keys: resolution.items.map((item) => item.key),
        });
      }

      const result = await onSave({
        id: editingAssignment?.id,
        principalKey: selectedPrincipalKeys[0] || trimmedKey,
        principalKeys: !isEditing && principalType === "User" ? selectedPrincipalKeys : undefined,
        principalType,
        permissionSetId: setId,
        permissionSetCode: setCode,
        dataScopeJson: formattedScopeJson,
      });

      if (result.success === true) {
        onDismiss();
      } else {
        setValidationError(result.message);
        setIsConfirmingBulk(false);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const isSaving = isLoading || isSubmitting;
  const isTeamSelectionBlocked =
    !isEditing && principalType === "SupportTeam" && teamSuggestionState === "loading";

  const modalFooter = (
    <Stack className="adm-data-scope-footer" horizontal horizontalAlign="end" tokens={{ childrenGap: 10 }}>
      <ModalButton
        variant="ghost"
        onClick={onDismiss}
        disabled={isSaving}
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
        loading={isSaving}
        disabled={isSaving || isTeamSelectionBlocked}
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
        {isEditing
          ? "Cập nhật"
          : isConfirmingBulk
            ? `Xác nhận gán (${selectedPrincipalKeys.length})`
            : selectedPrincipalKeys.length > 0
              ? `Gán quyền cho ${selectedPrincipalKeys.length} người`
              : "Gán quyền"}
      </ModalPrimaryButton>
    </Stack>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onDismiss}
      title={isEditing ? "Chỉnh sửa Gán Phân quyền" : "Tạo Gán phân quyền Mới"}
      headerIcon="Lock"
      size="medium"
      footer={modalFooter}
    >
      <Stack tokens={{ childrenGap: 14 }}>
        <Text style={{ fontSize: "13px", color: "#64748b", display: "block", marginBottom: "2px" }}>
          {isEditing
            ? "Cập nhật tập quyền và phạm vi dữ liệu của bản ghi."
            : "Chọn một hoặc nhiều nhân sự để áp dụng cùng tập quyền và phạm vi dữ liệu."}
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
              display: flex !important;
              flex-direction: row !important;
              justify-content: space-between !important;
              align-items: center !important;
              width: 100% !important;
              gap: 10px !important;
              margin-top: 12px !important;
            }
            .adm-data-scope-footer > * {
              flex: 1 !important;
              width: 100% !important;
              margin: 0 !important;
            }
            .adm-data-scope-footer button {
              width: 100% !important;
              white-space: nowrap !important;
              justify-content: center !important;
            }
            .adm-selected-user-card {
              align-items: flex-start !important;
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
          .adm-dropdown-callout .ms-Callout-main {
            border-radius: 8px !important;
            box-shadow: 0 10px 25px rgba(15, 23, 42, 0.18) !important;
            border: 1px solid #cbd5e1 !important;
            min-width: 380px !important;
          }
          .adm-dropdown-callout .ms-Dropdown-item,
          .adm-dropdown-callout .ms-Dropdown-option {
            height: auto !important;
            min-height: 48px !important;
            padding: 8px 12px !important;
            align-items: flex-start !important;
            border-bottom: 1px solid #f1f5f9 !important;
          }
          .adm-dropdown-callout .ms-Dropdown-optionText {
            width: 100% !important;
            white-space: normal !important;
            overflow: visible !important;
          }
          .adm-dropdown-callout .ms-Dropdown-item:hover,
          .adm-dropdown-callout .ms-Dropdown-option:hover {
            background-color: #f0f7ff !important;
          }
          .adm-dropdown-callout,
          .adm-dropdown-callout *,
          .adm-dropdown-callout [data-is-scrollable="true"],
          .adm-dropdown-callout .ms-Dropdown-items,
          .adm-user-suggestions-menu,
          .adm-user-suggestions-menu * {
            scrollbar-width: thin !important;
            scrollbar-color: #cbd5e1 transparent !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar,
          .adm-dropdown-callout *::-webkit-scrollbar,
          .adm-user-suggestions-menu::-webkit-scrollbar,
          .adm-user-suggestions-menu *::-webkit-scrollbar {
            width: 6px !important;
            height: 6px !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar-button,
          .adm-dropdown-callout *::-webkit-scrollbar-button,
          .adm-user-suggestions-menu::-webkit-scrollbar-button,
          .adm-user-suggestions-menu *::-webkit-scrollbar-button {
            display: none !important;
            height: 0 !important;
            width: 0 !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar-track,
          .adm-dropdown-callout *::-webkit-scrollbar-track,
          .adm-user-suggestions-menu::-webkit-scrollbar-track,
          .adm-user-suggestions-menu *::-webkit-scrollbar-track {
            background: transparent !important;
            border-radius: 4px !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar-thumb,
          .adm-dropdown-callout *::-webkit-scrollbar-thumb,
          .adm-user-suggestions-menu::-webkit-scrollbar-thumb,
          .adm-user-suggestions-menu *::-webkit-scrollbar-thumb {
            background: #cbd5e1 !important;
            border-radius: 4px !important;
            transition: background 0.2s ease !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar-thumb:hover,
          .adm-dropdown-callout *::-webkit-scrollbar-thumb:hover,
          .adm-user-suggestions-menu::-webkit-scrollbar-thumb:hover,
          .adm-user-suggestions-menu *::-webkit-scrollbar-thumb:hover {
            background: #0078d4 !important;
          }
        `}</style>

        {validationError && (
          <MessageBar messageBarType={MessageBarType.error} isMultiline={false}>
            {validationError}
          </MessageBar>
        )}

        {!isEditing && isConfirmingBulk && (
          <MessageBar messageBarType={MessageBarType.warning} isMultiline={false}>
            Xác nhận gán cùng vai trò và phạm vi dữ liệu cho {selectedPrincipalKeys.length} người.
          </MessageBar>
        )}

        {ENABLE_MULTIPLE_PRINCIPAL_TYPES && (
          <>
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
                      setSelectedUsers([]);
                      setIsSuggestionsOpen(false);
                      setIsConfirmingBulk(false);
                      setFieldErrors({});
                      setValidationError(null);
                      setTeamSearchText("");
                      setIsEditingUser(false);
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
          </>
        )}

        {principalType === "SupportTeam" ? (
          <Stack tokens={{ childrenGap: 8 }}>
            <Dropdown
              ariaLabel="Chọn Đội HTKT"
              calloutProps={{ className: "adm-dropdown-callout", calloutMaxHeight: 260, preventDismissOnScroll: true }}
              selectedKey={principalKey || undefined}
              options={filteredTeamOptions.length > 0 ? filteredTeamOptions : [{ key: "__EMPTY__", text: "Không tìm thấy Đội HTKT phù hợp", disabled: true }]}
              disabled={isLoading || teamSuggestionState !== "ready"}
              errorMessage={fieldErrors.principalKey}
              placeholder={
                teamSuggestionState === "loading"
                  ? "Đang tải danh sách Đội HTKT..."
                  : "-- Chọn Đội HTKT --"
              }
              onRenderList={(props, defaultRender) => (
                <div>
                  <div style={{ padding: "8px 10px", borderBottom: "1px solid #e2e8f0", backgroundColor: "#f8fafc" }}>
                    <SearchBox
                      placeholder="Tìm tên hoặc mã Đội HTKT..."
                      value={teamSearchText}
                      onChange={(_, val) => setTeamSearchText(val || "")}
                      onClear={() => setTeamSearchText("")}
                      styles={{
                        root: { height: "32px", borderRadius: "6px", backgroundColor: "#ffffff", borderColor: "#cbd5e1" },
                      }}
                    />
                  </div>
                  {defaultRender ? defaultRender(props) : null}
                </div>
              )}
              onChange={(_, option) => {
                if (!option || option.key === "__EMPTY__") return;
                setPrincipalKey(String(option.key));
                if (fieldErrors.principalKey) {
                  setFieldErrors((prev) => ({ ...prev, principalKey: undefined }));
                }
              }}
              onRenderLabel={() => (
                <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginBottom: "4px", display: "block" }}>
                  {ENABLE_MULTIPLE_PRINCIPAL_TYPES ? "2" : "1"}. Định danh đối tượng <span style={{ color: "#ef4444", fontWeight: 700 }}>*</span>
                </Text>
              )}
              styles={{
                title: {
                  height: "38px",
                  lineHeight: "36px",
                  borderRadius: "6px",
                  borderColor: fieldErrors.principalKey ? "#ef4444 !important" : "#cbd5e1",
                  backgroundColor: "#f8fafc",
                  fontSize: "13px",
                  color: "#0f172a",
                  transition: "all 0.15s ease-in-out",
                  selectors: {
                    ":hover": {
                      borderColor: fieldErrors.principalKey ? "#dc2626 !important" : "#94a3b8",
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
                errorMessage: {
                  color: "#ef4444",
                  fontSize: "12px",
                  fontWeight: 500,
                  marginTop: "4px",
                },
              }}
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
          <div style={{ position: "relative" }}>
            <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginBottom: "4px", display: "block" }}>
              {ENABLE_MULTIPLE_PRINCIPAL_TYPES ? "2" : "1"}. Định danh đối tượng <span style={{ color: "#ef4444", fontWeight: 700 }}>*</span>
            </Text>

            {!isEditing && selectedUsers.length > 0 && (
              <div
                role="list"
                aria-label={`Đã chọn ${selectedUsers.length} nhân sự`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                  marginBottom: "8px",
                  maxHeight: "190px",
                  overflowY: "auto",
                }}
              >
                {selectedUsers.map((user) => (
                  <div
                    key={user.key}
                    role="listitem"
                    className="adm-selected-user-card"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "10px",
                      padding: "7px 10px",
                      borderRadius: "8px",
                      border: "1px solid #bfdbfe",
                      backgroundColor: "#eff6ff",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "9px", minWidth: 0 }}>
                      <PrincipalAvatar name={user.name} userKey={user.key} imageUrl={user.imageUrl} size={28} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}>{user.name}</div>
                        <div style={{ fontSize: "11px", color: "#475569", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {user.key}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Bỏ chọn ${user.name}`}
                      title={`Bỏ chọn ${user.name}`}
                      onClick={() => {
                        setSelectedUsers((current) => current.filter(
                          (item) => item.key.trim().toLowerCase() !== user.key.trim().toLowerCase(),
                        ));
                        setIsConfirmingBulk(false);
                      }}
                      style={{
                        width: "28px",
                        height: "28px",
                        borderRadius: "6px",
                        border: "1px solid #cbd5e1",
                        backgroundColor: "#ffffff",
                        color: "#475569",
                        cursor: "pointer",
                        flexShrink: 0,
                      }}
                    >
                      <Icon iconName="Cancel" style={{ fontSize: "12px" }} />
                    </button>
                  </div>
                ))}
                <Text style={{ fontSize: "11px", color: "#475569" }}>
                  Đã chọn {selectedUsers.length} người. Có thể tiếp tục tìm và thêm nhân sự khác.
                </Text>
              </div>
            )}

            {isEditing && selectedUser && !isEditingUser ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: fieldErrors.principalKey ? "1px solid #ef4444" : "1px solid #bfdbfe",
                  backgroundColor: "#eff6ff",
                  transition: "all 0.15s ease-in-out",
                  minHeight: "48px",
                  boxSizing: "border-box",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                  <PrincipalAvatar
                    name={selectedUser.name}
                    userKey={selectedUser.key}
                    imageUrl={selectedUser.imageUrl}
                    size={34}
                  />
                  <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <span style={{ fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>
                        {selectedUser.name}
                      </span>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 600,
                          color: "#0078d4",
                          backgroundColor: "#dbeafe",
                          padding: "1px 6px",
                          borderRadius: "4px",
                          fontFamily: "Consolas, monospace",
                        }}
                      >
                        {selectedUser.key}
                      </span>
                    </div>
                    {selectedUser.title ? (
                      <span style={{ fontSize: "11px", color: "#64748b", marginTop: "1px" }}>
                        {selectedUser.title}
                      </span>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  title="Đổi nhân sự khác"
                  onClick={() => {
                    setPrincipalKey("");
                    setIsEditingUser(true);
                    setIsSuggestionsOpen(true);
                  }}
                  style={{
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#0078d4",
                    cursor: "pointer",
                    padding: "4px 10px",
                    borderRadius: "6px",
                    fontSize: "12px",
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: "4px",
                    flexShrink: 0,
                    transition: "all 0.15s ease-in-out",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = "#f0f7ff";
                    e.currentTarget.style.borderColor = "#0078d4";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = "#ffffff";
                    e.currentTarget.style.borderColor = "#cbd5e1";
                  }}
                >
                  <Icon iconName="Edit" style={{ fontSize: "12px" }} />
                  Đổi
                </button>
              </div>
            ) : (
              <TextField
                placeholder={placeholderText}
                value={principalKey}
                disabled={principalType === "M365Group"}
                errorMessage={fieldErrors.principalKey}
                onChange={(_, val) => {
                  setPrincipalKey(val || "");
                  setIsSuggestionsOpen(true);
                  setIsConfirmingBulk(false);
                  if (fieldErrors.principalKey) {
                    setFieldErrors((prev) => ({ ...prev, principalKey: undefined }));
                  }
                }}
                onFocus={() => setIsSuggestionsOpen(true)}
                onBlur={() => setTimeout(() => setIsSuggestionsOpen(false), 200)}
                styles={{
                  fieldGroup: {
                    height: "38px",
                    borderRadius: "6px",
                    borderColor: fieldErrors.principalKey ? "#ef4444 !important" : "#cbd5e1",
                    backgroundColor: "#f8fafc",
                    transition: "all 0.15s ease-in-out",
                    selectors: {
                      ":hover": {
                        borderColor: fieldErrors.principalKey ? "#dc2626 !important" : "#94a3b8",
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
                  errorMessage: {
                    color: "#ef4444",
                    fontSize: "12px",
                    fontWeight: 500,
                    marginTop: "4px",
                  },
                }}
              />
            )}

            {principalType === "User" && isSuggestionsOpen && (
              <div
                className="adm-user-suggestions-menu"
                role="listbox"
                aria-label="Danh sách nhân sự"
                style={{
                  position: "absolute",
                  top: "calc(100% + 4px)",
                  left: 0,
                  right: 0,
                  zIndex: 1000,
                  backgroundColor: "#ffffff",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  boxShadow: "0 8px 24px rgba(15, 23, 42, 0.14)",
                  maxHeight: "280px",
                  overflowY: "auto",
                  padding: "0",
                }}
              >
                {suggestions.length > 0 ? (
                  <>
                    <div
                      style={{
                        padding: "6px 12px",
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "#64748b",
                        backgroundColor: "#f8fafc",
                        borderBottom: "1px solid #e2e8f0",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        position: "sticky",
                        top: 0,
                        zIndex: 2,
                      }}
                    >
                      <span>Danh sách nhân sự ({suggestions.length})</span>
                      <span style={{ fontSize: "10.5px", color: "#94a3b8" }}>Cuộn để xem thêm</span>
                    </div>
                    {suggestions
                      .filter((item) => isEditing || !selectedUsers.some(
                        (selected) => selected.key.trim().toLowerCase() === item.key.trim().toLowerCase(),
                      ))
                      .map((item) => (
                      <button
                        type="button"
                        key={item.key}
                        role="option"
                        aria-label={`Chọn ${item.name}`}
                        aria-selected={false}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          if (isEditing) {
                            setPrincipalKey(item.key);
                            setIsEditingUser(false);
                            setIsSuggestionsOpen(false);
                          } else {
                            setSelectedUsers((current) => current.some(
                              (selected) => selected.key.trim().toLowerCase() === item.key.trim().toLowerCase(),
                            ) ? current : [...current, item]);
                            setPrincipalKey("");
                            setIsSuggestionsOpen(true);
                          }
                          setIsConfirmingBulk(false);
                          if (fieldErrors.principalKey) {
                            setFieldErrors((prev) => ({ ...prev, principalKey: undefined }));
                          }
                        }}
                        style={{
                          width: "100%",
                          padding: "8px 14px",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: "10px",
                          transition: "background 0.15s ease",
                          border: "none",
                          borderBottom: "1px solid #f1f5f9",
                          backgroundColor: "transparent",
                          textAlign: "left",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#f0f7ff")}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                      >
                        <PrincipalAvatar
                          name={item.name}
                          userKey={item.key}
                          imageUrl={item.imageUrl}
                          size={28}
                        />
                        <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, gap: "2px" }}>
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
                          {item.title ? (
                            <Text style={{ fontSize: "11px", color: "#64748b" }}>
                              {item.title}
                            </Text>
                          ) : null}
                        </div>
                      </button>
                    ))}
                  </>
                ) : principalKey.trim() ? (
                  <div style={{ padding: "14px 16px", color: "#64748b", fontSize: "12px", textAlign: "center" }}>
                    <div style={{ fontWeight: 600, color: "#334155" }}>Không tìm thấy nhân sự phù hợp trong danh mục TSS</div>
                    <div style={{ marginTop: "4px", color: "#0078d4", fontSize: "11.5px" }}>
                      Bạn vẫn có thể tiếp tục sử dụng email <strong>{principalKey}</strong> để gán quyền.
                    </div>
                    {!isEditing && (
                      <button
                        type="button"
                        aria-label={`Thêm ${principalKey.trim()}`}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          const key = principalKey.trim();
                          setSelectedUsers((current) => current.some(
                            (selected) => selected.key.trim().toLowerCase() === key.toLowerCase(),
                          ) ? current : [...current, {
                            name: key.includes("@") ? key.split("@")[0] : key,
                            key,
                            title: "",
                          }]);
                          setPrincipalKey("");
                          setIsSuggestionsOpen(false);
                          setIsConfirmingBulk(false);
                          if (fieldErrors.principalKey) {
                            setFieldErrors((previous) => ({ ...previous, principalKey: undefined }));
                          }
                        }}
                        style={{
                          marginTop: "10px",
                          minHeight: "32px",
                          padding: "0 12px",
                          borderRadius: "6px",
                          border: "1px solid #0078d4",
                          backgroundColor: "#ffffff",
                          color: "#0078d4",
                          fontWeight: 600,
                          cursor: "pointer",
                          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.12)",
                        }}
                      >
                        Thêm email này
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        )}

        <Dropdown
          calloutProps={{
            className: "adm-dropdown-callout",
            calloutMaxHeight: 280,
            preventDismissOnScroll: true,
            onDismiss: () => setPermissionSetSearchText(""),
          }}
          selectedKey={selectedSetKey}
          options={
            filteredSetOptions.length > 0
              ? filteredSetOptions
              : [{ key: "__EMPTY__", text: "Không tìm thấy Tập quyền phù hợp", disabled: true }]
          }
          errorMessage={fieldErrors.selectedSetKey}
          onRenderList={(props, defaultRender) => (
            <div>
              <div style={{ padding: "8px 10px", borderBottom: "1px solid #e2e8f0", backgroundColor: "#f8fafc", position: "sticky", top: 0, zIndex: 1 }}>
                <SearchBox
                  placeholder="Tìm mã, tên hoặc mô tả vai trò..."
                  value={permissionSetSearchText}
                  onChange={(_, val) => setPermissionSetSearchText(val || "")}
                  onClear={() => setPermissionSetSearchText("")}
                  underlined={false}
                  styles={{
                    root: { height: "32px", borderRadius: "6px", backgroundColor: "#ffffff", borderColor: "#cbd5e1" },
                  }}
                />
              </div>
              {defaultRender ? defaultRender(props) : null}
            </div>
          )}
          onRenderOption={renderPermissionSetOption}
          onRenderTitle={renderPermissionSetTitle}
          onChange={(_, option) => {
            if (option && option.key !== "__EMPTY__") {
              setSelectedSetKey(option.key);
              setPermissionSetSearchText("");
              setIsConfirmingBulk(false);
              if (fieldErrors.selectedSetKey) {
                setFieldErrors((prev) => ({ ...prev, selectedSetKey: undefined }));
              }
            }
          }}
          placeholder="-- Chọn tập quyền --"
          onRenderLabel={() => (
            <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginBottom: "4px", display: "block" }}>
              {ENABLE_MULTIPLE_PRINCIPAL_TYPES ? "3" : "2"}. Chọn Tập quyền / Vai trò hệ thống <span style={{ color: "#ef4444", fontWeight: 700 }}>*</span>
            </Text>
          )}
          styles={{
            title: {
              height: "38px",
              lineHeight: "36px",
              display: "flex",
              alignItems: "center",
              padding: "0 8px",
              borderRadius: "6px",
              borderColor: fieldErrors.selectedSetKey ? "#ef4444 !important" : "#cbd5e1",
              backgroundColor: "#f8fafc",
              fontSize: "13px",
              color: "#0f172a",
              transition: "all 0.15s ease-in-out",
              selectors: {
                ":hover": {
                  borderColor: fieldErrors.selectedSetKey ? "#dc2626 !important" : "#94a3b8",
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
            errorMessage: {
              color: "#ef4444",
              fontSize: "12px",
              fontWeight: 500,
              marginTop: "4px",
            },
          }}
        />

        <Stack tokens={{ childrenGap: 8 }}>
          <Text style={{ fontWeight: 600, fontSize: "13px", color: "#1e293b" }}>
            {ENABLE_MULTIPLE_PRINCIPAL_TYPES ? "4" : "3"}. Cấu hình phạm vi dữ liệu <span style={{ color: "#ef4444", fontWeight: 700 }}>*</span>
          </Text>
          <Text style={{ fontSize: "12px", color: "#64748b" }}>
            Chọn loại phạm vi truy cập dữ liệu áp dụng cho đối tượng được gán quyền:
          </Text>

          <Dropdown
            calloutProps={{ className: "adm-dropdown-callout", calloutMaxHeight: 220, preventDismissOnScroll: true }}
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
            <DataScopeCatalogPicker
              scopeType={selectedScopeType as KeyedDataScopeType}
              label={SCOPE_PICKER_COPY[selectedScopeType as KeyedDataScopeType].label}
              helperText={SCOPE_PICKER_COPY[selectedScopeType as KeyedDataScopeType].helperText}
              selectedOptions={selectedScopeOptions}
              provider={dataScopeCatalogProvider}
              disabled={isLoading}
              onSelectedOptionsChange={handleCatalogSelectionChange}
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
              {isAdvancedJsonOpen ? "Thu gọn JSON nâng cao" : "Cấu hình JSON nâng cao"}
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

