import * as React from "react";
import {
  DefaultButton,
  DetailsList,
  Dropdown,
  Icon,
  IconButton,
  type IColumn,
  type IDropdownOption,
  MessageBar,
  MessageBarType,
  PrimaryButton,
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
  const openEdit = React.useCallback((item: IEmployeeCapability) => {
    setFormItem(item);
    setIsFormOpen(true);
  }, []);
  const saveForm = React.useCallback(async (draft) => {
    const saved = await viewModel.save(draft, formItem?.id);
    forceRender();
    return saved;
  }, [forceRender, formItem, viewModel]);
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
      key: "actions", name: "Thao tác", minWidth: isTabletOrSmaller ? 205 : 270, maxWidth: 300,
      onRender: (item: IEmployeeCapability) => (
        <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 6 }}>
          <DefaultButton text="Sửa" iconProps={{ iconName: "Edit" }} onClick={() => openEdit(item)} />
          <DefaultButton
            text={item.isActive ? "Ngừng hoạt động" : "Kích hoạt"}
            iconProps={{ iconName: item.isActive ? "Blocked2" : "CheckMark" }}
            styles={{ root: item.isActive
              ? { background: "#e11d48", borderColor: "#e11d48", color: "#fff", boxShadow: "0 1px 2px rgba(225,29,72,.28)" }
              : { background: "#0078d4", borderColor: "#0078d4", color: "#fff", boxShadow: "0 1px 2px rgba(0,120,212,.28)" } }}
            disabled={viewModel.changingStatusId === item.id}
            onClick={() => setStatusConfirmation({ item, nextIsActive: !item.isActive })}
          />
          <IconButton iconProps={{ iconName: "History" }} title="Xem lịch sử" ariaLabel={`Xem lịch sử thay đổi ${item.employeeTitle}`} onClick={() => void openAudit(item)} />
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

  return (
    <Stack tokens={{ childrenGap: 16 }} data-revision={revision}>
      <Stack horizontal={!isMobile} verticalAlign={isMobile ? undefined : "center"} horizontalAlign="space-between" tokens={{ childrenGap: 12 }}>
        <Stack tokens={{ childrenGap: 4 }}>
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
            <Icon aria-hidden="true" iconName="PeopleAdd" styles={{ root: { color: "#0078d4", fontSize: 20 } }} />
            <span style={{ fontSize: 18, fontWeight: 700, color: "#0f172a" }}>Ma trận năng lực</span>
          </Stack>
          <span style={{ color: "#475569", fontSize: 13 }}>Quản lý năng lực hỗ trợ theo nhân sự, chuyên môn, khu vực và dự án.</span>
        </Stack>
        <PrimaryButton text="Thêm năng lực" iconProps={{ iconName: "Add" }} styles={isMobile ? { root: { width: "100%" } } : undefined} onClick={openCreate} />
      </Stack>

      {viewModel.errorMessage && (
        <MessageBar messageBarType={MessageBarType.error} role="alert" dismissButtonAriaLabel="Đóng thông báo lỗi" onDismiss={() => { viewModel.errorMessage = undefined; forceRender(); }}>
          {viewModel.errorMessage}
        </MessageBar>
      )}

      <Stack horizontal={!isMobile} wrap tokens={{ childrenGap: 10 }}>
        <SearchBox ariaLabel="Tìm kiếm ma trận năng lực" placeholder="Tìm theo nhân sự, mã hoặc dự án" value={viewModel.searchQuery} styles={{ root: { width: isMobile ? "100%" : 300 } }} onChange={(_, value) => { viewModel.setSearchQuery(value || ""); forceRender(); }} />
        <Dropdown ariaLabel="Lọc theo lĩnh vực" placeholder="Tất cả lĩnh vực" selectedKey={viewModel.domainFilterId} options={([{ key: "", text: "Tất cả lĩnh vực" } as IDropdownOption]).concat(viewModel.snapshot.domains.map((item) => ({ key: item.id, text: item.title })))} styles={{ root: { width: isMobile ? "100%" : 175 } }} onChange={(_, option) => { viewModel.setDomainFilterId(option?.key === "" ? undefined : Number(option?.key)); forceRender(); }} />
        <Dropdown ariaLabel="Lọc theo chuyên môn" placeholder="Tất cả chuyên môn" selectedKey={viewModel.specializationFilterId} options={([{ key: "", text: "Tất cả chuyên môn" } as IDropdownOption]).concat(viewModel.snapshot.specializations.filter((item) => viewModel.domainFilterId === undefined || item.domainId === viewModel.domainFilterId).map((item) => ({ key: item.id, text: item.title })))} styles={{ root: { width: isMobile ? "100%" : 190 } }} onChange={(_, option) => { viewModel.setSpecializationFilterId(option?.key === "" ? undefined : Number(option?.key)); forceRender(); }} />
        <Dropdown ariaLabel="Lọc theo khu vực" placeholder="Tất cả khu vực" selectedKey={viewModel.regionFilter} options={[{ key: "", text: "Tất cả khu vực" }].concat(EMPLOYEE_CAPABILITY_REGIONS.map((item) => ({ key: item, text: item })))} styles={{ root: { width: isMobile ? "100%" : 145 } }} onChange={(_, option) => { viewModel.setRegionFilter(option?.key === "" ? undefined : option?.key as EmployeeCapabilityRegion); forceRender(); }} />
        <Dropdown ariaLabel="Lọc theo vai trò" placeholder="Tất cả vai trò" selectedKey={viewModel.roleFilter} options={[{ key: "", text: "Tất cả vai trò" }].concat(EMPLOYEE_CAPABILITY_ROLES.map((item) => ({ key: item, text: ROLE_LABELS[item] })))} styles={{ root: { width: isMobile ? "100%" : 160 } }} onChange={(_, option) => { viewModel.setRoleFilter(option?.key === "" ? undefined : option?.key as EmployeeCapabilityRole); forceRender(); }} />
        <Dropdown ariaLabel="Lọc theo cấp hỗ trợ" placeholder="Tất cả cấp" selectedKey={viewModel.levelFilter} options={[{ key: "", text: "Tất cả cấp" }].concat(EMPLOYEE_CAPABILITY_LEVELS.map((item) => ({ key: item, text: item })))} styles={{ root: { width: isMobile ? "100%" : 130 } }} onChange={(_, option) => { viewModel.setLevelFilter(option?.key === "" ? undefined : option?.key as EmployeeCapabilityLevel); forceRender(); }} />
        <Dropdown ariaLabel="Lọc theo trạng thái" selectedKey={viewModel.statusFilter} options={STATUS_OPTIONS} styles={{ root: { width: isMobile ? "100%" : 165 } }} onChange={(_, option) => { viewModel.setStatusFilter((option?.key || "ALL") as EmployeeCapabilityStatusFilter); forceRender(); }} />
      </Stack>

      {records.length === 0 ? (
        <Stack tokens={{ childrenGap: 10 }} horizontalAlign="center" style={{ padding: 28, border: "1px dashed #cbd5e1", borderRadius: 8, background: "#fff" }}>
          <span style={{ color: "#475569" }}>Chưa có năng lực nào.</span>
          <DefaultButton text="Thêm năng lực" iconProps={{ iconName: "Add" }} onClick={openCreate} />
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
                <DefaultButton text="Sửa" iconProps={{ iconName: "Edit" }} onClick={() => openEdit(item)} />
                <DefaultButton text={item.isActive ? "Ngừng hoạt động" : "Kích hoạt"} iconProps={{ iconName: item.isActive ? "Blocked2" : "CheckMark" }} styles={{ root: item.isActive ? { background: "#e11d48", borderColor: "#e11d48", color: "#fff" } : { background: "#0078d4", borderColor: "#0078d4", color: "#fff" } }} onClick={() => setStatusConfirmation({ item, nextIsActive: !item.isActive })} />
                <IconButton iconProps={{ iconName: "History" }} title="Xem lịch sử" ariaLabel={`Xem lịch sử thay đổi ${item.employeeTitle}`} onClick={() => void openAudit(item)} />
              </Stack>
            </Stack>
          ))}
        </Stack>
      ) : (
        <div style={{ overflowX: "auto", border: "1px solid #dbe4ee", borderRadius: 8 }}>
          <DetailsList items={records as IEmployeeCapability[]} columns={columns} selectionMode={SelectionMode.none} compact={isTabletOrSmaller} />
        </div>
      )}

      {isFormOpen && <EmployeeCapabilityFormDialog isOpen snapshot={viewModel.snapshot} item={formItem} isSaving={viewModel.isSaving} errorMessage={viewModel.errorMessage} onDismiss={() => setIsFormOpen(false)} onSave={saveForm} />}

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
