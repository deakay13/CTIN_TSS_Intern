import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  type IButtonStyles,
  type IDropdownOption,
  type IDropdownStyles,
  type ISearchBoxStyles,
  PrimaryButton,
  SearchBox,
  Stack,
} from "@fluentui/react";

import { SidePanel } from "@core/ui/SidePanel";
import formControlStyles from "@core/ui/styles/FormControls.module.scss";

import {
  EMPLOYEE_CAPABILITY_LEVELS,
  EMPLOYEE_CAPABILITY_REGIONS,
  EMPLOYEE_CAPABILITY_ROLES,
  type EmployeeCapabilityLevel,
  type EmployeeCapabilityRegion,
  type EmployeeCapabilityRole,
} from "../../domain/models/EmployeeCapability";
import { EmployeeCapabilityViewModel, type EmployeeCapabilityStatusFilter } from "../viewModels/EmployeeCapabilityViewModel";

export interface IEmployeeCapabilityFiltersProps {
  readonly viewModel: EmployeeCapabilityViewModel;
  readonly isMobile: boolean;
  readonly roleLabels: Readonly<Record<EmployeeCapabilityRole, string>>;
  readonly hasActiveFilters: boolean;
  readonly onFiltersChanged: () => void;
  readonly onResetFilters: () => void;
}

interface IActiveFilterChip {
  readonly id: string;
  readonly label: string;
  readonly onRemove: () => void;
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

const FILTER_CALLOUT_PROPS = { calloutMaxHeight: 260 };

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
  dropdownItemsWrapper: { maxHeight: 250, overflowY: "auto" },
  dropdownItem: { minHeight: 34, fontSize: "13px", selectors: { ":hover": { backgroundColor: "#f1f5f9" } } },
  dropdownItemSelected: {
    minHeight: 34,
    fontSize: "13px",
    backgroundColor: "#eff6ff",
    color: "#1d4ed8",
    fontWeight: 600,
    selectors: { ":hover": { backgroundColor: "#dbeafe" } },
  },
  dropdownOptionText: { fontSize: "13px", whiteSpace: "nowrap" },
  callout: {
    maxHeight: 260,
    minWidth: typeof width === "number" ? Math.max(width, calloutMinWidth) : calloutMinWidth,
    borderRadius: "8px",
    border: "1px solid #cbd5e1",
    boxShadow: "0 10px 25px rgba(15, 23, 42, 0.16)",
    overflow: "hidden",
  },
});

const filterTriggerButtonStyles = (isMobile: boolean): IButtonStyles => ({
  root: {
    width: isMobile ? "100%" : "auto",
    minWidth: isMobile ? "100%" : "160px",
    height: isMobile ? "44px" : "36px",
    minHeight: isMobile ? "44px" : "36px",
    padding: "0 14px",
    borderRadius: "8px",
    borderColor: "#94a3b8",
    backgroundColor: "#ffffff",
    color: "#334155",
    boxShadow: "0 1px 2px rgba(15, 23, 42, 0.06)",
    selectors: {
      ":hover": { borderColor: "#0078d4", backgroundColor: "#eff6ff", color: "#1d4ed8" },
      ":focus": { borderColor: "#0078d4", boxShadow: "0 0 0 3px rgba(0, 120, 212, 0.16)" },
    },
  },
  label: { fontSize: "13px", fontWeight: 600 },
  icon: { color: "#0078d4", fontSize: "15px" },
});

const filterChipButtonStyles = (isMobile: boolean): IButtonStyles => ({
  root: {
    minWidth: "auto",
    minHeight: isMobile ? "44px" : "32px",
    height: isMobile ? "44px" : "32px",
    padding: "0 10px",
    borderRadius: "999px",
    borderColor: "#bfdbfe",
    backgroundColor: "#ffffff",
    color: "#1e3a8a",
    selectors: {
      ":hover": { borderColor: "#60a5fa", backgroundColor: "#eff6ff", color: "#1d4ed8" },
      ":focus": { borderColor: "#0078d4", boxShadow: "0 0 0 2px rgba(0, 120, 212, 0.18)" },
    },
  },
  label: { fontSize: "12px", fontWeight: 600 },
  icon: { color: "#64748b", fontSize: "12px", marginLeft: 0, marginRight: "6px" },
});

const FILTER_PANEL_ACTION_STYLES: IButtonStyles = {
  root: { minHeight: "44px", borderRadius: "6px", flex: 1 },
};

export const EmployeeCapabilityFilters: React.FC<IEmployeeCapabilityFiltersProps> = ({
  viewModel,
  isMobile,
  roleLabels,
  hasActiveFilters,
  onFiltersChanged,
  onResetFilters,
}) => {
  const [isPanelOpen, setIsPanelOpen] = React.useState(false);
  const advancedFilterCount = [
    viewModel.regionFilter,
    viewModel.roleFilter,
    viewModel.levelFilter,
    viewModel.statusFilter !== "ALL" ? viewModel.statusFilter : undefined,
  ].filter(Boolean).length;
  const mobileFilterCount = advancedFilterCount
    + (viewModel.domainFilterId !== undefined ? 1 : 0)
    + (viewModel.specializationFilterId !== undefined ? 1 : 0);
  const panelFilterCount = isMobile ? mobileFilterCount : advancedFilterCount;
  const triggerText = `${isMobile ? "Bộ lọc" : "Bộ lọc nâng cao"}${panelFilterCount > 0 ? ` (${panelFilterCount})` : ""}`;
  const activeFilterChips: IActiveFilterChip[] = [];

  if (viewModel.searchQuery.trim()) {
    activeFilterChips.push({ id: "search", label: `Từ khóa: “${viewModel.searchQuery.trim()}”`, onRemove: () => { viewModel.setSearchQuery(""); onFiltersChanged(); } });
  }
  if (viewModel.domainFilterId !== undefined) {
    const domain = viewModel.snapshot.domains.find((item) => item.id === viewModel.domainFilterId);
    activeFilterChips.push({ id: "domain", label: `Lĩnh vực: ${domain?.title || viewModel.domainFilterId}`, onRemove: () => { viewModel.setDomainFilterId(undefined); onFiltersChanged(); } });
  }
  if (viewModel.specializationFilterId !== undefined) {
    const specialization = viewModel.snapshot.specializations.find((item) => item.id === viewModel.specializationFilterId);
    activeFilterChips.push({ id: "specialization", label: `Chuyên môn: ${specialization?.title || viewModel.specializationFilterId}`, onRemove: () => { viewModel.setSpecializationFilterId(undefined); onFiltersChanged(); } });
  }
  if (viewModel.regionFilter) {
    activeFilterChips.push({ id: "region", label: `Khu vực: ${viewModel.regionFilter}`, onRemove: () => { viewModel.setRegionFilter(undefined); onFiltersChanged(); } });
  }
  if (viewModel.roleFilter) {
    activeFilterChips.push({ id: "role", label: `Vai trò: ${roleLabels[viewModel.roleFilter]}`, onRemove: () => { viewModel.setRoleFilter(undefined); onFiltersChanged(); } });
  }
  if (viewModel.levelFilter) {
    activeFilterChips.push({ id: "level", label: `Cấp hỗ trợ: ${viewModel.levelFilter}`, onRemove: () => { viewModel.setLevelFilter(undefined); onFiltersChanged(); } });
  }
  if (viewModel.statusFilter !== "ALL") {
    activeFilterChips.push({ id: "status", label: `Trạng thái: ${viewModel.statusFilter === "Active" ? "Đang hoạt động" : "Đã ngừng"}`, onRemove: () => { viewModel.setStatusFilter("ALL"); onFiltersChanged(); } });
  }

  const renderDomainFilter = (): React.ReactElement => (
    <div className={formControlStyles.fieldGroup} style={isMobile ? undefined : { flex: "0 0 175px", minWidth: "160px" }}>
      <label className={formControlStyles.fieldLabel}>Lĩnh vực</label>
      <Dropdown
        ariaLabel="Lọc theo lĩnh vực"
        placeholder="Tất cả lĩnh vực"
        selectedKey={viewModel.domainFilterId}
        options={([{ key: "", text: "Tất cả lĩnh vực" } as IDropdownOption]).concat(viewModel.snapshot.domains.map((item) => ({ key: item.id, text: item.title })))}
        styles={dropdownStyles("100%", 240)}
        calloutProps={FILTER_CALLOUT_PROPS}
        onChange={(_, option) => { viewModel.setDomainFilterId(option?.key === "" ? undefined : Number(option?.key)); onFiltersChanged(); }}
      />
    </div>
  );

  const renderSpecializationFilter = (): React.ReactElement => (
    <div className={formControlStyles.fieldGroup} style={isMobile ? undefined : { flex: "0 0 190px", minWidth: "170px" }}>
      <label className={formControlStyles.fieldLabel}>Chuyên môn</label>
      <Dropdown
        ariaLabel="Lọc theo chuyên môn"
        placeholder="Tất cả chuyên môn"
        selectedKey={viewModel.specializationFilterId}
        options={([{ key: "", text: "Tất cả chuyên môn" } as IDropdownOption]).concat(viewModel.snapshot.specializations.filter((item) => viewModel.domainFilterId === undefined || item.domainId === viewModel.domainFilterId).map((item) => ({ key: item.id, text: item.title })))}
        styles={dropdownStyles("100%", 290)}
        calloutProps={FILTER_CALLOUT_PROPS}
        onChange={(_, option) => { viewModel.setSpecializationFilterId(option?.key === "" ? undefined : Number(option?.key)); onFiltersChanged(); }}
      />
    </div>
  );

  return (
    <>
      <Stack horizontal={!isMobile} wrap verticalAlign="end" tokens={{ childrenGap: 12 }} style={{ padding: "12px 16px", backgroundColor: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
        <div className={formControlStyles.fieldGroup} style={{ flex: isMobile ? undefined : "1 1 260px", minWidth: isMobile ? undefined : "220px", width: isMobile ? "100%" : undefined }}>
          <label className={formControlStyles.fieldLabel}>Tìm kiếm</label>
          <SearchBox ariaLabel="Tìm kiếm ma trận năng lực" placeholder="Tìm theo nhân sự, mã hoặc dự án" value={viewModel.searchQuery} styles={SEARCH_BOX_STYLES} onChange={(_, value) => { viewModel.setSearchQuery(value || ""); onFiltersChanged(); }} />
        </div>
        {!isMobile && <>{renderDomainFilter()}{renderSpecializationFilter()}</>}
        <div style={{ width: isMobile ? "100%" : "auto", marginLeft: isMobile ? 0 : "auto", alignSelf: "flex-end" }}>
          <DefaultButton text={triggerText} iconProps={{ iconName: "Filter" }} ariaLabel={`${triggerText}. Mở bảng chọn bộ lọc`} styles={filterTriggerButtonStyles(isMobile)} onClick={() => setIsPanelOpen(true)} />
        </div>
      </Stack>

      {activeFilterChips.length > 0 && (
        <Stack horizontal wrap verticalAlign="center" tokens={{ childrenGap: 8 }} aria-label="Các bộ lọc đang áp dụng" style={{ padding: "8px 12px", backgroundColor: "#f1f5f9", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
          <span style={{ fontSize: "13px", fontWeight: 600, color: "#475569" }}>Đang lọc theo:</span>
          {activeFilterChips.map((chip) => (
            <DefaultButton key={chip.id} text={chip.label} iconProps={{ iconName: "Cancel" }} ariaLabel={`Xóa bộ lọc ${chip.label}`} styles={filterChipButtonStyles(isMobile)} onClick={chip.onRemove} />
          ))}
          <DefaultButton text="Xóa tất cả" iconProps={{ iconName: "ClearFilter" }} ariaLabel="Xóa tất cả bộ lọc" onClick={onResetFilters} styles={{ root: { minHeight: isMobile ? "44px" : "32px", height: isMobile ? "44px" : "32px", border: "none", background: "transparent", color: "#0078d4" }, label: { fontSize: "12px", fontWeight: 600 } }} />
        </Stack>
      )}

      <SidePanel
        isOpen={isPanelOpen}
        onClose={() => setIsPanelOpen(false)}
        title={isMobile ? "Bộ lọc" : "Bộ lọc nâng cao"}
        headerIcon="Filter"
        width="narrow"
        allowFullscreen={true}
        footer={(
          <Stack horizontal tokens={{ childrenGap: 8 }} style={{ width: "100%" }}>
            <DefaultButton text="Xóa bộ lọc" iconProps={{ iconName: "ClearFilter" }} disabled={!hasActiveFilters} styles={FILTER_PANEL_ACTION_STYLES} onClick={onResetFilters} />
            <PrimaryButton text="Xong" iconProps={{ iconName: "CheckMark" }} styles={FILTER_PANEL_ACTION_STYLES} onClick={() => setIsPanelOpen(false)} />
          </Stack>
        )}
      >
        <Stack tokens={{ childrenGap: 16 }}>
          {isMobile && <>{renderDomainFilter()}{renderSpecializationFilter()}</>}
          <div className={formControlStyles.fieldGroup}>
            <label className={formControlStyles.fieldLabel}>Khu vực</label>
            <Dropdown ariaLabel="Lọc theo khu vực" placeholder="Tất cả khu vực" selectedKey={viewModel.regionFilter} options={[{ key: "", text: "Tất cả khu vực" }].concat(EMPLOYEE_CAPABILITY_REGIONS.map((item) => ({ key: item, text: item })))} styles={dropdownStyles("100%", 200)} calloutProps={FILTER_CALLOUT_PROPS} onChange={(_, option) => { viewModel.setRegionFilter(option?.key === "" ? undefined : option?.key as EmployeeCapabilityRegion); onFiltersChanged(); }} />
          </div>
          <div className={formControlStyles.fieldGroup}>
            <label className={formControlStyles.fieldLabel}>Vai trò</label>
            <Dropdown ariaLabel="Lọc theo vai trò" placeholder="Tất cả vai trò" selectedKey={viewModel.roleFilter} options={[{ key: "", text: "Tất cả vai trò" }].concat(EMPLOYEE_CAPABILITY_ROLES.map((item) => ({ key: item, text: roleLabels[item] })))} styles={dropdownStyles("100%", 220)} calloutProps={FILTER_CALLOUT_PROPS} onChange={(_, option) => { viewModel.setRoleFilter(option?.key === "" ? undefined : option?.key as EmployeeCapabilityRole); onFiltersChanged(); }} />
          </div>
          <div className={formControlStyles.fieldGroup}>
            <label className={formControlStyles.fieldLabel}>Cấp hỗ trợ</label>
            <Dropdown ariaLabel="Lọc theo cấp hỗ trợ" placeholder="Tất cả cấp" selectedKey={viewModel.levelFilter} options={[{ key: "", text: "Tất cả cấp" }].concat(EMPLOYEE_CAPABILITY_LEVELS.map((item) => ({ key: item, text: item })))} styles={dropdownStyles("100%", 180)} calloutProps={FILTER_CALLOUT_PROPS} onChange={(_, option) => { viewModel.setLevelFilter(option?.key === "" ? undefined : option?.key as EmployeeCapabilityLevel); onFiltersChanged(); }} />
          </div>
          <div className={formControlStyles.fieldGroup}>
            <label className={formControlStyles.fieldLabel}>Trạng thái</label>
            <Dropdown ariaLabel="Lọc theo trạng thái" selectedKey={viewModel.statusFilter} options={STATUS_OPTIONS} styles={dropdownStyles("100%", 200)} calloutProps={FILTER_CALLOUT_PROPS} onChange={(_, option) => { viewModel.setStatusFilter((option?.key || "ALL") as EmployeeCapabilityStatusFilter); onFiltersChanged(); }} />
          </div>
        </Stack>
      </SidePanel>
    </>
  );
};
