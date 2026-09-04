import * as React from "react";
import {
  DefaultButton,
  Icon,
  IconButton,
  type IButtonStyles,
  MessageBar,
  MessageBarType,
  Stack,
} from "@fluentui/react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { DataTable, PaginationControls, type Column } from "@core/ui";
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
  type EmployeeCapabilityRole,
  type IEmployeeCapabilityBatchDraft,
  type IEmployeeCapabilityDraft,
  type IEmployeeCapability,
} from "../../domain/models/EmployeeCapability";
import { EmployeeCapabilityService } from "../../services/EmployeeCapabilityService";
import { EmployeeCapabilityViewModel } from "../viewModels/EmployeeCapabilityViewModel";
import { EmployeeCapabilityFormDialog } from "./EmployeeCapabilityFormDialog";
import { EmployeeCapabilityFilters } from "./EmployeeCapabilityFilters";
import { AdmTabHeader } from "./AdmTabHeader";

export interface IEmployeeCapabilityManagementPanelProps {
  readonly service: EmployeeCapabilityService;
  readonly context?: WebPartContext;
  readonly mobileActionOwnerKey?: string;
}

interface IStatusConfirmation {
  readonly item: IEmployeeCapability;
  readonly nextIsActive: boolean;
}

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

const EMPLOYEE_CAPABILITY_PAGE_SIZE = 10;

const auditFields: Record<string, string> = {
  EmployeeId: "Nhân sự",
  SpecializationId: "Chuyên môn",
  CapabilityKey: "Mã định danh năng lực",
  Region: "Khu vực",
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

export const EmployeeCapabilityManagementPanel: React.FC<IEmployeeCapabilityManagementPanelProps> = ({
  service,
  context,
  mobileActionOwnerKey = "adm:capabilities",
}) => {
  const viewModel = React.useMemo(() => new EmployeeCapabilityViewModel(service), [service]);
  const [revision, setRevision] = React.useState(0);
  const [formItem, setFormItem] = React.useState<IEmployeeCapability>();
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [statusConfirmation, setStatusConfirmation] = React.useState<IStatusConfirmation>();
  const [mobileCurrentPage, setMobileCurrentPage] = React.useState(1);
  const [mobilePageSize, setMobilePageSize] = React.useState(EMPLOYEE_CAPABILITY_PAGE_SIZE);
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
  useRegisterMobileActions(mobileActionOwnerKey, mobileActions);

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
  const saveForm = React.useCallback(async (draft: IEmployeeCapabilityDraft): Promise<boolean> => {
    const saved = await viewModel.save(draft, formItem?.id);
    forceRender();
    return saved;
  }, [forceRender, formItem, viewModel]);
  const saveBatch = React.useCallback(async (draft: IEmployeeCapabilityBatchDraft): Promise<boolean> => {
    const saved = await viewModel.saveBatch(draft);
    forceRender();
    return saved;
  }, [forceRender, viewModel]);
  const retryRefresh = React.useCallback(async (): Promise<void> => {
    const request = viewModel.retryRefresh();
    forceRender();
    await request;
    forceRender();
  }, [forceRender, viewModel]);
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
    auditViewModel.versions = auditViewModel.versions.map((version) => ({
      ...version,
      changes: version.changes.filter((change) => change.fieldName !== "MaxSupportLevel"),
    }));
    forceRender();
  }, [auditViewModel, forceRender]);

  const records = viewModel.filteredCapabilities;
  const mobileTotalPages = Math.max(1, Math.ceil(records.length / mobilePageSize));
  const activeMobilePage = Math.min(mobileCurrentPage, mobileTotalPages);
  const mobileRecords = records.slice(
    (activeMobilePage - 1) * mobilePageSize,
    activeMobilePage * mobilePageSize,
  );

  React.useEffect(() => {
    if (mobileCurrentPage > mobileTotalPages) {
      setMobileCurrentPage(mobileTotalPages);
    }
  }, [mobileCurrentPage, mobileTotalPages]);

  const columns = React.useMemo<Column<IEmployeeCapability>[]>(() => [
    { id: "employee", title: "Nhân sự", width: "155px", wrapText: true, render: (item) => item.employeeTitle },
    { id: "domain", title: "Lĩnh vực", width: "125px", wrapText: true, render: (item) => item.domainTitle },
    { id: "specialization", title: "Chuyên môn", width: "175px", wrapText: true, render: (item) => <Stack tokens={{ childrenGap: 2 }}><span style={{ fontWeight: 600 }}>{item.specializationTitle}</span><span style={{ color: "#475569", fontSize: 12 }}>{item.specializationCode}</span></Stack> },
    { id: "region", title: "Khu vực", width: "104px", render: (item) => item.region },
    { id: "role", title: "Vai trò", width: "132px", wrapText: true, render: (item) => ROLE_LABELS[item.capabilityRole] },
    { id: "project", title: "Dự án", width: "175px", wrapText: true, render: projectLabel },
    { id: "effective", title: "Hiệu lực", width: "150px", wrapText: true, render: (item) => `${formatDate(item.effectiveFrom)} — ${formatDate(item.effectiveTo)}` },
    { id: "status", title: "Trạng thái", width: "150px", render: (item) => statusBadge(item.isActive) },
    {
      id: "actions", title: "Thao tác", width: isTabletOrSmaller ? "245px" : "280px",
      render: (item) => (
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
    viewModel.statusFilter !== "ALL"
  );

  const handleFiltersChanged = (): void => {
    setMobileCurrentPage(1);
    forceRender();
  };

  const handleResetFilters = () => {
    viewModel.setSearchQuery("");
    viewModel.setDomainFilterId(undefined);
    viewModel.setSpecializationFilterId(undefined);
    viewModel.setRegionFilter(undefined);
    viewModel.setRoleFilter(undefined);
    viewModel.setStatusFilter("ALL");
    handleFiltersChanged();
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

      {viewModel.refreshErrorMessage && (
        <MessageBar
          messageBarType={MessageBarType.warning}
          role="status"
          aria-live="polite"
        >
          <Stack horizontal wrap verticalAlign="center" tokens={{ childrenGap: 8 }}>
            <span>{viewModel.refreshErrorMessage}</span>
            <DefaultButton
              text="Thử tải lại"
              disabled={viewModel.isRefreshing}
              onClick={() => void retryRefresh()}
              styles={{ root: { minHeight: "44px" } }}
            />
          </Stack>
        </MessageBar>
      )}

      <EmployeeCapabilityFilters
        viewModel={viewModel}
        isMobile={isMobile}
        roleLabels={ROLE_LABELS}
        hasActiveFilters={hasActiveFilters}
        onFiltersChanged={handleFiltersChanged}
        onResetFilters={handleResetFilters}
      />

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
          {mobileRecords.map((item) => (
            <Stack key={item.id} data-testid="employee-capability-card" tokens={{ childrenGap: 9 }} style={{ padding: 14, border: "1px solid #dbe4ee", borderRadius: 8, background: "#fff" }}>
              <Stack horizontal horizontalAlign="space-between" tokens={{ childrenGap: 8 }}>
                <Stack tokens={{ childrenGap: 2 }} style={{ minWidth: 0 }}><span style={{ fontWeight: 700, color: "#0f172a" }}>{item.employeeTitle}</span><span style={{ color: "#1d4ed8", fontSize: 13 }}>{item.specializationCode}</span></Stack>
                {statusBadge(item.isActive)}
              </Stack>
              <span>Lĩnh vực: {item.domainTitle}</span>
              <span>Chuyên môn: {item.specializationTitle}</span>
              <span>Khu vực: {item.region}</span>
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
          <PaginationControls
            currentPage={activeMobilePage}
            totalPages={mobileTotalPages}
            pageSize={mobilePageSize}
            totalItems={records.length}
            pageSizeOptions={[5, 10, 20, 50]}
            onPageChange={setMobileCurrentPage}
            onPageSizeChange={(pageSize) => {
              setMobilePageSize(pageSize);
              setMobileCurrentPage(1);
            }}
            unit="mục"
          />
        </Stack>
      ) : (
        <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", overflow: "hidden" }}>
          <DataTable
            items={records as IEmployeeCapability[]}
            columns={columns}
            loading={viewModel.isLoading}
            scrollMode="page"
            showPagination
            pageSize={EMPLOYEE_CAPABILITY_PAGE_SIZE}
          />
        </div>
      )}

      {isFormOpen && <EmployeeCapabilityFormDialog isOpen snapshot={viewModel.snapshot} item={formItem} isSaving={viewModel.isSaving} errorMessage={viewModel.errorMessage} loadProjectOptions={loadProjectOptions} onDismiss={() => setIsFormOpen(false)} onSave={saveForm} onSaveBatch={saveBatch} />}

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
