import * as React from "react";
import {
  DefaultButton,
  DetailsList,
  Dropdown,
  type IColumn,
  Icon,
  IconButton,
  MessageBar,
  MessageBarType,
  Pivot,
  PivotItem,
  PrimaryButton,
  SearchBox,
  SelectionMode,
  Spinner,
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

import type {
  AdmTaxonomyKind,
  IAdmDomain,
  IAdmSpecialization,
  IAdmTechnology,
} from "../../domain/models/AdmTaxonomy";
import { ADM_TAXONOMY_KIND_LABELS } from "../../domain/models/AdmTaxonomy";
import { AdmTaxonomyService } from "../../services/AdmTaxonomyService";
import { AdmTaxonomyViewModel, type AdmTaxonomyStatusFilter } from "../viewModels/AdmTaxonomyViewModel";
import { AdmTaxonomyFormDialog, type TaxonomyFormDraft } from "./AdmTaxonomyFormDialog";

type TaxonomyRecord = IAdmDomain | IAdmSpecialization | IAdmTechnology;

interface IFormState {
  readonly kind: AdmTaxonomyKind;
  readonly item?: TaxonomyRecord;
}

interface IStatusConfirmation {
  readonly kind: AdmTaxonomyKind;
  readonly item: TaxonomyRecord;
  readonly nextIsActive: boolean;
}

export interface IAdmTaxonomyManagementPanelProps {
  readonly service: AdmTaxonomyService;
  readonly context?: WebPartContext;
}

const STATUS_OPTIONS = [
  { key: "ALL", text: "Tất cả trạng thái" },
  { key: "Active", text: "Đang hoạt động" },
  { key: "Inactive", text: "Đã ngừng" },
];

const listTitleByKind: Record<AdmTaxonomyKind, string> = {
  domain: "TSS_Domains",
  specialization: "TSS_Specializations",
  technology: "TSS_Technologies",
};

const auditFieldsByKind: Record<AdmTaxonomyKind, Record<string, string>> = {
  domain: {
    Title: "Tên Lĩnh vực",
    DomainCode: "Mã Lĩnh vực",
    EnglishName: "Tên tiếng Anh",
    Description: "Mô tả",
    SortOrder: "Thứ tự hiển thị",
    IsActive: "Trạng thái",
  },
  specialization: {
    Title: "Tên Chuyên môn",
    SpecializationCode: "Mã Chuyên môn",
    DomainId: "Lĩnh vực",
    Description: "Mô tả",
    SortOrder: "Thứ tự hiển thị",
    IsActive: "Trạng thái",
  },
  technology: {
    Title: "Tên Công nghệ",
    TechnologyCode: "Mã Công nghệ",
    SpecializationId: "Chuyên môn",
    Description: "Mô tả",
    SortOrder: "Thứ tự hiển thị",
    IsActive: "Trạng thái",
  },
};

const getParentTitle = (kind: AdmTaxonomyKind, item: TaxonomyRecord): string | undefined => {
  if (kind === "specialization") return (item as IAdmSpecialization).domainTitle;
  if (kind === "technology") return (item as IAdmTechnology).specializationTitle;
  return undefined;
};

const parentLabelByKind: Record<AdmTaxonomyKind, string | undefined> = {
  domain: undefined,
  specialization: "Lĩnh vực",
  technology: "Chuyên môn",
};

const statusBadge = (isActive: boolean): React.ReactElement => (
  <span
    aria-label={`Trạng thái: ${isActive ? "Đang hoạt động" : "Đã ngừng"}`}
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 5,
      borderRadius: 999,
      padding: "3px 8px",
      fontSize: 12,
      fontWeight: 600,
      border: `1px solid ${isActive ? "#9fd7aa" : "#cbd5e1"}`,
      background: isActive ? "#f0f9f2" : "#f8fafc",
      color: isActive ? "#107c41" : "#475569",
      whiteSpace: "nowrap",
    }}
  >
    <Icon aria-hidden="true" iconName={isActive ? "CompletedSolid" : "Blocked2"} styles={{ root: { fontSize: 12 } }} />
    {isActive ? "Đang hoạt động" : "Đã ngừng"}
  </span>
);

export const AdmTaxonomyManagementPanel: React.FC<IAdmTaxonomyManagementPanelProps> = ({ service, context }) => {
  const viewModel = React.useMemo(() => new AdmTaxonomyViewModel(service), [service]);
  const [revision, setRevision] = React.useState(0);
  const [selectedKind, setSelectedKind] = React.useState<AdmTaxonomyKind>("domain");
  const [form, setForm] = React.useState<IFormState>();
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
    let isCurrent = true;
    void viewModel.load().then(() => {
      if (isCurrent) forceRender();
    });
    return () => { isCurrent = false; };
  }, [forceRender, viewModel]);

  const records = React.useMemo<readonly TaxonomyRecord[]>(() => {
    if (selectedKind === "domain") return viewModel.filteredDomains;
    if (selectedKind === "specialization") return viewModel.filteredSpecializations;
    return viewModel.filteredTechnologies;
  }, [revision, selectedKind, viewModel]);

  const updateStatus = React.useCallback(async (confirmation: IStatusConfirmation): Promise<void> => {
    let success = false;
    if (confirmation.kind === "domain") {
      success = await viewModel.setDomainActive(confirmation.item.id, confirmation.nextIsActive);
    } else if (confirmation.kind === "specialization") {
      success = await viewModel.setSpecializationActive(confirmation.item.id, confirmation.nextIsActive);
    } else {
      success = await viewModel.setTechnologyActive(confirmation.item.id, confirmation.nextIsActive);
    }
    forceRender();
    if (success) setStatusConfirmation(undefined);
  }, [forceRender, viewModel]);

  const saveForm = React.useCallback(async (draft: TaxonomyFormDraft): Promise<boolean> => {
    if (!form) return false;
    let success = false;
    if (form.kind === "domain") {
      success = await viewModel.saveDomain(draft as any, form.item?.id);
    } else if (form.kind === "specialization") {
      success = await viewModel.saveSpecialization(draft as any, form.item?.id);
    } else {
      success = await viewModel.saveTechnology(draft as any, form.item?.id);
    }
    forceRender();
    return success;
  }, [forceRender, form, viewModel]);

  const openAudit = React.useCallback(async (kind: AdmTaxonomyKind, item: TaxonomyRecord): Promise<void> => {
    const request = auditViewModel.open(
      listTitleByKind[kind],
      item.id,
      item.title,
      auditFieldsByKind[kind],
    );
    forceRender();
    await request;
    forceRender();
  }, [auditViewModel, forceRender]);

  const columns = React.useMemo<IColumn[]>(() => {
    const parentLabel = parentLabelByKind[selectedKind];
    const columnsForKind: IColumn[] = [
      {
        key: "code",
        name: "Mã",
        minWidth: isTabletOrSmaller ? 110 : 150,
        maxWidth: isTabletOrSmaller ? 160 : 210,
        onRender: (item: TaxonomyRecord) => <span style={{ fontWeight: 600, color: "#1d4ed8" }}>{item.code}</span>,
      },
      {
        key: "title",
        name: "Tên",
        minWidth: 180,
        isResizable: true,
        onRender: (item: TaxonomyRecord) => <span>{item.title}</span>,
      },
    ];
    if (parentLabel) {
      columnsForKind.push({
        key: "parent",
        name: parentLabel,
        minWidth: 150,
        isResizable: true,
        onRender: (item: TaxonomyRecord) => getParentTitle(selectedKind, item) || "—",
      });
    }
    columnsForKind.push(
      {
        key: "sortOrder",
        name: "Thứ tự",
        minWidth: 68,
        maxWidth: 86,
        onRender: (item: TaxonomyRecord) => item.sortOrder,
      },
      {
        key: "status",
        name: "Trạng thái",
        minWidth: 132,
        maxWidth: 150,
        onRender: (item: TaxonomyRecord) => statusBadge(item.isActive),
      },
      {
        key: "actions",
        name: "Thao tác",
        minWidth: isTabletOrSmaller ? 224 : 280,
        maxWidth: isTabletOrSmaller ? 245 : 310,
        onRender: (item: TaxonomyRecord) => (
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 6 }}>
            <DefaultButton
              text="Chỉnh sửa"
              iconProps={{ iconName: "Edit" }}
              styles={{ root: { borderColor: "#94a3b8", boxShadow: "0 1px 2px rgba(15,23,42,.08)" } }}
              onClick={() => setForm({ kind: selectedKind, item })}
            />
            <DefaultButton
              text={item.isActive ? "Ngừng" : "Kích hoạt"}
              iconProps={{ iconName: item.isActive ? "Blocked2" : "CheckMark" }}
              styles={{ root: item.isActive
                ? { background: "#e11d48", borderColor: "#e11d48", color: "#fff", boxShadow: "0 1px 2px rgba(225,29,72,.28)" }
                : { background: "#0078d4", borderColor: "#0078d4", color: "#fff", boxShadow: "0 1px 2px rgba(0,120,212,.28)" } }}
              disabled={viewModel.changingStatusId === item.id}
              onClick={() => setStatusConfirmation({ kind: selectedKind, item, nextIsActive: !item.isActive })}
            />
            <IconButton
              iconProps={{ iconName: "History" }}
              title={`Xem lịch sử thay đổi ${item.title}`}
              ariaLabel={`Xem lịch sử thay đổi ${item.title}`}
              onClick={() => void openAudit(selectedKind, item)}
            />
          </Stack>
        ),
      },
    );
    return columnsForKind;
  }, [isTabletOrSmaller, openAudit, selectedKind, viewModel.changingStatusId]);

  if (viewModel.isLoading && !viewModel.hasData) {
    return <PageState kind="loading" message="Đang tải danh mục chuyên môn..." />;
  }

  if (viewModel.errorMessage && !viewModel.hasData) {
    return <PageState kind="error" message={viewModel.errorMessage} action={{ label: "Thử lại", onClick: () => { void viewModel.load().then(forceRender); } }} />;
  }

  const selectedLabel = ADM_TAXONOMY_KIND_LABELS[selectedKind];
  const selectedIcon = selectedKind === "domain" ? "Globe" : selectedKind === "specialization" ? "BuildQueue" : "Code";

  return (
    <Stack tokens={{ childrenGap: 16 }} data-revision={revision}>
      <Stack horizontal={!isMobile} verticalAlign={isMobile ? undefined : "center"} horizontalAlign="space-between" tokens={{ childrenGap: 12 }}>
        <Stack tokens={{ childrenGap: 4 }}>
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
            <Icon aria-hidden="true" iconName="BuildQueue" styles={{ root: { color: "#0078d4", fontSize: 20 } }} />
            <span style={{ fontSize: 18, fontWeight: 700, color: "#0f172a" }}>Danh mục chuyên môn</span>
          </Stack>
          <span style={{ color: "#475569", fontSize: 13 }}>Quản lý cây Lĩnh vực, Chuyên môn và Công nghệ dùng chung cho các phase sau.</span>
        </Stack>
        <PrimaryButton
          text={`Thêm ${selectedLabel.toLocaleLowerCase()}`}
          iconProps={{ iconName: "Add" }}
          styles={isMobile ? { root: { width: "100%" } } : undefined}
          onClick={() => setForm({ kind: selectedKind })}
        />
      </Stack>

      {viewModel.errorMessage && (
        <MessageBar
          messageBarType={MessageBarType.error}
          onDismiss={() => { viewModel.errorMessage = undefined; forceRender(); }}
          dismissButtonAriaLabel="Đóng thông báo lỗi"
        >
          {viewModel.errorMessage}
        </MessageBar>
      )}

      <Pivot
        selectedKey={selectedKind}
        onLinkClick={(item) => {
          const next = item?.props.itemKey as AdmTaxonomyKind | undefined;
          if (next) setSelectedKind(next);
        }}
      >
        <PivotItem headerText="Lĩnh vực" itemKey="domain" itemIcon="Globe" />
        <PivotItem headerText="Chuyên môn" itemKey="specialization" itemIcon="BuildQueue" />
        <PivotItem headerText="Công nghệ" itemKey="technology" itemIcon="Code" />
      </Pivot>

      <Stack horizontal={!isMobile} tokens={{ childrenGap: 10 }}>
        <SearchBox
          ariaLabel={`Tìm kiếm ${selectedLabel.toLocaleLowerCase()}`}
          placeholder="Tìm theo mã, tên hoặc danh mục cha"
          value={viewModel.searchQuery}
          styles={{ root: { width: isMobile ? "100%" : 360 } }}
          onChange={(_, value) => { viewModel.setSearchQuery(value || ""); forceRender(); }}
        />
        <Dropdown
          ariaLabel="Lọc theo trạng thái"
          selectedKey={viewModel.statusFilter}
          options={STATUS_OPTIONS}
          styles={{ root: { width: isMobile ? "100%" : 190 } }}
          onChange={(_, option) => {
            viewModel.setStatusFilter((option?.key || "ALL") as AdmTaxonomyStatusFilter);
            forceRender();
          }}
        />
      </Stack>

      {records.length === 0 ? (
        <PageState
          kind="empty"
          message={`Chưa có ${selectedLabel.toLocaleLowerCase()} phù hợp với điều kiện lọc.`}
          action={{ label: `Thêm ${selectedLabel.toLocaleLowerCase()}`, onClick: () => setForm({ kind: selectedKind }) }}
        />
      ) : isMobile ? (
        <Stack tokens={{ childrenGap: 10 }}>
          {records.map((item) => (
            <Stack key={item.id} tokens={{ childrenGap: 10 }} style={{ padding: 14, border: "1px solid #dbe4ee", borderRadius: 8, background: "#fff" }}>
              <Stack horizontal horizontalAlign="space-between" tokens={{ childrenGap: 10 }}>
                <Stack tokens={{ childrenGap: 3 }} style={{ minWidth: 0 }}>
                  <span style={{ color: "#1d4ed8", fontWeight: 700, wordBreak: "break-word" }}>{item.code}</span>
                  <span style={{ fontWeight: 600, color: "#0f172a", wordBreak: "break-word" }}>{item.title}</span>
                </Stack>
                {statusBadge(item.isActive)}
              </Stack>
              {parentLabelByKind[selectedKind] && (
                <span style={{ fontSize: 13, color: "#475569" }}>{parentLabelByKind[selectedKind]}: {getParentTitle(selectedKind, item) || "—"}</span>
              )}
              <span style={{ fontSize: 13, color: "#475569" }}>Thứ tự hiển thị: {item.sortOrder}</span>
              <Stack horizontal wrap tokens={{ childrenGap: 8 }}>
                <DefaultButton text="Chỉnh sửa" iconProps={{ iconName: "Edit" }} onClick={() => setForm({ kind: selectedKind, item })} />
                <DefaultButton
                  text={item.isActive ? "Ngừng" : "Kích hoạt"}
                  iconProps={{ iconName: item.isActive ? "Blocked2" : "CheckMark" }}
                  styles={{ root: item.isActive ? { background: "#e11d48", borderColor: "#e11d48", color: "#fff" } : { background: "#0078d4", borderColor: "#0078d4", color: "#fff" } }}
                  disabled={viewModel.changingStatusId === item.id}
                  onClick={() => setStatusConfirmation({ kind: selectedKind, item, nextIsActive: !item.isActive })}
                />
                <IconButton iconProps={{ iconName: "History" }} title="Xem lịch sử thay đổi" ariaLabel={`Xem lịch sử thay đổi ${item.title}`} onClick={() => void openAudit(selectedKind, item)} />
              </Stack>
            </Stack>
          ))}
        </Stack>
      ) : (
        <div style={{ overflowX: "auto", border: "1px solid #dbe4ee", borderRadius: 8 }}>
          <DetailsList
            items={records as TaxonomyRecord[]}
            columns={columns}
            selectionMode={SelectionMode.none}
            compact={isTabletOrSmaller}
          />
        </div>
      )}

      {form && (
        <AdmTaxonomyFormDialog
          isOpen
          kind={form.kind}
          item={form.item}
          domains={viewModel.domains}
          specializations={viewModel.specializations}
          isSaving={viewModel.isSaving}
          errorMessage={viewModel.errorMessage}
          onDismiss={() => setForm(undefined)}
          onSave={saveForm}
        />
      )}

      <ConfirmDialog
        open={!!statusConfirmation}
        title={statusConfirmation?.nextIsActive ? "Xác nhận kích hoạt" : "Xác nhận ngừng hoạt động"}
        subText={statusConfirmation?.nextIsActive
          ? `${statusConfirmation.item.title} sẽ xuất hiện lại trong các lựa chọn mới.`
          : `${statusConfirmation?.item.title || "Bản ghi"} sẽ không còn xuất hiện trong các lựa chọn mới. Hệ thống sẽ chặn thao tác nếu vẫn có bản ghi con đang hoạt động.`}
        confirmLabel={statusConfirmation?.nextIsActive ? "Kích hoạt" : "Ngừng hoạt động"}
        cancelLabel="Hủy bỏ"
        confirmDisabled={viewModel.changingStatusId !== undefined}
        cancelDisabled={viewModel.changingStatusId !== undefined}
        isConfirmLoading={viewModel.changingStatusId !== undefined}
        onConfirm={() => { if (statusConfirmation) void updateStatus(statusConfirmation); }}
        onCancel={() => setStatusConfirmation(undefined)}
      />

      <AuditHistoryPanel
        state={auditViewModel}
        onDismiss={() => { auditViewModel.close(); forceRender(); }}
      />
    </Stack>
  );
};
