import * as React from "react";
import {
  Text,
  Stack,
  Icon,
  DefaultButton,
  PrimaryButton,
  Dropdown,
  IDropdownOption,
  IDropdownStyles,
  SearchBox,
  ISearchBoxStyles,
  Spinner,
  SpinnerSize,
  IButtonStyles,
} from "@fluentui/react";
import { DataTable, Column } from "@core/ui";
import { PermissionAssignment, PrincipalType } from "../../domain/models";
import { SYSTEM_ADMIN_SET_CODE } from "../../constants";
import { useIsMobile } from "@core/hooks";
import { Modal, ModalDangerButton, ModalPrimaryButton, ModalSecondaryButton } from "@core/ui/Modal";
import styles from "./PermissionAssignmentListTable.module.scss";

export interface IPermissionAssignmentListTableProps {
  assignments: PermissionAssignment[];
  isLoading: boolean;
  onDeactivate: (id: number | string) => Promise<{ success: boolean; message?: string }> | Promise<boolean>;
  onViewScope: (assignment: PermissionAssignment) => void;
  onEdit?: (assignment: PermissionAssignment) => void;
  onOpenCreateDialog?: () => void;
  onOpenCatalogModal?: () => void;
  onOpenPermissionPreview?: () => void;
  resolvePrincipalName?: (key: string, type: PrincipalType) => string | undefined;
}

const getScopePreviewButtonStyles = (height: number, fullWidth = false): IButtonStyles => ({
  root: {
    height,
    padding: "0 10px",
    fontSize: "12px",
    fontWeight: "600",
    borderRadius: "4px",
    color: "#005a9e",
    backgroundColor: "#ffffff",
    borderColor: "#0078d4",
    boxShadow: "0 1px 2px rgba(0, 120, 212, 0.18)",
    transition: "all 0.15s ease-in-out",
    ...(fullWidth ? { width: "100%", justifyContent: "center" } : {}),
  },
  icon: {
    color: "#0078d4",
  },
  rootHovered: {
    color: "#005a9e !important",
    backgroundColor: "#eff6ff !important",
    borderColor: "#0078d4 !important",
    boxShadow: "0 2px 5px rgba(0, 120, 212, 0.25)",
  },
  iconHovered: {
    color: "#005a9e !important",
  },
  rootPressed: {
    backgroundColor: "#dbeafe !important",
    borderColor: "#004578 !important",
    color: "#004578 !important",
  },
  iconPressed: {
    color: "#004578 !important",
  },
  rootFocused: {
    outline: "2px solid #005a9e",
    outlineOffset: "2px",
  },
});

const ALL_FILTER = "all";

const normalizeSearchText = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("vi")
    .replace(/đ/g, "d")
    .trim();

const SEARCH_BOX_STYLES: ISearchBoxStyles = {
  root: {
    borderRadius: "8px",
    border: "1px solid #cbd5e1",
    height: "36px",
    backgroundColor: "#ffffff",
    boxShadow: "0 1px 2px 0 rgba(15, 23, 42, 0.04)",
    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
    selectors: {
      ":hover": { borderColor: "#0078d4", boxShadow: "0 2px 4px -1px rgba(0, 120, 212, 0.1)" },
      ":focus-within": { borderColor: "#0078d4", boxShadow: "0 0 0 3px rgba(0, 120, 212, 0.16)" },
      "::after": { display: "none" },
    },
  },
  field: {
    fontSize: "13.5px",
    color: "#1e293b",
    selectors: { "::placeholder": { color: "#94a3b8", opacity: 1 } },
  },
  iconContainer: { color: "#0078d4", fontSize: "15px" },
  clearButton: {
    selectors: {
      ".ms-Button": { color: "#94a3b8" },
      ".ms-Button:hover": { color: "#e11d48", backgroundColor: "#ffe4e6", borderRadius: "4px" },
    },
  },
};

const statusOptions: IDropdownOption[] = [
  { key: ALL_FILTER, text: "Tất cả trạng thái" },
  { key: "active", text: "Hoạt động" },
  { key: "inactive", text: "Đã ngưng" },
];

export const PermissionAssignmentListTable: React.FC<IPermissionAssignmentListTableProps> = ({
  assignments,
  isLoading,
  onDeactivate,
  onViewScope,
  onEdit,
  onOpenCreateDialog,
  onOpenCatalogModal,
  onOpenPermissionPreview,
  resolvePrincipalName,
}) => {
  const isMobile = useIsMobile();
  const [deactivatingId, setDeactivatingId] = React.useState<number | string | null>(null);
  const [deactivateAlertMessage, setDeactivateAlertMessage] = React.useState<string | null>(null);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = React.useState("");
  const [selectedPermissionSet, setSelectedPermissionSet] = React.useState(ALL_FILTER);
  const [selectedStatus, setSelectedStatus] = React.useState(ALL_FILTER);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = React.useState(false);

  React.useEffect(() => {
    if (searchTerm === debouncedSearchTerm) {
      return undefined;
    }
    const timeoutId = setTimeout(() => setDebouncedSearchTerm(searchTerm), 300);
    return () => clearTimeout(timeoutId);
  }, [searchTerm, debouncedSearchTerm]);

  const permissionSetOptions = React.useMemo<IDropdownOption[]>(() => {
    const codes = Array.from(new Set(assignments.map((item) => item.permissionSetCode).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, "vi", { sensitivity: "base", numeric: true }),
    );
    return [
      { key: ALL_FILTER, text: "Tất cả tập quyền" },
      ...codes.map((code) => ({ key: code, text: code })),
    ];
  }, [assignments]);

  const filteredAssignments = React.useMemo(() => {
    const normalizedQuery = normalizeSearchText(debouncedSearchTerm);
    return assignments.filter((item) => {
      const resolvedName = resolvePrincipalName?.(item.principalKey, item.principalType) || "";
      const matchesSearch = !normalizedQuery || [resolvedName, item.principalKey, item.permissionSetCode]
        .some((value) => normalizeSearchText(value).includes(normalizedQuery));
      const matchesPermissionSet = selectedPermissionSet === ALL_FILTER || item.permissionSetCode === selectedPermissionSet;
      const matchesStatus = selectedStatus === ALL_FILTER
        || (selectedStatus === "active" ? item.isActive : !item.isActive);
      return matchesSearch && matchesPermissionSet && matchesStatus;
    });
  }, [assignments, debouncedSearchTerm, resolvePrincipalName, selectedPermissionSet, selectedStatus]);

  const activeFilterCount = [
    !!searchTerm.trim(),
    selectedPermissionSet !== ALL_FILTER,
    selectedStatus !== ALL_FILTER,
  ].filter(Boolean).length;
  const hasActiveFilters = activeFilterCount > 0;

  const clearFilters = (): void => {
    setSearchTerm("");
    setDebouncedSearchTerm("");
    setSelectedPermissionSet(ALL_FILTER);
    setSelectedStatus(ALL_FILTER);
  };

  const getPrincipalBadge = (type: PrincipalType) => {
    switch (type) {
      case "User":
        return {
          bg: "#eff6ff",
          color: "#1d4ed8",
          border: "#bfdbfe",
          icon: "Contact",
          label: "Cá nhân",
        };
      case "M365Group":
        return {
          bg: "#f3e8ff",
          color: "#6b21a8",
          border: "#e9d5ff",
          icon: "Group",
          label: "Nhóm M365",
        };
      case "SupportTeam":
        return {
          bg: "#ecfdf5",
          color: "#047857",
          border: "#a7f3d0",
          icon: "People",
          label: "Đội HTKT",
        };
      default:
        return {
          bg: "#f1f5f9",
          color: "#475569",
          border: "#cbd5e1",
          icon: "Permissions",
          label: type,
        };
    }
  };

  const columns: Column<PermissionAssignment>[] = [
    {
      id: "principalName",
      title: "Họ và tên nhân viên",
      width: "20%",
      render: (item: PermissionAssignment) => {
        const resolvedName = resolvePrincipalName ? resolvePrincipalName(item.principalKey, item.principalType) : undefined;
        return (
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
            <Icon iconName="ContactList" style={{ color: "#0078d4" }} />
            <Text style={{ fontWeight: 600, fontSize: "13px" }}>
              {resolvedName || <span style={{ color: "#94a3b8", fontStyle: "italic" }}>(Chưa phân giải)</span>}
            </Text>
          </Stack>
        );
      },
    },
    {
      id: "principalKey",
      title: "Email",
      width: "240px",
      render: (item: PermissionAssignment) => (
        <Text style={{ fontSize: "13px", color: "#334155", fontFamily: "monospace", whiteSpace: "nowrap" }}>
          {item.principalKey}
        </Text>
      ),
    },
    {
      id: "principalType",
      title: "Loại đối tượng",
      width: "150px",
      render: (item: PermissionAssignment) => {
        const badge = getPrincipalBadge(item.principalType);
        return (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              padding: "2px 8px",
              borderRadius: "12px",
              backgroundColor: badge.bg,
              color: badge.color,
              border: `1px solid ${badge.border}`,
              fontSize: "12px",
              fontWeight: 500,
              whiteSpace: "nowrap",
            }}
          >
            <Icon iconName={badge.icon} style={{ fontSize: "11px", flexShrink: 0 }} />
            {badge.label}
          </span>
        );
      },
    },
    {
      id: "permissionSetCode",
      title: "Tập quyền RBAC",
      width: "240px",
      render: (item: PermissionAssignment) => {
        const isSysAdmin = item.permissionSetCode === SYSTEM_ADMIN_SET_CODE;
        return (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              padding: "3px 10px",
              borderRadius: "6px",
              backgroundColor: isSysAdmin ? "#fef2f2" : "#f0f9ff",
              color: isSysAdmin ? "#991b1b" : "#0369a1",
              border: `1px solid ${isSysAdmin ? "#fecaca" : "#bae6fd"}`,
              fontSize: "12px",
              fontWeight: 600,
              whiteSpace: "nowrap",
              wordBreak: "keep-all",
            }}
          >
            <Icon iconName={isSysAdmin ? "LockSolid" : "Shield"} style={{ fontSize: "11px", flexShrink: 0 }} />
            <span>{item.permissionSetCode || "N/A"}</span>
          </span>
        );
      },
    },
    {
      id: "dataScopeJson",
      title: "Phạm vi Dữ liệu",
      width: "140px",
      render: (item: PermissionAssignment) => (
        <DefaultButton
          text="Xem phễu"
          iconProps={{ iconName: "Filter" }}
          ariaLabel={`Xem phễu lọc cho ${item.principalKey}`}
          onClick={() => onViewScope(item)}
          styles={getScopePreviewButtonStyles(30)}
        />
      ),
    },
    {
      id: "isActive",
      title: "Trạng thái",
      width: "130px",
      render: (item: PermissionAssignment) => (
        <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 6 }} style={{ whiteSpace: "nowrap" }}>
          <span
            style={{
              width: "8px",
              height: "8px",
              borderRadius: "50%",
              backgroundColor: item.isActive ? "#22c55e" : "#94a3b8",
              flexShrink: 0,
            }}
          />
          <Text style={{ fontSize: "12px", color: item.isActive ? "#166534" : "#475569", whiteSpace: "nowrap" }}>
            {item.isActive ? "Hoạt động" : "Đã ngưng"}
          </Text>
        </Stack>
      ),
    },
    {
      id: "actions",
      title: "Thao tác",
      width: "200px",
      sticky: "right",
      render: (item: PermissionAssignment) => (
        <Stack horizontal tokens={{ childrenGap: 8 }} verticalAlign="center" style={{ whiteSpace: "nowrap", flexWrap: "nowrap" }}>
          <DefaultButton
            text="Sửa"
            iconProps={{ iconName: "Edit" }}
            disabled={!item.isActive || isLoading}
            onClick={() => onEdit && onEdit(item)}
            styles={{
              root: {
                height: "30px",
                padding: "0 10px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#0078d4",
                backgroundColor: "#f0f7ff",
                borderColor: "#93c5fd",
                borderRadius: "4px",
                whiteSpace: "nowrap",
                minWidth: "auto",
                flexShrink: 0,
                transition: "all 0.15s ease-in-out",
              },
              icon: {
                color: "#0078d4",
              },
              rootHovered: {
                backgroundColor: "#dbeafe !important",
                borderColor: "#3b82f6 !important",
                color: "#1d4ed8 !important",
                boxShadow: "0 2px 4px rgba(37, 99, 235, 0.15)",
              },
              iconHovered: {
                color: "#1d4ed8 !important",
              },
              rootPressed: {
                backgroundColor: "#bfdbfe !important",
                borderColor: "#2563eb !important",
                color: "#1e40af !important",
              },
              iconPressed: {
                color: "#1e40af !important",
              },
              rootDisabled: {
                backgroundColor: "#f8fafc !important",
                borderColor: "#e2e8f0 !important",
                color: "#94a3b8 !important",
              },
              iconDisabled: {
                color: "#94a3b8 !important",
              },
              label: {
                whiteSpace: "nowrap",
              },
            }}
          />
          <DefaultButton
            text="Hủy gán"
            iconProps={{ iconName: "Delete" }}
            disabled={!item.isActive || isLoading}
            onClick={() => setDeactivatingId(item.id)}
            styles={{
              root: {
                height: "30px",
                padding: "0 10px",
                fontSize: "12px",
                fontWeight: 600,
                color: "#dc2626",
                backgroundColor: "#fef2f2",
                borderColor: "#fca5a5",
                borderRadius: "4px",
                whiteSpace: "nowrap",
                minWidth: "auto",
                flexShrink: 0,
                transition: "all 0.15s ease-in-out",
              },
              icon: {
                color: "#dc2626",
              },
              rootHovered: {
                backgroundColor: "#fee2e2 !important",
                borderColor: "#ef4444 !important",
                color: "#b91c1c !important",
                boxShadow: "0 2px 4px rgba(220, 38, 38, 0.15)",
              },
              iconHovered: {
                color: "#b91c1c !important",
              },
              rootPressed: {
                backgroundColor: "#fecaca !important",
                borderColor: "#dc2626 !important",
                color: "#991b1b !important",
              },
              iconPressed: {
                color: "#991b1b !important",
              },
              rootDisabled: {
                backgroundColor: "#f8fafc !important",
                borderColor: "#e2e8f0 !important",
                color: "#94a3b8 !important",
              },
              iconDisabled: {
                color: "#94a3b8 !important",
              },
              label: {
                whiteSpace: "nowrap",
              },
            }}
          />
        </Stack>
      ),
    },
  ];

  const handleConfirmDeactivate = async () => {
    if (deactivatingId !== null) {
      const targetId = deactivatingId;
      setDeactivatingId(null);
      const res = await onDeactivate(targetId);
      if (typeof res === "object" && res !== null && res.success === false) {
        setDeactivateAlertMessage(res.message || "Không thể hủy gán phân quyền.");
      } else if (res === false) {
        setDeactivateAlertMessage("Không thể hủy gán phân quyền.");
      }
    }
  };

  if (isLoading && assignments.length === 0) {
    return (
      <Stack verticalAlign="center" horizontalAlign="center" style={{ padding: "40px 0" }}>
        <Spinner size={SpinnerSize.large} label="Đang tải danh sách gán phân quyền..." />
      </Stack>
    );
  }

  if (assignments.length === 0) {
    return (
      <Stack
        verticalAlign="center"
        horizontalAlign="center"
        tokens={{ childrenGap: 12 }}
        style={{
          padding: "40px 20px",
          background: "linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)",
          borderRadius: "10px",
          border: "1px dashed #cbd5e1",
          margin: "8px 0",
        }}
      >
        <Icon iconName="Permissions" style={{ fontSize: 36, color: "#94a3b8" }} />
        <Text style={{ fontWeight: 600, fontSize: "15px", color: "#1e293b" }}>
          Chưa có bản ghi phân quyền nào
        </Text>
        <Text style={{ fontSize: "13px", color: "#64748b", maxWidth: "450px", textAlign: "center" }}>
          Hãy phân bổ tập quyền cho User, M365 Group hoặc Support Team để kích hoạt ma trận phân quyền hệ thống.
        </Text>

        {!isMobile && onOpenCreateDialog && (
          <PrimaryButton
            iconProps={{ iconName: "Add" }}
            text="Gán quyền Mới"
            onClick={onOpenCreateDialog}

            styles={{
              root: {
                borderRadius: "6px",
                height: "34px",
                fontSize: "12px",
                backgroundColor: "#0078d4",
                marginTop: "4px",
              },
            }}
          />
        )}
      </Stack>
    );
  }

  const filterDropdownStyles: Partial<IDropdownStyles> = {
    root: { width: "100%" },
    title: {
      height: "36px",
      lineHeight: "34px",
      borderRadius: "8px",
      borderColor: "#cbd5e1",
      fontSize: "13.5px",
      color: "#334155",
      backgroundColor: "#ffffff",
      boxShadow: "0 1px 2px 0 rgba(15, 23, 42, 0.04)",
    },
    dropdown: { height: "36px" },
    caretDown: { color: "#64748b", lineHeight: "34px" },
    caretDownWrapper: { height: "36px", lineHeight: "34px" },
  };

  const filterControls = (
    <div className={styles.filterFields}>
      <Dropdown
        ariaLabel="Lọc theo tập quyền"
        selectedKey={selectedPermissionSet}
        options={permissionSetOptions}
        onChange={(_, option) => setSelectedPermissionSet(String(option?.key || ALL_FILTER))}
        styles={filterDropdownStyles}
      />
      <Dropdown
        ariaLabel="Lọc theo trạng thái"
        selectedKey={selectedStatus}
        options={statusOptions}
        onChange={(_, option) => setSelectedStatus(String(option?.key || ALL_FILTER))}
        styles={filterDropdownStyles}
      />
    </div>
  );

  const toolbar = (
    <div className={styles.toolbar}>
      <div className={styles.searchField}>
        <SearchBox
          ariaLabel="Tìm kiếm phân quyền"
          placeholder="Tìm tên, email hoặc mã tập quyền..."
          value={searchTerm}
          styles={SEARCH_BOX_STYLES}
          onChange={(_, value) => setSearchTerm(value || "")}
          onClear={() => setSearchTerm("")}
        />
      </div>

      {isMobile && (
        <DefaultButton
          text={activeFilterCount > 0 ? `Bộ lọc (${activeFilterCount})` : "Bộ lọc"}
          iconProps={{ iconName: "Filter" }}
          ariaLabel={isMobileFilterOpen ? "Đóng bộ lọc phân quyền" : "Mở bộ lọc phân quyền"}
          onClick={() => setIsMobileFilterOpen((current) => !current)}
          styles={{
            root: {
              height: 44,
              borderRadius: "8px",
              fontWeight: 600,
              color: "#0078d4",
              borderColor: "#93c5fd",
              backgroundColor: "#f0f7ff",
              transition: "all 0.15s ease-in-out",
            },
            icon: {
              color: "#0078d4",
            },
            rootHovered: {
              backgroundColor: "#dbeafe !important",
              borderColor: "#3b82f6 !important",
              color: "#1d4ed8 !important",
            },
            iconHovered: {
              color: "#1d4ed8 !important",
            },
          }}
        />
      )}

      {(!isMobile || isMobileFilterOpen) && filterControls}

      <div className={styles.actionButtons}>
        {hasActiveFilters && (
          <DefaultButton
            text="Xóa bộ lọc"
            iconProps={{ iconName: "ClearFilter" }}
            onClick={clearFilters}
            styles={{
              root: {
                height: isMobile ? 44 : 36,
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#475569",
                borderColor: "#cbd5e1",
                backgroundColor: "#ffffff",
                transition: "all 0.15s ease-in-out",
              },
              icon: {
                color: "#64748b",
              },
              rootHovered: {
                backgroundColor: "#f1f5f9 !important",
                borderColor: "#94a3b8 !important",
                color: "#0f172a !important",
                boxShadow: "0 2px 4px rgba(15, 23, 42, 0.08)",
              },
              iconHovered: {
                color: "#0f172a !important",
              },
              rootPressed: {
                backgroundColor: "#e2e8f0 !important",
                borderColor: "#64748b !important",
                color: "#0f172a !important",
              },
              iconPressed: {
                color: "#0f172a !important",
              },
            }}
          />
        )}
        {onOpenPermissionPreview && (
          <DefaultButton
            text={isMobile ? "Xem trước quyền" : "Xem trước"}
            iconProps={{ iconName: "Permissions" }}
            ariaLabel="Xem trước ma trận phân quyền"
            onClick={onOpenPermissionPreview}
            styles={{
              root: {
                height: isMobile ? 44 : 36,
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#0078d4",
                borderColor: "#bfdbfe",
                backgroundColor: "#eff6ff",
                whiteSpace: "nowrap",
                boxShadow: "0 1px 2px 0 rgba(0, 120, 212, 0.08)",
                transition: "all 0.15s ease-in-out",
              },
              icon: {
                color: "#0078d4",
              },
              rootHovered: {
                backgroundColor: "#dbeafe !important",
                borderColor: "#60a5fa !important",
                color: "#005a9e !important",
                boxShadow: "0 2px 5px rgba(0, 120, 212, 0.18)",
              },
              iconHovered: {
                color: "#005a9e !important",
              },
              rootPressed: {
                backgroundColor: "#bfdbfe !important",
                borderColor: "#3b82f6 !important",
                color: "#004578 !important",
              },
              iconPressed: {
                color: "#004578 !important",
              },
            }}
          />
        )}
        {onOpenCatalogModal && (
          <DefaultButton
            text="Quản lý Tập quyền"
            iconProps={{ iconName: "Shield" }}
            ariaLabel="Quản lý danh mục tập quyền"
            onClick={onOpenCatalogModal}
            styles={{
              root: {
                height: isMobile ? 44 : 36,
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: 600,
                color: "#334155",
                borderColor: "#cbd5e1",
                backgroundColor: "#ffffff",
                whiteSpace: "nowrap",
                boxShadow: "0 1px 2px 0 rgba(15, 23, 42, 0.04)",
                transition: "all 0.15s ease-in-out",
              },
              icon: {
                color: "#475569",
              },
              rootHovered: {
                backgroundColor: "#eff6ff !important",
                borderColor: "#0078d4 !important",
                color: "#0078d4 !important",
                boxShadow: "0 2px 5px rgba(0, 120, 212, 0.14)",
              },
              iconHovered: {
                color: "#0078d4 !important",
              },
              rootPressed: {
                backgroundColor: "#dbeafe !important",
                borderColor: "#005a9e !important",
                color: "#005a9e !important",
              },
              iconPressed: {
                color: "#005a9e !important",
              },
            }}
          />
        )}
        {onOpenCreateDialog && (
          <PrimaryButton
            iconProps={{ iconName: "Add" }}
            text="Gán quyền mới"
            ariaLabel="Tạo bản ghi gán quyền mới"
            onClick={onOpenCreateDialog}
            styles={{
              root: {
                height: isMobile ? 44 : 36,
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: 600,
                backgroundColor: "#0078d4",
                whiteSpace: "nowrap",
                boxShadow: "0 1px 2px 0 rgba(0, 120, 212, 0.2)",
              },
            }}
          />
        )}
      </div>
    </div>
  );

  const noResultsState = (
    <Stack
      verticalAlign="center"
      horizontalAlign="center"
      tokens={{ childrenGap: 10 }}
      className={styles.noResults}
    >
      <Icon iconName="SearchIssue" style={{ fontSize: 32, color: "#94a3b8" }} />
      <Text style={{ fontWeight: 600, fontSize: "14px", color: "#1e293b" }}>
        Không tìm thấy bản ghi phù hợp
      </Text>
      <Text style={{ fontSize: "13px", color: "#64748b", textAlign: "center" }}>
        Hãy thử từ khóa khác hoặc xóa bớt điều kiện lọc.
      </Text>
      <DefaultButton
        text="Xóa bộ lọc"
        iconProps={{ iconName: "ClearFilter" }}
        onClick={clearFilters}
        styles={{
          root: {
            height: "36px",
            borderRadius: "8px",
            fontSize: "13px",
            fontWeight: 600,
            color: "#475569",
            borderColor: "#cbd5e1",
            backgroundColor: "#ffffff",
            transition: "all 0.15s ease-in-out",
          },
          icon: {
            color: "#64748b",
          },
          rootHovered: {
            backgroundColor: "#f1f5f9 !important",
            borderColor: "#94a3b8 !important",
            color: "#0f172a !important",
            boxShadow: "0 2px 4px rgba(15, 23, 42, 0.08)",
          },
          iconHovered: {
            color: "#0f172a !important",
          },
          rootPressed: {
            backgroundColor: "#e2e8f0 !important",
            borderColor: "#64748b !important",
            color: "#0f172a !important",
          },
          iconPressed: {
            color: "#0f172a !important",
          },
        }}
      />
    </Stack>
  );


  // Mobile view: Card stack layout
  if (isMobile) {
    return (
      <>
        {toolbar}
        {hasActiveFilters && (
          <Text className={styles.resultCount}>
            Hiển thị {filteredAssignments.length} / {assignments.length} bản ghi
          </Text>
        )}
        {filteredAssignments.length === 0 ? noResultsState : (
          <Stack tokens={{ childrenGap: 10 }} style={{ marginTop: 12 }}>
            {filteredAssignments.map((item) => {
              const badge = getPrincipalBadge(item.principalType);
              const isSysAdmin = item.permissionSetCode === SYSTEM_ADMIN_SET_CODE;
              return (
                <div
                  key={String(item.id)}
                  style={{
                    background: "#ffffff",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                    padding: "12px",
                    boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                  }}
                >
              <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
                <Stack>
                  <Text style={{ fontWeight: 600, fontSize: "13px" }}>
                    {resolvePrincipalName ? resolvePrincipalName(item.principalKey, item.principalType) || item.principalKey : item.principalKey}
                  </Text>
                  {resolvePrincipalName && resolvePrincipalName(item.principalKey, item.principalType) && (
                    <Text style={{ fontSize: "11px", color: "#64748b", fontFamily: "monospace" }}>
                      {item.principalKey}
                    </Text>
                  )}
                </Stack>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    padding: "2px 8px",
                    borderRadius: "12px",
                    backgroundColor: badge.bg,
                    color: badge.color,
                    fontSize: "11px",
                  }}
                >
                  <Icon iconName={badge.icon} /> {badge.label}
                </span>
              </Stack>

              <Stack horizontal horizontalAlign="space-between" verticalAlign="center" style={{ marginTop: 10 }}>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    padding: "2px 8px",
                    borderRadius: "6px",
                    backgroundColor: isSysAdmin ? "#fef2f2" : "#f0f9ff",
                    color: isSysAdmin ? "#991b1b" : "#0369a1",
                    fontSize: "12px",
                    fontWeight: 600,
                  }}
                >
                  {item.permissionSetCode}
                </span>
              </Stack>

              <Stack tokens={{ childrenGap: 8 }} style={{ marginTop: 12 }}>
                <DefaultButton
                  text="Xem phễu"
                  iconProps={{ iconName: "Filter" }}
                  ariaLabel={`Xem phễu lọc cho ${item.principalKey}`}
                  onClick={() => onViewScope(item)}
                  styles={getScopePreviewButtonStyles(44, true)}
                />
                <Stack horizontal tokens={{ childrenGap: 8 }}>
                  <DefaultButton
                    text="Sửa"
                    iconProps={{ iconName: "Edit" }}
                    disabled={!item.isActive || isLoading}
                    onClick={() => onEdit && onEdit(item)}
                    styles={{
                      root: {
                        height: "44px",
                        flex: 1,
                        fontSize: "12px",
                        fontWeight: 600,
                        color: "#0078d4",
                        backgroundColor: "#f0f7ff",
                        borderColor: "#93c5fd",
                        borderRadius: "6px",
                        transition: "all 0.15s ease-in-out",
                      },
                      icon: {
                        color: "#0078d4",
                      },
                      rootHovered: {
                        backgroundColor: "#dbeafe !important",
                        borderColor: "#3b82f6 !important",
                        color: "#1d4ed8 !important",
                      },
                      iconHovered: {
                        color: "#1d4ed8 !important",
                      },
                      rootPressed: {
                        backgroundColor: "#bfdbfe !important",
                        borderColor: "#2563eb !important",
                        color: "#1e40af !important",
                      },
                      iconPressed: {
                        color: "#1e40af !important",
                      },
                      rootDisabled: {
                        backgroundColor: "#f8fafc !important",
                        borderColor: "#e2e8f0 !important",
                        color: "#94a3b8 !important",
                      },
                      iconDisabled: {
                        color: "#94a3b8 !important",
                      },
                    }}
                  />
                  <DefaultButton
                    text="Hủy gán"
                    iconProps={{ iconName: "Delete" }}
                    disabled={!item.isActive || isLoading}
                    onClick={() => setDeactivatingId(item.id)}
                    styles={{
                      root: {
                        height: "44px",
                        flex: 1,
                        fontSize: "12px",
                        fontWeight: 600,
                        color: "#dc2626",
                        backgroundColor: "#fef2f2",
                        borderColor: "#fca5a5",
                        borderRadius: "6px",
                        transition: "all 0.15s ease-in-out",
                      },
                      icon: {
                        color: "#dc2626",
                      },
                      rootHovered: {
                        backgroundColor: "#fee2e2 !important",
                        borderColor: "#ef4444 !important",
                        color: "#b91c1c !important",
                      },
                      iconHovered: {
                        color: "#b91c1c !important",
                      },
                      rootPressed: {
                        backgroundColor: "#fecaca !important",
                        borderColor: "#dc2626 !important",
                        color: "#991b1b !important",
                      },
                      iconPressed: {
                        color: "#991b1b !important",
                      },
                      rootDisabled: {
                        backgroundColor: "#f8fafc !important",
                        borderColor: "#e2e8f0 !important",
                        color: "#94a3b8 !important",
                      },
                      iconDisabled: {
                        color: "#94a3b8 !important",
                      },
                    }}
                  />
                </Stack>
              </Stack>
                </div>
              );
            })}
          </Stack>
        )}
      </>
    );
  }

  return (
    <>
      {toolbar}
      {hasActiveFilters && (
        <Text className={styles.resultCount}>
          Hiển thị {filteredAssignments.length} / {assignments.length} bản ghi
        </Text>
      )}

      {filteredAssignments.length === 0 ? noResultsState : (
        <div style={{ marginTop: "12px", border: "1px solid #e2e8f0", borderRadius: "8px", overflow: "hidden" }}>
          <DataTable
            items={filteredAssignments}
            columns={columns}
            loading={isLoading}
            scrollMode="page"
            showPagination={true}
            pageSize={10}
          />
        </div>
      )}

      <Modal
        isOpen={deactivatingId !== null}
        onClose={() => setDeactivatingId(null)}
        title="Xác nhận Hủy gán phân quyền"
        headerIcon="Warning"
        size="small"
        footer={
          <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 10 }}>
            <ModalSecondaryButton onClick={() => setDeactivatingId(null)}>
              Quay lại
            </ModalSecondaryButton>
            <ModalDangerButton onClick={handleConfirmDeactivate}>
              Đồng ý Hủy gán
            </ModalDangerButton>
          </Stack>
        }
      >
        <Text style={{ fontSize: "13px", color: "#334155" }}>
          Bạn có chắc chắn muốn hủy kích hoạt bản ghi phân quyền này không? Hành động này có thể làm thay đổi ma trận hiệu lực của đối tượng.
        </Text>
      </Modal>

      <Modal
        isOpen={deactivateAlertMessage !== null}
        onClose={() => setDeactivateAlertMessage(null)}
        title="Không thể Hủy gán phân quyền"
        headerIcon="ErrorBadge"
        size="small"
        footer={
          <Stack horizontal horizontalAlign="end">
            <ModalPrimaryButton onClick={() => setDeactivateAlertMessage(null)}>
              Đã hiểu
            </ModalPrimaryButton>
          </Stack>
        }
      >
        <Text style={{ fontSize: "13px", color: "#334155" }}>
          {deactivateAlertMessage}
        </Text>
      </Modal>
    </>
  );
};
