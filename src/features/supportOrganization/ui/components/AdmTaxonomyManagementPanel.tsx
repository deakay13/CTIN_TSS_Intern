import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  Icon,
  IconButton,
  type IButtonStyles,
  type ISearchBoxStyles,
  type IDropdownStyles,
  MessageBar,
  MessageBarType,
  Pivot,
  PivotItem,
  PrimaryButton,
  SearchBox,
  Spinner,
  Stack,
} from "@fluentui/react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { DataTable, PaginationControls, type Column } from "@core/ui";
import { ConfirmDialog } from "@core/ui/fields";
import { PageState } from "@core/ui/page/PageState";
import { AuditHistoryViewModel } from "@core/ui/AuditHistoryPanel";
import { EmployeeCapabilityHistoryPanel } from "./EmployeeCapabilityHistoryPanel";
import { AuditService } from "@core/audit/services/AuditService";
import { MockAuditRepository } from "@core/audit/repositories/mock/MockAuditRepository";
import { SharePointAuditRepository } from "@core/audit/repositories/sharepoint/SharePointAuditRepository";
import { useIsMobile } from "@core/hooks";
import { ToastContainer, type IToast } from "@core/ui/Toast";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

import type {
  AdmTaxonomyKind,
  IAdmDomain,
  IAdmDomainDraft,
  IAdmDomainUpdate,
  IAdmSpecialization,
  IAdmSpecializationDraft,
  IAdmSpecializationUpdate,
  IAdmTechnology,
  IAdmTechnologyDraft,
  IAdmTechnologyUpdate,
} from "../../domain/models/AdmTaxonomy";
import { ADM_TAXONOMY_KIND_LABELS } from "../../domain/models/AdmTaxonomy";
import { AdmTaxonomyService } from "../../services/AdmTaxonomyService";
import { AdmTaxonomyViewModel, type AdmTaxonomyStatusFilter } from "../viewModels/AdmTaxonomyViewModel";
import { AdmTaxonomyFormDialog, type TaxonomyFormDraft } from "./AdmTaxonomyFormDialog";
import { AdmTaxonomyNextStepPrompt } from "./AdmTaxonomyNextStepPrompt";


type TaxonomyRecord = IAdmDomain | IAdmSpecialization | IAdmTechnology;

interface IFormState {
  readonly kind: AdmTaxonomyKind;
  readonly item?: TaxonomyRecord;
  readonly initialParentId?: number;
}

interface INextStepState {
  readonly step: 1 | 2;
  readonly createdKind: "domain" | "specialization";
  readonly createdRecord: IAdmDomain | IAdmSpecialization;
  readonly nextKind: "specialization" | "technology";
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

const ADM_TAXONOMY_PAGE_SIZE = 10;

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

const dropdownStyles = (width: number | string, calloutMinWidth = 200): Partial<IDropdownStyles> => ({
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
  },
  rootHovered: {
    backgroundColor: "#eff6ff",
    borderColor: "#0078d4",
    color: "#1d4ed8",
    boxShadow: "0 2px 4px rgba(0, 120, 212, 0.18)",
  },
  rootPressed: {
    backgroundColor: "#dbeafe",
    borderColor: "#0078d4",
    color: "#1d4ed8",
  },
  icon: {
    color: "#0078d4 !important",
    fontSize: "13px",
  },
  iconHovered: {
    color: "#1d4ed8 !important",
  },
};

const ACTION_CREATE_CHILD_BUTTON_STYLES: IButtonStyles = {
  root: {
    height: "30px",
    padding: "0 10px",
    fontSize: "12px",
    fontWeight: 600,
    color: "#ffffff",
    borderColor: "#0078d4",
    borderRadius: "6px",
    backgroundColor: "#0078d4",
    boxShadow: "0 1px 2px rgba(0, 120, 212, 0.18)",
    transition: "all 0.15s ease-in-out",
    whiteSpace: "nowrap",
    minWidth: "auto",
    flexShrink: 0,
  },
  rootHovered: {
    backgroundColor: "#106ebe",
    borderColor: "#106ebe",
    color: "#ffffff",
    boxShadow: "0 2px 4px rgba(0, 120, 212, 0.24)",
  },
  rootPressed: {
    backgroundColor: "#005a9e",
    borderColor: "#005a9e",
    color: "#ffffff",
  },
  icon: {
    color: "#ffffff !important",
    fontSize: "13px",
  },
  iconHovered: {
    color: "#ffffff !important",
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
  },
  rootHovered: {
    backgroundColor: "#fef2f2",
    borderColor: "#dc2626",
    color: "#991b1b",
    boxShadow: "0 2px 4px rgba(220, 38, 38, 0.18)",
  },
  rootPressed: {
    backgroundColor: "#fee2e2",
    borderColor: "#dc2626",
    color: "#991b1b",
  },
  icon: {
    color: "#dc2626 !important",
    fontSize: "13px",
  },
  iconHovered: {
    color: "#991b1b !important",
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
  },
  rootHovered: {
    backgroundColor: "#f0fdf4",
    borderColor: "#16a34a",
    color: "#15803d",
    boxShadow: "0 2px 4px rgba(22, 163, 74, 0.18)",
  },
  rootPressed: {
    backgroundColor: "#dcfce7",
    borderColor: "#16a34a",
    color: "#15803d",
  },
  icon: {
    color: "#16a34a !important",
    fontSize: "13px",
  },
  iconHovered: {
    color: "#15803d !important",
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
  },
  rootHovered: {
    backgroundColor: "#f8fafc",
    borderColor: "#0078d4",
    color: "#0078d4",
    boxShadow: "0 2px 4px rgba(0, 120, 212, 0.15)",
  },
  rootPressed: {
    backgroundColor: "#eff6ff",
    color: "#0078d4",
  },
  icon: {
    fontSize: "13px",
  },
};

const auditListNames: Record<AdmTaxonomyKind, string> = {
  domain: "TSS_Domains",
  specialization: "TSS_Specializations",
  technology: "TSS_Technologies",
};

const auditFieldLabelsByKind: Record<AdmTaxonomyKind, Record<string, string>> = {
  domain: {
    Title: "Tên lĩnh vực",
    Code: "Mã lĩnh vực",
    SortOrder: "Thứ tự",
    IsActive: "Trạng thái",
    Notes: "Ghi chú",
  },
  specialization: {
    Title: "Tên chuyên môn",
    Code: "Mã chuyên môn",
    DomainId: "Lĩnh vực cha",
    SortOrder: "Thứ tự",
    IsActive: "Trạng thái",
    Notes: "Ghi chú",
  },
  technology: {
    Title: "Tên công nghệ",
    Code: "Mã công nghệ",
    SpecializationId: "Chuyên môn cha",
    SortOrder: "Thứ tự",
    IsActive: "Trạng thái",
    Notes: "Ghi chú",
  },
};

const parentLabelByKind: Record<AdmTaxonomyKind, string | undefined> = {
  domain: undefined,
  specialization: "Lĩnh vực cha",
  technology: "Chuyên môn cha",
};

const childKindByKind: Partial<Record<AdmTaxonomyKind, "specialization" | "technology">> = {
  domain: "specialization",
  specialization: "technology",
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
      whiteSpace: "nowrap",
      border: `1px solid ${isActive ? "#9fd7aa" : "#cbd5e1"}`,
      background: isActive ? "#f0f9f2" : "#f8fafc",
      color: isActive ? "#107c41" : "#475569",
    }}
  >
    <Icon aria-hidden="true" iconName={isActive ? "CompletedSolid" : "Blocked2"} styles={{ root: { fontSize: 12 } }} />
    {isActive ? "Đang hoạt động" : "Đã ngừng"}
  </span>
);

export const AdmTaxonomyManagementPanel: React.FC<IAdmTaxonomyManagementPanelProps> = ({
  service,
  context,
}) => {
  const viewModel = React.useMemo(() => new AdmTaxonomyViewModel(service), [service]);
  const [revision, setRevision] = React.useState(0);
  const [selectedKind, setSelectedKind] = React.useState<AdmTaxonomyKind>("domain");
  const [form, setForm] = React.useState<IFormState>();
  const [nextStep, setNextStep] = React.useState<INextStepState>();
  const [statusConfirmation, setStatusConfirmation] = React.useState<IStatusConfirmation>();
  const [mobileCurrentPage, setMobileCurrentPage] = React.useState(1);
  const [mobilePageSize, setMobilePageSize] = React.useState(ADM_TAXONOMY_PAGE_SIZE);
  const isMobile = useIsMobile();
  const isTabletOrSmaller = useIsMobile(1024);
  const selectedLabel = ADM_TAXONOMY_KIND_LABELS[selectedKind];

  const forceRender = React.useCallback(() => {
    setRevision((value) => value + 1);
  }, []);

  const openForm = React.useCallback((nextForm: IFormState): void => {
    viewModel.errorMessage = undefined;
    setNextStep(undefined);
    setForm(nextForm);
    forceRender();
  }, [forceRender, viewModel]);

  const dismissForm = React.useCallback((): void => {
    viewModel.errorMessage = undefined;
    setForm(undefined);
    forceRender();
  }, [forceRender, viewModel]);

  const openCreate = React.useCallback(() => {
    openForm({ kind: selectedKind });
  }, [openForm, selectedKind]);

  const openChildCreate = React.useCallback((
    parentKind: AdmTaxonomyKind,
    parent: TaxonomyRecord,
  ): void => {
    const childKind = childKindByKind[parentKind];
    if (!childKind || !parent.isActive) return;
    setSelectedKind(childKind);
    openForm({ kind: childKind, initialParentId: parent.id });
  }, [openForm]);
  const canShowCreateAction = !((viewModel.isLoading || viewModel.errorMessage) && !viewModel.hasData);
  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [{
    id: "adm:taxonomy:create",
    label: `Thêm ${selectedLabel.toLocaleLowerCase()}`,
    iconName: "Add",
    intent: "primary",
    visible: canShowCreateAction,
    onInvoke: openCreate,
    ariaLabel: `Thêm ${selectedLabel.toLocaleLowerCase()}`,
  }], [canShowCreateAction, openCreate, selectedLabel]);
  useRegisterMobileActions("adm:taxonomy", mobileActions);

  React.useEffect(() => {
    console.info("[ADM_TAXONOMY_MOBILE_ACTIONS_REGISTERED]", JSON.stringify({
      event: "ADM_TAXONOMY_MOBILE_ACTIONS_REGISTERED",
      timestamp: new Date().toISOString(),
      isMobile,
      viewportWidth: typeof window === "undefined" ? undefined : window.innerWidth,
      selectedKind,
      registeredActions: mobileActions.map((item) => ({ id: item.id, visible: item.visible !== false })),
      visibleActionCount: mobileActions.filter((item) => item.visible !== false).length,
    }));
  }, [isMobile, mobileActions, selectedKind]);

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
    void viewModel.load().then(() => {
      if (current) forceRender();
    });
    return () => {
      current = false;
    };
  }, [forceRender, viewModel]);

  const saveForm = React.useCallback(async (draft: TaxonomyFormDraft): Promise<boolean> => {
    const kind = form?.kind ?? selectedKind;
    const id = form?.item?.id;
    const createdCode = !id && "code" in draft
      ? draft.code.trim().toLocaleLowerCase()
      : "";
    const saved = kind === "domain"
      ? await viewModel.saveDomain(draft as IAdmDomainDraft | IAdmDomainUpdate, id)
      : kind === "specialization"
        ? await viewModel.saveSpecialization(draft as IAdmSpecializationDraft | IAdmSpecializationUpdate, id)
        : await viewModel.saveTechnology(draft as IAdmTechnologyDraft | IAdmTechnologyUpdate, id);

    if (saved && createdCode && kind === "domain") {
      const createdRecord = viewModel.domains.find(
        (item) => item.code.trim().toLocaleLowerCase() === createdCode,
      );
      if (createdRecord?.isActive) {
        setNextStep({
          step: 1,
          createdKind: "domain",
          createdRecord,
          nextKind: "specialization",
        });
      }
    } else if (saved && createdCode && kind === "specialization") {
      const createdRecord = viewModel.specializations.find(
        (item) => item.code.trim().toLocaleLowerCase() === createdCode,
      );
      if (createdRecord?.isActive) {
        setNextStep({
          step: 2,
          createdKind: "specialization",
          createdRecord,
          nextKind: "technology",
        });
      }
    }

    forceRender();
    return saved;
  }, [forceRender, form?.item?.id, form?.kind, selectedKind, viewModel]);

  const continueToNextStep = React.useCallback((): void => {
    if (!nextStep) return;
    setSelectedKind(nextStep.nextKind);
    openForm({
      kind: nextStep.nextKind,
      initialParentId: nextStep.createdRecord.id,
    });
  }, [nextStep, openForm]);

  const updateStatus = React.useCallback(async (confirmation: IStatusConfirmation): Promise<void> => {
    const saved = confirmation.kind === "domain"
      ? await viewModel.setDomainActive(confirmation.item.id, confirmation.nextIsActive)
      : confirmation.kind === "specialization"
        ? await viewModel.setSpecializationActive(confirmation.item.id, confirmation.nextIsActive)
        : await viewModel.setTechnologyActive(confirmation.item.id, confirmation.nextIsActive);
    forceRender();
    if (saved) {
      setStatusConfirmation(undefined);
    }
  }, [forceRender, viewModel]);

  const openAudit = React.useCallback(async (kind: AdmTaxonomyKind, item: TaxonomyRecord): Promise<void> => {
    const request = auditViewModel.open(
      auditListNames[kind],
      item.id,
      item.title,
      auditFieldLabelsByKind[kind],
    );
    forceRender();
    await request;
    forceRender();
  }, [auditViewModel, forceRender]);

  const getParentTitle = (kind: AdmTaxonomyKind, item: TaxonomyRecord): string | undefined => {
    if (kind === "specialization") {
      const parentId = (item as IAdmSpecialization).domainId;
      return viewModel.domains.find((domain) => domain.id === parentId)?.title;
    }
    if (kind === "technology") {
      const parentId = (item as IAdmTechnology).specializationId;
      return viewModel.specializations.find((spec) => spec.id === parentId)?.title;
    }
    return undefined;
  };

  const records: readonly TaxonomyRecord[] = selectedKind === "domain"
    ? viewModel.filteredDomains
    : selectedKind === "specialization"
      ? viewModel.filteredSpecializations
      : viewModel.filteredTechnologies;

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

  React.useEffect(() => {
    const visibleRecordCount = records.length;
    console.info("[ADM_TAXONOMY_PAGINATION_DIAGNOSTIC]", JSON.stringify({
      event: "ADM_TAXONOMY_PAGINATION_DIAGNOSTIC",
      timestamp: new Date().toISOString(),
      selectedKind,
      viewportWidth: typeof window === "undefined" ? undefined : window.innerWidth,
      isMobile,
      isTabletOrSmaller,
      sourceRecordCounts: {
        domains: viewModel.domains.length,
        specializations: viewModel.specializations.length,
        technologies: viewModel.technologies.length,
      },
      visibleRecordCount,
      renderer: isMobile ? "mobile-cards" : "DataTable",
      pagination: {
        enabled: true,
        configuredPageSize: isMobile ? mobilePageSize : ADM_TAXONOMY_PAGE_SIZE,
        currentPage: isMobile ? activeMobilePage : 1,
        renderedRecordCount: isMobile ? mobileRecords.length : undefined,
        expectedPageSize: 10,
        expectedPageCount: visibleRecordCount === 0 ? 0 : Math.ceil(visibleRecordCount / (isMobile ? mobilePageSize : ADM_TAXONOMY_PAGE_SIZE)),
      },
    }));
  }, [activeMobilePage, isMobile, isTabletOrSmaller, mobilePageSize, mobileRecords.length, records.length, revision, selectedKind, viewModel]);

  const selectedChildKind = childKindByKind[selectedKind];
  const selectedChildLabel = selectedChildKind
    ? ADM_TAXONOMY_KIND_LABELS[selectedChildKind]
    : undefined;

  const columns = React.useMemo<Column<TaxonomyRecord>[]>(() => {
    const parentLabel = parentLabelByKind[selectedKind];
    const columnsForKind: Column<TaxonomyRecord>[] = [
      {
        id: "code",
        title: "Mã",
        width: "130px",
        render: (item) => (
          <span style={{ fontFamily: "monospace", fontWeight: 600, color: "#1d4ed8" }}>{item.code}</span>
        ),
      },
      {
        id: "title",
        title: "Tên",
        width: "220px",
        wrapText: true,
        render: (item) => <span>{item.title}</span>,
      },
    ];
    if (parentLabel) {
      columnsForKind.push({
        id: "parent",
        title: parentLabel,
        width: "190px",
        wrapText: true,
        render: (item) => getParentTitle(selectedKind, item) || "—",
      });
    }
    columnsForKind.push(
      {
        id: "sortOrder",
        title: "Thứ tự",
        width: "86px",
        align: "center",
        render: (item) => item.sortOrder,
      },
      {
        id: "status",
        title: "Trạng thái",
        width: "150px",
        render: (item) => statusBadge(item.isActive),
      },
      {
        id: "actions",
        title: "Thao tác",
        width: selectedChildKind ? (isTabletOrSmaller ? "360px" : "410px") : (isTabletOrSmaller ? "245px" : "290px"),
        sticky: "right",
        render: (item) => (
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
            <DefaultButton
              text="Chỉnh sửa"
              iconProps={{ iconName: "Edit" }}
              styles={ACTION_EDIT_BUTTON_STYLES}
              onClick={() => openForm({ kind: selectedKind, item })}
            />
            {selectedChildKind && selectedChildLabel && item.isActive && (
              <DefaultButton
                text={`Thêm ${selectedChildLabel.toLocaleLowerCase()}`}
                ariaLabel={`Thêm ${selectedChildLabel.toLocaleLowerCase()} thuộc ${item.title}`}
                iconProps={{ iconName: "Add" }}
                styles={ACTION_CREATE_CHILD_BUTTON_STYLES}
                onClick={() => openChildCreate(selectedKind, item)}
              />
            )}
            <DefaultButton
              text={item.isActive ? "Ngừng" : "Kích hoạt"}
              iconProps={{ iconName: item.isActive ? "Blocked2" : "CheckMark" }}
              styles={item.isActive ? ACTION_DEACTIVATE_BUTTON_STYLES : ACTION_ACTIVATE_BUTTON_STYLES}
              disabled={viewModel.changingStatusId === item.id}
              onClick={() => setStatusConfirmation({ kind: selectedKind, item, nextIsActive: !item.isActive })}
            />
            <IconButton
              iconProps={{ iconName: "History" }}
              styles={ACTION_HISTORY_BUTTON_STYLES}
              title={`Xem lịch sử thay đổi ${item.title}`}
              ariaLabel={`Xem lịch sử thay đổi ${item.title}`}
              onClick={() => void openAudit(selectedKind, item)}
            />
          </Stack>
        ),
      },
    );
    return columnsForKind;
  }, [
    isTabletOrSmaller,
    openAudit,
    openChildCreate,
    openForm,
    selectedChildKind,
    selectedChildLabel,
    selectedKind,
    viewModel.changingStatusId,
  ]);

  if (viewModel.isLoading && !viewModel.hasData) {
    return <PageState kind="loading" message="Đang tải danh mục chuyên môn..." />;
  }

  if (viewModel.errorMessage && !viewModel.hasData) {
    return <PageState kind="error" message={viewModel.errorMessage} action={{ label: "Thử lại", onClick: () => { void viewModel.load().then(forceRender); } }} />;
  }

  return (
    <Stack tokens={{ childrenGap: 16 }} data-revision={revision}>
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
        styles={{ root: { borderBottom: '1px solid #e2e8f0' } }}
        onLinkClick={(item) => {
          const next = item?.props.itemKey as AdmTaxonomyKind | undefined;
          if (next) {
            setSelectedKind(next);
            setMobileCurrentPage(1);
          }
        }}
      >
        <PivotItem headerText="Lĩnh vực" itemKey="domain" itemIcon="Globe" />
        <PivotItem headerText="Chuyên môn" itemKey="specialization" itemIcon="BuildQueue" />
        <PivotItem headerText="Công nghệ" itemKey="technology" itemIcon="Code" />
      </Pivot>

      <Stack
        horizontal={!isMobile}
        wrap
        verticalAlign="center"
        tokens={{ childrenGap: 10 }}
        style={{ padding: "12px 16px", backgroundColor: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}
      >
        <div style={{ flex: isMobile ? undefined : "1 1 280px", width: isMobile ? "100%" : undefined }}>
          <SearchBox
            ariaLabel={`Tìm kiếm ${selectedLabel.toLocaleLowerCase()}`}
            placeholder="Tìm theo mã, tên hoặc danh mục cha"
            value={viewModel.searchQuery}
            styles={SEARCH_BOX_STYLES}
            onChange={(_, value) => {
              viewModel.setSearchQuery(value || "");
              setMobileCurrentPage(1);
              forceRender();
            }}
          />
        </div>
        <Dropdown
          ariaLabel="Lọc theo trạng thái"
          selectedKey={viewModel.statusFilter}
          options={STATUS_OPTIONS}
          styles={dropdownStyles(isMobile ? "100%" : 190)}
          calloutProps={FILTER_CALLOUT_PROPS}
          onChange={(_, option) => {
            viewModel.setStatusFilter((option?.key || "ALL") as AdmTaxonomyStatusFilter);
            setMobileCurrentPage(1);
            forceRender();
          }}
        />
        {!isMobile && (
          <div style={{ marginLeft: "auto" }}>
            <PrimaryButton
              text={`Thêm ${selectedLabel.toLocaleLowerCase()}`}
              iconProps={{ iconName: "Add" }}
              onClick={openCreate}
              styles={{
                root: {
                  borderRadius: "8px",
                  height: "36px",
                  fontSize: "13px",
                  fontWeight: 600,
                  backgroundColor: "#0078d4",
                  whiteSpace: "nowrap",
                  boxShadow: "0 1px 2px 0 rgba(0, 120, 212, 0.2)",
                },
              }}
            />
          </div>
        )}
      </Stack>

      {records.length === 0 ? (
        <PageState
          kind="empty"
          message={
            viewModel.searchQuery || viewModel.statusFilter !== "ALL"
              ? `Không tìm thấy ${selectedLabel.toLocaleLowerCase()} nào phù hợp với bộ lọc hiện tại.`
              : `Chưa có ${selectedLabel.toLocaleLowerCase()} nào trong hệ thống.`
          }
          action={
            viewModel.searchQuery || viewModel.statusFilter !== "ALL"
              ? {
                  label: "Xóa bộ lọc",
                  onClick: () => {
                    viewModel.setSearchQuery("");
                    viewModel.setStatusFilter("ALL");
                    setMobileCurrentPage(1);
                    forceRender();
                  },
                }
              : undefined
          }
        />
      ) : isMobile ? (
        <Stack tokens={{ childrenGap: 10 }}>
          {mobileRecords.map((item) => (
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
                <DefaultButton
                  text="Chỉnh sửa"
                  iconProps={{ iconName: "Edit" }}
                  styles={ACTION_EDIT_BUTTON_STYLES}
                  onClick={() => openForm({ kind: selectedKind, item })}
                />
                {selectedChildKind && selectedChildLabel && item.isActive && (
                  <DefaultButton
                    text={`Thêm ${selectedChildLabel.toLocaleLowerCase()}`}
                    ariaLabel={`Thêm ${selectedChildLabel.toLocaleLowerCase()} thuộc ${item.title}`}
                    iconProps={{ iconName: "Add" }}
                    styles={ACTION_CREATE_CHILD_BUTTON_STYLES}
                    onClick={() => openChildCreate(selectedKind, item)}
                  />
                )}
                <DefaultButton
                  text={item.isActive ? "Ngừng" : "Kích hoạt"}
                  iconProps={{ iconName: item.isActive ? "Blocked2" : "CheckMark" }}
                  styles={item.isActive ? ACTION_DEACTIVATE_BUTTON_STYLES : ACTION_ACTIVATE_BUTTON_STYLES}
                  disabled={viewModel.changingStatusId === item.id}
                  onClick={() => setStatusConfirmation({ kind: selectedKind, item, nextIsActive: !item.isActive })}
                />
                <IconButton
                  iconProps={{ iconName: "History" }}
                  styles={ACTION_HISTORY_BUTTON_STYLES}
                  title="Xem lịch sử thay đổi"
                  ariaLabel={`Xem lịch sử thay đổi ${item.title}`}
                  onClick={() => void openAudit(selectedKind, item)}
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
            items={records as TaxonomyRecord[]}
            columns={columns}
            loading={viewModel.isLoading}
            scrollMode="page"
            showPagination
            pageSize={ADM_TAXONOMY_PAGE_SIZE}
          />
        </div>
      )}

      {nextStep && !form && (
        <AdmTaxonomyNextStepPrompt
          step={nextStep.step}
          createdKindLabel={ADM_TAXONOMY_KIND_LABELS[nextStep.createdKind]}
          createdRecordTitle={nextStep.createdRecord.title}
          nextKindLabel={ADM_TAXONOMY_KIND_LABELS[nextStep.nextKind]}
          onContinue={continueToNextStep}
          onDismiss={() => setNextStep(undefined)}
        />
      )}

      {form && (
        <AdmTaxonomyFormDialog
          isOpen
          kind={form.kind}
          item={form.item}
          initialParentId={form.initialParentId}
          domains={viewModel.domains}
          specializations={viewModel.specializations}
          technologies={viewModel.technologies}
          isSaving={viewModel.isSaving}
          errorMessage={viewModel.errorMessage}
          onDismiss={dismissForm}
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

      <EmployeeCapabilityHistoryPanel
        state={auditViewModel}
        onDismiss={() => { auditViewModel.close(); forceRender(); }}
      />
    </Stack>
  );
};
