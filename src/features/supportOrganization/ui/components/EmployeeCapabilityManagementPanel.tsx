import * as React from "react";
import {
  DefaultButton,
  Icon,
  IconButton,
  type IButtonStyles,
  MessageBar,
  MessageBarType,
  PrimaryButton,
  Stack,
} from "@fluentui/react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { DataTable, PaginationControls, type Column } from "@core/ui";
import { ConfirmDialog } from "@core/ui/fields";
import { PageState } from "@core/ui/page/PageState";
import { useToast } from "@core/ui/Toast";
import { AuditHistoryViewModel } from "@core/ui/AuditHistoryPanel";
import { EmployeeCapabilityHistoryPanel } from "./EmployeeCapabilityHistoryPanel";
import { formatDisplayDate } from "../helpers/capabilityDateHelpers";
import { AuditService } from "@core/audit/services/AuditService";
import { MockAuditRepository } from "@core/audit/repositories/mock/MockAuditRepository";
import { SharePointAuditRepository } from "@core/audit/repositories/sharepoint/SharePointAuditRepository";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";
import { saveAs } from "file-saver";

import {
  type IEmployeeCapabilityBatchDraft,
  type IEmployeeCapabilityDraft,
  type IEmployeeCapability,
} from "../../domain/models/EmployeeCapability";
import { EmployeeCapabilityService } from "../../services/EmployeeCapabilityService";
import { EmployeeCapabilityExcelService } from "../../services/EmployeeCapabilityExcelService";
import { EmployeeCapabilityViewModel } from "../viewModels/EmployeeCapabilityViewModel";
import { EmployeeCapabilityFormDialog } from "./EmployeeCapabilityFormDialog";
import { EmployeeCapabilityFilters } from "./EmployeeCapabilityFilters";
import { EmployeeCapabilityImportDialog } from "./EmployeeCapabilityImportDialog";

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
    borderColor: "#0078d4",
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
        borderColor: "#106ebe",
        color: "#106ebe",
        boxShadow: "0 2px 4px rgba(0, 120, 212, 0.18)",
      },
      ":active": {
        backgroundColor: "#dbeafe",
      },
    },
  },
  rootHovered: {
    backgroundColor: "#eff6ff",
    borderColor: "#106ebe",
    color: "#106ebe",
    boxShadow: "0 2px 4px rgba(0, 120, 212, 0.18)",
  },
  rootPressed: {
    backgroundColor: "#dbeafe",
    borderColor: "#005a9e",
    color: "#005a9e",
  },
  labelHovered: {
    color: "#106ebe",
  },
  icon: {
    color: "#0078d4 !important",
    fontSize: "13px",
  },
  iconHovered: {
    color: "#106ebe !important",
  },
};

const ACTION_DEACTIVATE_BUTTON_STYLES: IButtonStyles = {
  root: {
    height: "30px",
    padding: "0 10px",
    fontSize: "12px",
    fontWeight: 600,
    color: "#ffffff",
    borderColor: "#e11d48",
    borderRadius: "6px",
    backgroundColor: "#e11d48",
    boxShadow: "0 2px 4px rgba(225, 29, 72, 0.2)",
    transition: "all 0.15s ease-in-out",
    whiteSpace: "nowrap",
    minWidth: "auto",
    flexShrink: 0,
    selectors: {
      ":active": {
        backgroundColor: "#9f1239",
      },
    },
  },
  rootHovered: {
    backgroundColor: "#be123c",
    borderColor: "#be123c",
    color: "#ffffff",
    boxShadow: "0 4px 6px rgba(225, 29, 72, 0.3)",
  },
  rootDisabled: {
    backgroundColor: "#e11d48 !important",
    borderColor: "#e11d48 !important",
    color: "#ffffff !important",
    opacity: 0.75,
  },
  icon: {
    color: "#ffffff !important",
    fontSize: "13px",
  },
  iconDisabled: {
    color: "#ffffff !important",
  },
};

const ACTION_ACTIVATE_BUTTON_STYLES: IButtonStyles = {
  root: {
    height: "30px",
    padding: "0 10px",
    fontSize: "12px",
    fontWeight: 600,
    color: "#ffffff",
    borderColor: "#0078d4",
    borderRadius: "6px",
    backgroundColor: "#0078d4",
    boxShadow: "0 2px 4px rgba(0, 120, 212, 0.2)",
    transition: "all 0.15s ease-in-out",
    whiteSpace: "nowrap",
    minWidth: "auto",
    flexShrink: 0,
    selectors: {
      ":active": {
        backgroundColor: "#005a9e",
      },
    },
  },
  rootHovered: {
    backgroundColor: "#106ebe",
    borderColor: "#106ebe",
    color: "#ffffff",
    boxShadow: "0 4px 6px rgba(0, 120, 212, 0.3)",
  },
  rootDisabled: {
    backgroundColor: "#0078d4 !important",
    borderColor: "#0078d4 !important",
    color: "#ffffff !important",
    opacity: 0.75,
  },
  icon: {
    color: "#ffffff !important",
    fontSize: "13px",
  },
  iconDisabled: {
    color: "#ffffff !important",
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

const MOBILE_ACTION_EDIT_BUTTON_STYLES: IButtonStyles = {
  ...ACTION_EDIT_BUTTON_STYLES,
  root: [
    ACTION_EDIT_BUTTON_STYLES.root,
    {
      height: "44px",
      minHeight: "44px",
    },
  ],
};

const MOBILE_ACTION_ACTIVATE_BUTTON_STYLES: IButtonStyles = {
  ...ACTION_ACTIVATE_BUTTON_STYLES,
  root: [
    ACTION_ACTIVATE_BUTTON_STYLES.root,
    {
      height: "44px",
      minHeight: "44px",
    },
  ],
};

const MOBILE_ACTION_DEACTIVATE_BUTTON_STYLES: IButtonStyles = {
  ...ACTION_DEACTIVATE_BUTTON_STYLES,
  root: [
    ACTION_DEACTIVATE_BUTTON_STYLES.root,
    {
      height: "44px",
      minHeight: "44px",
    },
  ],
};

const MOBILE_ACTION_HISTORY_BUTTON_STYLES = {
  ...ACTION_HISTORY_BUTTON_STYLES,
  root: {
    ...ACTION_HISTORY_BUTTON_STYLES.root,
    height: "44px",
    minHeight: "44px",
    width: "44px",
    minWidth: "44px",
  },
  icon: {
    fontSize: "16px",
  },
};

const EMPLOYEE_CAPABILITY_PAGE_SIZE = 10;

const excelActionStyles = (isMobile: boolean, isPrimary = false): IButtonStyles => ({
  root: {
    width: isMobile ? "100%" : "auto",
    minHeight: isMobile ? "44px" : "36px",
    height: isMobile ? "44px" : "36px",
    borderRadius: "8px",
    borderColor: "#107c41",
    backgroundColor: isPrimary ? "#107c41" : "#ffffff",
    color: isPrimary ? "#ffffff" : "#107c41",
    boxShadow: isPrimary ? "0 2px 4px rgba(16, 124, 65, 0.2)" : "0 1px 2px rgba(16, 124, 65, 0.08)",
    transition: "all 0.15s ease-in-out",
    selectors: {
      ":focus": { boxShadow: isPrimary ? "0 0 0 3px rgba(16, 124, 65, 0.35)" : "0 0 0 3px rgba(16, 124, 65, 0.25)" },
    },
  },
  rootHovered: {
    backgroundColor: isPrimary ? "#0b6a37" : "#f0fdf4",
    borderColor: isPrimary ? "#0b6a37" : "#0b6a37",
    color: isPrimary ? "#ffffff" : "#0b6a37",
    boxShadow: isPrimary ? "0 4px 8px rgba(16, 124, 65, 0.3)" : "0 2px 5px rgba(16, 124, 65, 0.15)",
  },
  rootPressed: {
    backgroundColor: isPrimary ? "#084e28" : "#dcfce7",
    borderColor: isPrimary ? "#084e28" : "#084e28",
    color: isPrimary ? "#ffffff" : "#084e28",
  },
  rootFocused: {
    borderColor: isPrimary ? "#084e28" : "#0b6a37",
    backgroundColor: isPrimary ? "#0b6a37" : "#ffffff",
    color: isPrimary ? "#ffffff" : "#0b6a37",
    boxShadow: isPrimary ? "0 0 0 3px rgba(16, 124, 65, 0.35)" : "0 0 0 3px rgba(16, 124, 65, 0.25)",
  },
  rootDisabled: {
    backgroundColor: isPrimary ? "#107c41 !important" : "#f8fafc !important",
    borderColor: isPrimary ? "#107c41 !important" : "#cbd5e1 !important",
    color: isPrimary ? "#ffffff !important" : "#94a3b8 !important",
    opacity: isPrimary ? 0.65 : 1,
  },
  label: {
    fontSize: "13px",
    fontWeight: 600,
    color: isPrimary ? "#ffffff" : "#107c41",
  },
  labelHovered: {
    color: isPrimary ? "#ffffff" : "#0b6a37",
  },
  labelDisabled: {
    color: isPrimary ? "#ffffff !important" : "#94a3b8 !important",
  },
  icon: {
    color: isPrimary ? "#ffffff" : "#107c41",
    fontSize: "14px",
  },
  iconHovered: {
    color: isPrimary ? "#ffffff" : "#0b6a37",
  },
  iconPressed: {
    color: isPrimary ? "#ffffff" : "#084e28",
  },
  iconDisabled: {
    color: isPrimary ? "#ffffff !important" : "#94a3b8 !important",
  },
});

const auditFields: Record<string, string> = {
  EmployeeId: "Nhân sự",
  SpecializationId: "Chuyên môn",
  DomainId: "Lĩnh vực",
  TechnologyId: "Công nghệ",
  CapabilityKey: "Mã định danh năng lực",
  Region: "Khu vực",
  EffectiveFrom: "Ngày bắt đầu hiệu lực",
  EffectiveTo: "Ngày kết thúc hiệu lực",
  IsActive: "Trạng thái",
};

const statusBadge = (isActive: boolean): React.ReactElement => (
  <span
    aria-label={`Trạng thái: ${isActive ? "Hoạt động" : "Ngừng hoạt động"}`}
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      padding: "3px 10px",
      borderRadius: "12px",
      fontSize: "12px",
      fontWeight: 600,
      backgroundColor: isActive ? "#f0fdf4" : "#fff1f2",
      color: isActive ? "#15803d" : "#be123c",
      border: `1px solid ${isActive ? "#bbf7d0" : "#fecdd3"}`,
      whiteSpace: "nowrap",
    }}
  >
    <span
      style={{
        width: "6px",
        height: "6px",
        borderRadius: "50%",
        backgroundColor: isActive ? "#22c55e" : "#f43f5e",
      }}
    />
    {isActive ? "Hoạt động" : "Ngừng hoạt động"}
  </span>
);

const formatDate = (value?: string): string => formatDisplayDate(value);
const hiddenCapabilityAuditFields = ["CapabilityRole", "ProjectId"];

export const EmployeeCapabilityManagementPanel: React.FC<IEmployeeCapabilityManagementPanelProps> = ({
  service,
  context,
  mobileActionOwnerKey = "adm:capabilities",
}) => {
  const toast = useToast();
  const viewModel = React.useMemo(() => new EmployeeCapabilityViewModel(service), [service]);
  const [revision, setRevision] = React.useState(0);
  const [formItem, setFormItem] = React.useState<IEmployeeCapability>();
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [isImportOpen, setIsImportOpen] = React.useState(false);
  const [importSuccessMessage, setImportSuccessMessage] = React.useState<string>();
  const [isDownloadingTemplate, setIsDownloadingTemplate] = React.useState(false);
  const [statusConfirmation, setStatusConfirmation] = React.useState<IStatusConfirmation>();
  const [mobileCurrentPage, setMobileCurrentPage] = React.useState(1);

  React.useEffect(() => {
    if (viewModel.errorMessage && viewModel.snapshot.capabilities.length > 0) {
      toast.error(viewModel.errorMessage, { title: "Thao tác năng lực thất bại" });
    }
  }, [revision, toast, viewModel]);

  React.useEffect(() => {
    if (importSuccessMessage) toast.success(importSuccessMessage, { title: "Import hoàn tất" });
  }, [importSuccessMessage, toast]);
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
    if (viewModel.isSaving) return false;
    const request = viewModel.save(draft, formItem?.id);
    forceRender();
    const saved = await request;
    forceRender();
    return saved;
  }, [forceRender, formItem, viewModel]);
  const saveBatch = React.useCallback(async (draft: IEmployeeCapabilityBatchDraft): Promise<boolean> => {
    if (viewModel.isSaving) return false;
    const request = viewModel.saveBatch(draft);
    forceRender();
    const saved = await request;
    forceRender();
    return saved;
  }, [forceRender, viewModel]);
  const importMany = React.useCallback(async (drafts: readonly IEmployeeCapabilityDraft[]): Promise<number | undefined> => {
    if (viewModel.isSaving) return undefined;
    const request = viewModel.importMany(drafts);
    forceRender();
    const count = await request;
    forceRender();
    return count;
  }, [forceRender, viewModel]);
  const downloadTemplate = React.useCallback(async (): Promise<void> => {
    if (isDownloadingTemplate) return;
    setIsDownloadingTemplate(true);
    try {
      const artifact = await EmployeeCapabilityExcelService.buildTemplate(viewModel.snapshot);
      saveAs(new Blob([artifact.bytes], { type: artifact.mimeType }), artifact.fileName);
    } catch (error) {
      viewModel.errorMessage = error instanceof Error ? error.message : "Không thể tạo file Excel mẫu.";
      forceRender();
    } finally {
      setIsDownloadingTemplate(false);
    }
  }, [forceRender, isDownloadingTemplate, viewModel]);
  const retryRefresh = React.useCallback(async (): Promise<void> => {
    const request = viewModel.retryRefresh();
    forceRender();
    await request;
    forceRender();
  }, [forceRender, viewModel]);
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
      changes: version.changes.filter((change) => (
        change.fieldName !== "MaxSupportLevel"
        && !hiddenCapabilityAuditFields.some((fieldName) => (
          change.fieldName === fieldName
          || change.fieldName.startsWith(`${fieldName}Id`)
          || change.fieldName.startsWith(`${fieldName}/`)
        ))
      )),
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
    {
      id: "employee",
      title: "Nhân sự",
      width: "180px",
      wrapText: true,
      render: (item) => (
        <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
          <Icon iconName="ContactList" style={{ color: "#0078d4", fontSize: "14px", flexShrink: 0 }} />
          <span style={{ fontWeight: 600, color: "#0f172a", fontSize: "13px", lineHeight: "1.3" }}>
            {item.employeeTitle || "---"}
          </span>
        </Stack>
      ),
    },
    { id: "domain", title: "Lĩnh vực", width: "135px", wrapText: true, render: (item) => item.domainTitle },
    { id: "specialization", title: "Chuyên môn", width: "220px", wrapText: true, render: (item) => <Stack tokens={{ childrenGap: 2 }}><span style={{ fontWeight: 600 }}>{item.specializationTitle || "Chưa khai báo"}</span><span style={{ color: "#475569", fontSize: 12 }}>{item.specializationCode}</span></Stack> },
    { id: "technology", title: "Công nghệ", width: "160px", wrapText: true, render: (item) => item.technologyTitle || "Chưa khai báo" },
    { id: "region", title: "Khu vực", width: "120px", render: (item) => item.region },
    { id: "effective", title: "Hiệu lực", width: "175px", wrapText: true, render: (item) => `${formatDate(item.effectiveFrom)} — ${formatDate(item.effectiveTo)}` },
    { id: "status", title: "Trạng thái", width: "145px", render: (item) => statusBadge(item.isActive) },
    {
      id: "actions",
      title: "Thao tác",
      width: "300px",
      sticky: "right",
      render: (item) => (
        <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
          <DefaultButton text="Sửa" iconProps={{ iconName: "Edit" }} styles={ACTION_EDIT_BUTTON_STYLES} onClick={() => openEdit(item)} />
          <DefaultButton
            text={item.isActive ? "Ngừng hoạt động" : "Kích hoạt"}
            iconProps={{ iconName: item.isActive ? "BlockContact" : "CheckMark" }}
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
  ], [openAudit, openEdit, viewModel.changingStatusId]);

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
    viewModel.setStatusFilter("ALL");
    handleFiltersChanged();
  };

  return (
    <Stack tokens={{ childrenGap: 16 }} data-revision={revision}>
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

      {importSuccessMessage && (
        <MessageBar messageBarType={MessageBarType.success} role="status" dismissButtonAriaLabel="Đóng thông báo" onDismiss={() => setImportSuccessMessage(undefined)}>
          {importSuccessMessage}
        </MessageBar>
      )}

      <EmployeeCapabilityFilters
        viewModel={viewModel}
        isMobile={isMobile}
        hasActiveFilters={hasActiveFilters}
        onFiltersChanged={handleFiltersChanged}
        onResetFilters={handleResetFilters}
        actionButtons={(
          <>
            <DefaultButton
              text={isDownloadingTemplate ? "Đang tạo file..." : "Tải file mẫu"}
              iconProps={{ iconName: "Download" }}
              disabled={isDownloadingTemplate || viewModel.isSaving}
              styles={excelActionStyles(isMobile)}
              onClick={() => void downloadTemplate()}
            />
            <DefaultButton
              text="Nhập Excel"
              iconProps={{ iconName: "ExcelDocument" }}
              disabled={viewModel.isSaving}
              styles={excelActionStyles(isMobile, true)}
              onClick={() => setIsImportOpen(true)}
            />
            <div style={{ marginLeft: "auto" }}>
              <PrimaryButton
                text="Thêm năng lực"
                iconProps={{ iconName: "Add" }}
                disabled={viewModel.isSaving}
                onClick={openCreate}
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
            </div>
          </>
        )}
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
              <span>Chuyên môn: {item.specializationTitle || "Chưa khai báo"}</span>
              <span>Công nghệ: {item.technologyTitle || "Chưa khai báo"}</span>
              <span>Khu vực: {item.region}</span>
              <span>Hiệu lực: {formatDate(item.effectiveFrom)} — {formatDate(item.effectiveTo)}</span>
              <Stack horizontal wrap tokens={{ childrenGap: 8 }}>
                <DefaultButton
                  text="Sửa"
                  iconProps={{ iconName: "Edit" }}
                  styles={MOBILE_ACTION_EDIT_BUTTON_STYLES}
                  onClick={() => openEdit(item)}
                />
                <DefaultButton
                  text={item.isActive ? "Ngừng hoạt động" : "Kích hoạt"}
                  iconProps={{ iconName: item.isActive ? "BlockContact" : "CheckMark" }}
                  styles={item.isActive ? MOBILE_ACTION_DEACTIVATE_BUTTON_STYLES : MOBILE_ACTION_ACTIVATE_BUTTON_STYLES}
                  onClick={() => setStatusConfirmation({ item, nextIsActive: !item.isActive })}
                />
                <IconButton
                  iconProps={{ iconName: "History" }}
                  styles={MOBILE_ACTION_HISTORY_BUTTON_STYLES}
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

      {isFormOpen && <EmployeeCapabilityFormDialog isOpen snapshot={viewModel.snapshot} item={formItem} isSaving={viewModel.isSaving} errorMessage={viewModel.errorMessage} onDismiss={() => setIsFormOpen(false)} onSave={saveForm} onSaveBatch={saveBatch} />}

      {isImportOpen && (
        <EmployeeCapabilityImportDialog
          isOpen
          snapshot={viewModel.snapshot}
          isSaving={viewModel.isSaving}
          errorMessage={viewModel.errorMessage}
          onDismiss={() => setIsImportOpen(false)}
          onImport={importMany}
          onImported={(count) => setImportSuccessMessage(`Đã nhập thành công ${count} năng lực từ Excel.`)}
        />
      )}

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

      <EmployeeCapabilityHistoryPanel state={auditViewModel} onDismiss={() => { auditViewModel.close(); forceRender(); }} />
    </Stack>
  );
};
