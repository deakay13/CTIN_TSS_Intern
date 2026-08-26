import * as React from "react";
import {
  DefaultButton,
  DetailsList,
  Dropdown,
  Icon,
  IconButton,
  type IButtonStyles,
  type IColumn,
  type IDropdownOption,
  type IDropdownStyles,
  type ISearchBoxStyles,
  MessageBar,
  MessageBarType,
  SearchBox,
  SelectionMode,
  Stack,
} from "@fluentui/react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ConfirmDialog } from "@core/ui/fields";
import { PageState } from "@core/ui/page/PageState";
import { AuditHistoryPanel, AuditHistoryViewModel } from "@core/ui/AuditHistoryPanel";
import { AuditService } from "@core/audit/services/AuditService";
import { MockAuditRepository } from "@core/audit/repositories/mock/MockAuditRepository";
import { SharePointAuditRepository } from "@core/audit/repositories/sharepoint/SharePointAuditRepository";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

import {
  EMPLOYEE_CAPABILITY_LEVELS,
  EMPLOYEE_CAPABILITY_REGIONS,
  EMPLOYEE_CAPABILITY_ROLES,
  type EmployeeCapabilityLevel,
  type EmployeeCapabilityRegion,
  type EmployeeCapabilityRole,
  type IEmployeeCapability,
} from "../../domain/models/EmployeeCapability";
import { EmployeeCapabilityService } from "../../services/EmployeeCapabilityService";
import { EmployeeCapabilityViewModel, type EmployeeCapabilityStatusFilter } from "../viewModels/EmployeeCapabilityViewModel";
import { EmployeeCapabilityFormDialog } from "./EmployeeCapabilityFormDialog";
import { AdmTabHeader } from "./AdmTabHeader";

export interface IEmployeeCapabilityManagementPanelProps {
  readonly service: EmployeeCapabilityService;
  readonly context?: WebPartContext;
}

interface IStatusConfirmation {
  readonly item: IEmployeeCapability;
  readonly nextIsActive: boolean;
}

const STATUS_OPTIONS = [
  { key: "ALL", text: "Tất cả trạng thái" },
  { key: "Active", text: "Đang hoạt động" },
  { key: "Inactive", text: "Đã ngừng" },
];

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

const FILTER_CALLOUT_PROPS = {
  calloutMaxHeight: 260,
};

const dropdownStyles = (width: number | string, calloutMinWidth = 240): Partial<IDropdownStyles> => ({
  root: { width },
  title: {
    height: "36px",
    lineHeight: "34px",
    borderRadius: "8px",
    border: "1px solid #cbd5e1",
    backgroundColor: "#ffffff",
    fontSize: "13px",
    color: "#1e293b",
    boxShadow: "0 1px 2px 0 rgba(15, 23, 42, 0.04)",
    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
    selectors: {
      ":hover": { borderColor: "#0078d4", backgroundColor: "#f8fafc" },
      ":focus": { borderColor: "#0078d4", boxShadow: "0 0 0 3px rgba(0, 120, 212, 0.16)" },
    },
  },
  caretDownWrapper: { height: "34px", lineHeight: "34px", color: "#0078d4" },
  dropdownItemsWrapper: {
    maxHeight: 250,
    overflowY: "auto",
  },
  dropdownItem: {
    minHeight: 34,
    fontSize: "13px",
    selectors: {
      ":hover": { backgroundColor: "#f1f5f9" },
    },
  },
  dropdownItemSelected: {
    minHeight: 34,
    fontSize: "13px",
    backgroundColor: "#eff6ff",
    color: "#1d4ed8",
    fontWeight: 600,
    selectors: {
      ":hover": { backgroundColor: "#dbeafe" },
    },
  },
  dropdownOptionText: {
    fontSize: "13px",
    whiteSpace: "nowrap",
  },
  callout: {
    maxHeight: 260,
    minWidth: typeof width === "number" ? Math.max(width, calloutMinWidth) : calloutMinWidth,
    borderRadius: "8px",
    border: "1px solid #cbd5e1",
    boxShadow: "0 10px 25px rgba(15, 23, 42, 0.16)",
    overflow: "hidden",
  },
});

const ACTION_EDIT_BUTTON_STYLES: IButtonStyles = {
  root: {
    height: "30px",
    padding: "0 10px",
    fontSize: "12px",
    fontWeight: 600,
    color: "#0078d4",
    borderColor: "#93c5fd",
    borderRadius: "6px",
    backgroundColor: "#ffffff",
    boxShadow: "0 1px 2px rgba(0, 120, 212, 0.08)",
    transition: "all 0.15s ease-in-out",
    whiteSpace: "nowrap",
    minWidth: "auto",
    flexShrink: 0,
    selectors: {
      ":hover": {
        backgroundColor: "#eff6ff",
        borderColor: "#0078d4",
        color: "#1d4ed8",
        boxShadow: "0 2px 4px rgba(0, 120, 212, 0.18)",
      },
      ":active": {
        backgroundColor: "#dbeafe",
      },
    },
  },
  icon: {
    color: "#0078d4 !important",
    fontSize: "13px",
  },
};

const ACTION_DEACTIVATE_BUTTON_STYLES: IButtonStyles = {
  root: {
    height: "30px",
    padding: "0 10px",
    fontSize: "12px",
    fontWeight: 600,
    color: "#dc2626",
    borderColor: "#fca5a5",
    borderRadius: "6px",
    backgroundColor: "#ffffff",
    boxShadow: "0 1px 2px rgba(220, 38, 38, 0.08)",
    transition: "all 0.15s ease-in-out",
    whiteSpace: "nowrap",
    minWidth: "auto",
    flexShrink: 0,
    selectors: {
      ":hover": {
        backgroundColor: "#fef2f2",
        borderColor: "#dc2626",
        color: "#991b1b",
        boxShadow: "0 2px 4px rgba(220, 38, 38, 0.18)",
      },
      ":active": {
        backgroundColor: "#fee2e2",
      },
    },
  },
  icon: {
    color: "#dc2626 !important",
    fontSize: "13px",
  },
};

const ACTION_ACTIVATE_BUTTON_STYLES: IButtonStyles = {
  root: {
    height: "30px",
    padding: "0 10px",
    fontSize: "12px",
    fontWeight: 600,
    color: "#16a34a",
    borderColor: "#86efac",
    borderRadius: "6px",
    backgroundColor: "#ffffff",
    boxShadow: "0 1px 2px rgba(22, 163, 74, 0.08)",
    transition: "all 0.15s ease-in-out",
    whiteSpace: "nowrap",
    minWidth: "auto",
    flexShrink: 0,
    selectors: {
      ":hover": {
        backgroundColor: "#f0fdf4",
        borderColor: "#16a34a",
        color: "#15803d",
        boxShadow: "0 2px 4px rgba(22, 163, 74, 0.18)",
      },
      ":active": {
        backgroundColor: "#dcfce7",
      },
    },
  },
  icon: {
    color: "#16a34a !important",
    fontSize: "13px",
  },
};

const ACTION_HISTORY_BUTTON_STYLES = {
  root: {
    height: "30px",
    width: "30px",
    minWidth: "30px",
    borderRadius: "6px",
    border: "1px solid #cbd5e1",
    backgroundColor: "#ffffff",
    color: "#64748b",
    boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
    transition: "all 0.15s ease-in-out",
    selectors: {
      ":hover": {
        backgroundColor: "#f8fafc",
        borderColor: "#0078d4",
        color: "#0078d4",
        boxShadow: "0 2px 4px rgba(0, 120, 212, 0.15)",
      },
      ":active": {
        backgroundColor: "#eff6ff",
      },
    },
  },
  icon: {
    fontSize: "13px",
  },
};

const ROLE_LABELS: Record<EmployeeCapabilityRole, string> = {
  Engineer: "Kỹ sư",
  SeniorEngineer: "Kỹ sư cao cấp",
  Support: "Hỗ trợ",
  DomainLead: "Phụ trách lĩnh vực",
};

const auditFields: Record<string, string> = {
  EmployeeId: "Nhân sự",
  SpecializationId: "Chuyên môn",
  CapabilityKey: "Mã định danh năng lực",
  Region: "Khu vực",
  MaxSupportLevel: "Cấp hỗ trợ",
  CapabilityRole: "Vai trò",
  ProjectId: "Dự án",
  EffectiveFrom: "Ngày bắt đầu hiệu lực",
  EffectiveTo: "Ngày kết thúc hiệu lực",
  IsActive: "Trạng thái",
};

const statusBadge = (isActive: boolean): React.ReactElement => (
  <span
    aria-label={`Trạng thái: ${isActive ? "Đang hoạt động" : "Đã ngừng"}`}
    style={{
      display: "inline-flex", alignItems: "center", gap: 5, borderRadius: 999, padding: "3px 8px",
      fontSize: 12, fontWeight: 600, whiteSpace: "nowrap",
      border: `1px solid ${isActive ? "#9fd7aa" : "#cbd5e1"}`,
      background: isActive ? "#f0f9f2" : "#f8fafc", color: isActive ? "#107c41" : "#475569",
    }}
  >
    <Icon aria-hidden="true" iconName={isActive ? "CompletedSolid" : "Blocked2"} styles={{ root: { fontSize: 12 } }} />
    {isActive ? "Đang hoạt động" : "Đã ngừng"}
  </span>
);

const formatDate = (value?: string): string => value ? value.slice(0, 10).split("-").reverse().join("/") : "—";
const projectLabel = (item: IEmployeeCapability): string => item.projectCode && item.projectTitle
  ? `${item.projectCode} — ${item.projectTitle}`
  : "Áp dụng cho mọi dự án";

export const EmployeeCapabilityManagementPanel: React.FC<IEmployeeCapabilityManagementPanelProps> = ({ service, context }) => {
  const viewModel = React.useMemo(() => new EmployeeCapabilityViewModel(service), [service]);
  const [revision, setRevision] = React.useState(0);
  const [formItem, setFormItem] = React.useState<IEmployeeCapability>();
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [statusConfirmation, setStatusConfirmation] = React.useState<IStatusConfirmation>();
  const isMobile = useIsMobile();
  const isTabletOrSmaller = useIsMobile(1024);
  const forceRender = React.useCallback(() => setRevision((value) => value + 1), []);

  const auditRepository = React.useMemo(
    () => context ? new SharePointAuditRepository(context) : new MockAuditRepository(),
    [context],
  );
  const auditViewModel = React.useMemo(
    () => new AuditHistoryViewModel(new AuditService(auditRepository)),
    [auditRepository],
  );

  React.useEffect(() => {
    let current = true;
    void viewModel.load().then(() => { if (current) forceRender(); });
    return () => { current = false; };
  }, [forceRender, viewModel]);

  const openCreate = React.useCallback(() => {
    setFormItem(undefined);
    setIsFormOpen(true);
  }, []);
  const canShowCreateAction = !(
    (viewModel.isLoading || viewModel.errorMessage)
    && viewModel.snapshot.capabilities.length === 0
  );
  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [{
    id: "adm:capabilities:create",
    label: "Thêm năng lực",
    iconName: "Add",
    intent: "primary",
    visible: canShowCreateAction,
    onInvoke: openCreate,
    ariaLabel: "Thêm năng lực",
  }], [canShowCreateAction, openCreate]);
  useRegisterMobileActions("adm:capabilities", mobileActions);

  React.useEffect(() => {
    console.info("[ADM_CAPABILITIES_MOBILE_ACTIONS_REGISTERED]", JSON.stringify({
      event: "ADM_CAPABILITIES_MOBILE_ACTIONS_REGISTERED",
      timestamp: new Date().toISOString(),
      isMobile,
      viewportWidth: typeof window === "undefined" ? undefined : window.innerWidth,
      registeredActions: mobileActions.map((item) => ({ id: item.id, visible: item.visible !== false })),
      visibleActionCount: mobileActions.filter((item) => item.visible !== false).length,
    }));
  }, [isMobile, mobileActions]);

  const openEdit = React.useCallback((item: IEmployeeCapability) => {
    setFormItem(item);
    setIsFormOpen(true);
  }, []);
  const saveForm = React.useCallback(async (draft) => {
    const saved = await viewModel.save(draft, formItem?.id);
    forceRender();
    return saved;
  }, [forceRender, formItem, viewModel]);
  const loadProjectOptions = React.useCallback(
    (keyword: string, nextLink?: string) => viewModel.getProjectPage(keyword, nextLink),
    [viewModel],
  );
  const updateStatus = React.useCallback(async (confirmation: IStatusConfirmation): Promise<void> => {
    const saved = await viewModel.setActive(confirmation.item.id, confirmation.nextIsActive);
    forceRender();
    if (saved) setStatusConfirmation(undefined);
  }, [forceRender, viewModel]);
  const openAudit = React.useCallback(async (item: IEmployeeCapability): Promise<void> => {
    const request = auditViewModel.open("TSS_EmployeeCapabilities", item.id, item.employeeTitle, auditFields);
    forceRender();
    await request;
    forceRender();
  }, [auditViewModel, forceRender]);

  const records = viewModel.filteredCapabilities;
  const columns = React.useMemo<IColumn[]>(() => [
    { key: "employee", name: "Nhân sự", minWidth: 155, isResizable: true, onRender: (item: IEmployeeCapability) => item.employeeTitle },
    { key: "domain", name: "Lĩnh vực", minWidth: 125, isResizable: true, onRender: (item: IEmployeeCapability) => item.domainTitle },
    { key: "specialization", name: "Chuyên môn", minWidth: 160, isResizable: true, onRender: (item: IEmployeeCapability) => <Stack tokens={{ childrenGap: 2 }}><span style={{ fontWeight: 600 }}>{item.specializationTitle}</span><span style={{ color: "#475569", fontSize: 12 }}>{item.specializationCode}</span></Stack> },
    { key: "region", name: "Khu vực", minWidth: 104, onRender: (item: IEmployeeCapability) => item.region },
    { key: "level", name: "Cấp hỗ trợ", minWidth: 96, onRender: (item: IEmployeeCapability) => item.maxSupportLevel },
    { key: "role", name: "Vai trò", minWidth: 132, onRender: (item: IEmployeeCapability) => ROLE_LABELS[item.capabilityRole] },
    { key: "project", name: "Dự án", minWidth: 160, isResizable: true, onRender: projectLabel },
    { key: "effective", name: "Hiệu lực", minWidth: 134, onRender: (item: IEmployeeCapability) => `${formatDate(item.effectiveFrom)} — ${formatDate(item.effectiveTo)}` },
    { key: "status", name: "Trạng thái", minWidth: 132, onRender: (item: IEmployeeCapability) => statusBadge(item.isActive) },
    {
      key: "actions", name: "Thao tác", minWidth: isTabletOrSmaller ? 240 : 280, maxWidth: 320,
      onRender: (item: IEmployeeCapability) => (
        <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
          <DefaultButton text="Sửa" iconProps={{ iconName: "Edit" }} styles={ACTION_EDIT_BUTTON_STYLES} onClick={() => openEdit(item)} />
          <DefaultButton
            text={item.isActive ? "Ngừng hoạt động" : "Kích hoạt"}
            iconProps={{ iconName: item.isActive ? "Blocked2" : "CheckMark" }}
            styles={item.isActive ? ACTION_DEACTIVATE_BUTTON_STYLES : ACTION_ACTIVATE_BUTTON_STYLES}
            disabled={viewModel.changingStatusId === item.id}
            onClick={() => setStatusConfirmation({ item, nextIsActive: !item.isActive })}
          />
          <IconButton
            iconProps={{ iconName: "History" }}
            styles={ACTION_HISTORY_BUTTON_STYLES}
            title="Xem lịch sử"
            ariaLabel={`Xem lịch sử thay đổi ${item.employeeTitle}`}
            onClick={() => void openAudit(item)}
          />
        </Stack>
      ),
    },
  ], [isTabletOrSmaller, openAudit, openEdit, viewModel.changingStatusId]);

  if (viewModel.isLoading && viewModel.snapshot.capabilities.length === 0) {
    return <PageState kind="loading" message="Đang tải ma trận năng lực..." />;
  }
  if (viewModel.errorMessage && viewModel.snapshot.capabilities.length === 0) {
    return <PageState kind="error" message={viewModel.errorMessage} action={{ label: "Thử lại", onClick: () => { void viewModel.retry().then(forceRender); } }} />;
  }

  const hasActiveFilters = Boolean(
    viewModel.searchQuery.trim() ||
    viewModel.domainFilterId !== undefined ||
    viewModel.specializationFilterId !== undefined ||
    viewModel.regionFilter ||
    viewModel.roleFilter ||
    viewModel.levelFilter ||
    viewModel.statusFilter !== "ALL"
  );

  const handleResetFilters = () => {
    viewModel.setSearchQuery("");
    viewModel.setDomainFilterId(undefined);
    viewModel.setSpecializationFilterId(undefined);
    viewModel.setRegionFilter(undefined);
    viewModel.setRoleFilter(undefined);
    viewModel.setLevelFilter(undefined);
    viewModel.setStatusFilter("ALL");
    forceRender();
  };

  return (
    <Stack tokens={{ childrenGap: 16 }} data-revision={revision}>
      <AdmTabHeader
        title="Ma trận năng lực"
        subtitle="Quản lý năng lực hỗ trợ theo nhân sự, chuyên môn, khu vực và dự án."
        badgeText="Ma trận năng lực"
        iconName="PeopleAdd"
        actionText={isMobile ? undefined : "Thêm năng lực"}
        actionIconName="Add"
        onActionClick={openCreate}
      />

      {viewModel.errorMessage && (
        <MessageBar messageBarType={MessageBarType.error} role="alert" dismissButtonAriaLabel="Đóng thông báo lỗi" onDismiss={() => { viewModel.errorMessage = undefined; forceRender(); }}>
          {viewModel.errorMessage}
        </MessageBar>
      )}

      <Stack
        horizontal={!isMobile}
        wrap
        verticalAlign="center"
        tokens={{ childrenGap: 10 }}
        style={{ padding: "12px 16px", backgroundColor: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}
      >
        <div style={{ flex: isMobile ? undefined : "1 1 240px", width: isMobile ? "100%" : undefined }}>
          <SearchBox ariaLabel="Tìm kiếm ma trận năng lực" placeholder="Tìm theo nhân sự, mã hoặc dự án" value={viewModel.searchQuery} styles={SEARCH_BOX_STYLES} onChange={(_, value) => { viewModel.setSearchQuery(value || ""); forceRender(); }} />
        </div>
        <Dropdown
          ariaLabel="Lọc theo lĩnh vực"
          placeholder="Tất cả lĩnh vực"
          selectedKey={viewModel.domainFilterId}
          options={([{ key: "", text: "Tất cả lĩnh vực" } as IDropdownOption]).concat(viewModel.snapshot.domains.map((item) => ({ key: item.id, text: item.title })))}
          styles={dropdownStyles(isMobile ? "100%" : 175, 240)}
          calloutProps={FILTER_CALLOUT_PROPS}
          onChange={(_, option) => { viewModel.setDomainFilterId(option?.key === "" ? undefined : Number(option?.key)); forceRender(); }}
        />
        <Dropdown
          ariaLabel="Lọc theo chuyên môn"
          placeholder="Tất cả chuyên môn"
          selectedKey={viewModel.specializationFilterId}
          options={([{ key: "", text: "Tất cả chuyên môn" } as IDropdownOption]).concat(viewModel.snapshot.specializations.filter((item) => viewModel.domainFilterId === undefined || item.domainId === viewModel.domainFilterId).map((item) => ({ key: item.id, text: item.title })))}
          styles={dropdownStyles(isMobile ? "100%" : 190, 290)}
          calloutProps={FILTER_CALLOUT_PROPS}
          onChange={(_, option) => { viewModel.setSpecializationFilterId(option?.key === "" ? undefined : Number(option?.key)); forceRender(); }}
        />
        <Dropdown
          ariaLabel="Lọc theo khu vực"
          placeholder="Tất cả khu vực"
          selectedKey={viewModel.regionFilter}
          options={[{ key: "", text: "Tất cả khu vực" }].concat(EMPLOYEE_CAPABILITY_REGIONS.map((item) => ({ key: item, text: item })))}
          styles={dropdownStyles(isMobile ? "100%" : 145, 180)}
          calloutProps={FILTER_CALLOUT_PROPS}
          onChange={(_, option) => { viewModel.setRegionFilter(option?.key === "" ? undefined : option?.key as EmployeeCapabilityRegion); forceRender(); }}
        />
        <Dropdown
          ariaLabel="Lọc theo vai trò"
          placeholder="Tất cả vai trò"
          selectedKey={viewModel.roleFilter}
          options={[{ key: "", text: "Tất cả vai trò" }].concat(EMPLOYEE_CAPABILITY_ROLES.map((item) => ({ key: item, text: ROLE_LABELS[item] })))}
          styles={dropdownStyles(isMobile ? "100%" : 160, 200)}
          calloutProps={FILTER_CALLOUT_PROPS}
          onChange={(_, option) => { viewModel.setRoleFilter(option?.key === "" ? undefined : option?.key as EmployeeCapabilityRole); forceRender(); }}
        />
        <Dropdown
          ariaLabel="Lọc theo cấp hỗ trợ"
          placeholder="Tất cả cấp"
          selectedKey={viewModel.levelFilter}
          options={[{ key: "", text: "Tất cả cấp" }].concat(EMPLOYEE_CAPABILITY_LEVELS.map((item) => ({ key: item, text: item })))}
          styles={dropdownStyles(isMobile ? "100%" : 130, 150)}
          calloutProps={FILTER_CALLOUT_PROPS}
          onChange={(_, option) => { viewModel.setLevelFilter(option?.key === "" ? undefined : option?.key as EmployeeCapabilityLevel); forceRender(); }}
        />
        <Dropdown
          ariaLabel="Lọc theo trạng thái"
          selectedKey={viewModel.statusFilter}
          options={STATUS_OPTIONS}
          styles={dropdownStyles(isMobile ? "100%" : 165, 180)}
          calloutProps={FILTER_CALLOUT_PROPS}
          onChange={(_, option) => { viewModel.setStatusFilter((option?.key || "ALL") as EmployeeCapabilityStatusFilter); forceRender(); }}
        />
      </Stack>

      {records.length === 0 ? (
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
            textAlign: "center",
          }}
        >
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "50%",
              backgroundColor: "#eff6fc",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon iconName={hasActiveFilters ? "Search" : "PeopleAdd"} style={{ fontSize: "20px", color: "#0078d4" }} />
          </div>
          <span style={{ fontWeight: 600, fontSize: "15px", color: "#1e293b" }}>
            {hasActiveFilters ? "Không tìm thấy kết quả phù hợp" : "Chưa có năng lực nào"}
          </span>
          <span style={{ fontSize: "13px", color: "#64748b", maxWidth: "450px" }}>
            {hasActiveFilters
              ? "Không có dữ liệu năng lực nhân sự nào khớp với điều kiện tìm kiếm và bộ lọc đã chọn."
              : "Hệ thống chưa có bản ghi ma trận năng lực nào. Bạn có thể nhấn nút \"+ Thêm năng lực\" ở góc trên để bắt đầu."}
          </span>
          {hasActiveFilters && (
            <DefaultButton
              text="Xóa bộ lọc"
              iconProps={{ iconName: "ClearFilter" }}
              onClick={handleResetFilters}
              styles={{
                root: {
                  borderRadius: "6px",
                  height: "32px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#0078d4",
                  borderColor: "#93c5fd",
                  backgroundColor: "#ffffff",
                  marginTop: "4px",
                  selectors: {
                    ":hover": {
                      backgroundColor: "#eff6ff",
                      borderColor: "#0078d4",
                      color: "#1d4ed8",
                    },
                  },
                },
              }}
            />
          )}
        </Stack>
      ) : isMobile ? (
        <Stack tokens={{ childrenGap: 10 }}>
          {records.map((item) => (
            <Stack key={item.id} data-testid="employee-capability-card" tokens={{ childrenGap: 9 }} style={{ padding: 14, border: "1px solid #dbe4ee", borderRadius: 8, background: "#fff" }}>
              <Stack horizontal horizontalAlign="space-between" tokens={{ childrenGap: 8 }}>
                <Stack tokens={{ childrenGap: 2 }} style={{ minWidth: 0 }}><span style={{ fontWeight: 700, color: "#0f172a" }}>{item.employeeTitle}</span><span style={{ color: "#1d4ed8", fontSize: 13 }}>{item.specializationCode}</span></Stack>
                {statusBadge(item.isActive)}
              </Stack>
              <span>Lĩnh vực: {item.domainTitle}</span>
              <span>Chuyên môn: {item.specializationTitle}</span>
              <span>Khu vực: {item.region} · Cấp hỗ trợ: {item.maxSupportLevel}</span>
              <span>Vai trò: {ROLE_LABELS[item.capabilityRole]}</span>
              <span>Dự án: {projectLabel(item)}</span>
              <span>Hiệu lực: {formatDate(item.effectiveFrom)} — {formatDate(item.effectiveTo)}</span>
              <Stack horizontal wrap tokens={{ childrenGap: 8 }}>
                <DefaultButton
                  text="Sửa"
                  iconProps={{ iconName: "Edit" }}
                  styles={ACTION_EDIT_BUTTON_STYLES}
                  onClick={() => openEdit(item)}
                />
                <DefaultButton
                  text={item.isActive ? "Ngừng hoạt động" : "Kích hoạt"}
                  iconProps={{ iconName: item.isActive ? "Blocked2" : "CheckMark" }}
                  styles={item.isActive ? ACTION_DEACTIVATE_BUTTON_STYLES : ACTION_ACTIVATE_BUTTON_STYLES}
                  onClick={() => setStatusConfirmation({ item, nextIsActive: !item.isActive })}
                />
                <IconButton
                  iconProps={{ iconName: "History" }}
                  styles={ACTION_HISTORY_BUTTON_STYLES}
                  title="Xem lịch sử"
                  ariaLabel={`Xem lịch sử thay đổi ${item.employeeTitle}`}
                  onClick={() => void openAudit(item)}
                />
              </Stack>
            </Stack>
          ))}
        </Stack>
      ) : (
        <div style={{ overflowX: "auto", border: "1px solid #dbe4ee", borderRadius: 8 }}>
          <DetailsList items={records as IEmployeeCapability[]} columns={columns} selectionMode={SelectionMode.none} compact={isTabletOrSmaller} />
        </div>
      )}

      {isFormOpen && <EmployeeCapabilityFormDialog isOpen snapshot={viewModel.snapshot} item={formItem} isSaving={viewModel.isSaving} errorMessage={viewModel.errorMessage} loadProjectOptions={loadProjectOptions} onDismiss={() => setIsFormOpen(false)} onSave={saveForm} />}

      <ConfirmDialog
        open={!!statusConfirmation}
        title={statusConfirmation?.nextIsActive ? "Xác nhận kích hoạt" : "Xác nhận ngừng hoạt động"}
        subText={statusConfirmation?.nextIsActive
          ? `${statusConfirmation.item.employeeTitle} sẽ xuất hiện lại trong các lựa chọn mới.`
          : `${statusConfirmation?.item.employeeTitle || "Bản ghi"} sẽ không còn xuất hiện trong các lựa chọn mới.`}
        confirmLabel={statusConfirmation?.nextIsActive ? "Kích hoạt" : "Ngừng hoạt động"}
        cancelLabel="Hủy bỏ"
        confirmDisabled={viewModel.changingStatusId !== undefined}
        cancelDisabled={viewModel.changingStatusId !== undefined}
        isConfirmLoading={viewModel.changingStatusId !== undefined}
        onConfirm={() => { if (statusConfirmation) void updateStatus(statusConfirmation); }}
        onCancel={() => setStatusConfirmation(undefined)}
      />

      <AuditHistoryPanel state={auditViewModel} onDismiss={() => { auditViewModel.close(); forceRender(); }} />
    </Stack>
  );
};
