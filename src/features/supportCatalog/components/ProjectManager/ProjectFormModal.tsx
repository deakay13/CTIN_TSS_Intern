import * as React from "react";
import Modal from "@core/ui/Modal/Modal";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DateField from "@core/ui/DateField/DateField";
import FeatureDropdownField2 from "../FeatureDropdownField2";
import { InlineAlert } from "@core/ui/InlineAlert";
import { parseDateFilter } from "../../helpers/utils";
import { type IProjectFormValues } from "../../viewmodels/useProjectForm";
import { type ISupportCategory } from "../../models/ISupportCategory";
import { MdmLockedRelationField } from "../../ui/MdmLockedRelationField";
import { type IProjectCreationContext } from "../../viewmodels/useProjectForm";
import { Callout, ComboBox, DirectionalHint, Icon } from "@fluentui/react";
import styles from "@core/ui/styles/FormControls.module.scss";
import { cx } from "@core/helper/cx";

export interface IProjectFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingId?: number;
  draft: IProjectFormValues;
  setDraft: React.Dispatch<React.SetStateAction<IProjectFormValues>>;
  formError?: string;
  vmError?: string;
  isSaving: boolean;
  onSubmit: (e: React.FormEvent) => void;
  isMobile: boolean;
  isTablet: boolean;
  dynamicCategories: readonly ISupportCategory[];
  dynamicDeviceOptions: any[];
  dynamicPoOptions: any[];
  dynamicVendorOptions: any[];
  dynamicSlaOptions: any[];
  isSlaOptionsLoading: boolean;
  slaOptionsError?: string;
  onRetrySlaOptions: () => void | Promise<void>;
  loadDeviceOptions?: (keyword: string, selectedIds: readonly string[], nextLink?: string) => Promise<{ options: any[]; nextLink?: string }>;
  creationContext?: IProjectCreationContext;
}

interface IProjectDeviceOption {
  key: string;
  text: string;
}

export const getProjectPrimaryGridColumns = (isMobile: boolean, isTablet: boolean): string =>
  isMobile ? "1fr" : isTablet ? "repeat(2, 1fr)" : "repeat(3, 1fr)";

export const getProjectDateGridColumns = (isMobile: boolean): string =>
  isMobile ? "1fr" : "repeat(2, 1fr)";

function getFieldError(error: string | undefined, keywords: string[]): string | undefined {
  if (!error || !keywords.some((keyword) => error.includes(keyword))) return undefined;
  return error;
}

interface IProjectDevicePickerProps {
  options: IProjectDeviceOption[];
  value: string[];
  onChange: (value: string[]) => void;
  loadOptions?: (keyword: string, selectedIds: readonly string[], nextLink?: string) => Promise<{ options: any[]; nextLink?: string }>;
}

const DeviceLoadMoreSentinel: React.FC<{ onVisible: () => void }> = ({ onVisible }) => {
  const sentinelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!sentinelRef.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) onVisible();
    });
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [onVisible]);

  return <div ref={sentinelRef} style={{ height: "1px" }} aria-hidden="true" />;
};

const ProjectDevicePicker: React.FC<IProjectDevicePickerProps> = ({ options, value, onChange, loadOptions }) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [loadedOptions, setLoadedOptions] = React.useState<IProjectDeviceOption[]>(options);
  const [nextLink, setNextLink] = React.useState<string>();
  const [isLoadingMore, setIsLoadingMore] = React.useState(false);
  const valueRef = React.useRef(value);
  const controlRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    valueRef.current = value;
  }, [value]);

  React.useEffect(() => {
    setLoadedOptions((current) => {
      const merged = new Map<string, IProjectDeviceOption>();
      current.concat(options).forEach((option) => merged.set(String(option.key), option));
      return Array.from(merged.values());
    });
  }, [options]);

  React.useEffect(() => {
    if (!loadOptions) return;
    const timer = window.setTimeout(() => {
      if (searchTerm.trim().length > 0 && searchTerm.trim().length < 2) return;
      loadOptions(searchTerm, valueRef.current)
        .then((page) => {
          const mapped: IProjectDeviceOption[] = page.options.map((option) => ({ key: String(option.value), text: option.label }));
          setLoadedOptions((current) => {
            const merged = new Map<string, IProjectDeviceOption>();
            mapped.forEach((option) => merged.set(String(option.key), option));
            return Array.from(merged.values()).concat(current.filter((option) => !merged.has(String(option.key))));
          });
          setNextLink(page.nextLink);
        })
        .catch(() => {});
    }, searchTerm ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [loadOptions, searchTerm]);

  const loadNextPage = React.useCallback(() => {
    if (!loadOptions || !nextLink || isLoadingMore) return;
    setIsLoadingMore(true);
    loadOptions(searchTerm, valueRef.current, nextLink)
      .then((page) => {
        const mapped: IProjectDeviceOption[] = page.options.map((option) => ({ key: String(option.value), text: option.label }));
        setLoadedOptions((current) => {
          const merged = new Map(current.map((option) => [String(option.key), option]));
          mapped.forEach((option) => merged.set(String(option.key), option));
          return Array.from(merged.values());
        });
        setNextLink(page.nextLink);
      })
      .catch(() => {})
      .finally(() => setIsLoadingMore(false));
  }, [isLoadingMore, loadOptions, nextLink, searchTerm]);

  return <div style={{ minWidth: 0 }}>
    <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 600, color: "#374151" }}>
      Thiết bị
    </label>
    <div style={{ position: "relative" }}>
      <ComboBox
        style={{ visibility: "hidden", position: "absolute", inset: 0, pointerEvents: "none" }}
        multiSelect
        allowFreeform
        autoComplete="on"
        placeholder="Chọn thiết bị..."
        ariaLabel="Chọn thiết bị"
        options={loadedOptions}
        selectedKey={value}
        onInputValueChange={setSearchTerm}
        onScrollToItem={(index) => {
          if (index >= loadedOptions.length - 5) loadNextPage();
        }}
        onRenderLowerContent={() => nextLink ? <DeviceLoadMoreSentinel onVisible={loadNextPage} /> : null}
        onMenuOpen={() => setIsOpen(true)}
        onMenuDismissed={() => setIsOpen(false)}
        onChange={(_, option) => {
          if (!option) return;
          const next = option.selected
            ? Array.from(new Set(value.concat(String(option.key))))
            : value.filter((deviceId) => deviceId !== String(option.key));
          onChange(next);
        }}
        styles={{
          root: {
            width: "100%",
            height: "32px",
            minHeight: "32px",
            border: "1px solid rgba(176, 190, 197, 0.5)",
            borderRadius: "8px",
            background: "rgba(248, 250, 252, 0.85)",
            boxSizing: "border-box",
          },
          container: { width: "100%", height: "32px" },
          input: {
            height: "30px",
            minHeight: "30px",
            padding: "6px 30px 6px 12px",
            border: "none",
            background: "transparent",
            fontSize: "14px",
            color: "#1f2937",
          },
          rootFocused: {
            borderColor: "rgba(0, 120, 212, 0.45)",
            boxShadow: "0 0 0 3px rgba(0, 120, 212, 0.15)",
            background: "#ffffff",
          },
          rootHovered: { borderColor: "rgba(176, 190, 197, 0.8)", background: "#ffffff" },
          optionsContainer: {
            maxHeight: "220px",
            overflowY: "auto",
            scrollbarWidth: "thin",
            scrollbarColor: "#cbd5e1 transparent",
            selectors: {
              "::-webkit-scrollbar": { width: "6px", height: "6px" },
              "::-webkit-scrollbar-button": { display: "none" },
              "::-webkit-scrollbar-track": { background: "transparent" },
              "::-webkit-scrollbar-thumb": { background: "#cbd5e1", borderRadius: "4px" },
              "::-webkit-scrollbar-thumb:hover": { background: "#0078d4" },
            },
          },
        }}
        calloutProps={{
          styles: {
            calloutMain: {
              maxWidth: "min(100%, 520px)",
            },
          },
        }}
      />
      <button
        ref={controlRef}
        type="button"
        className={cx(styles, "dropdownControl", isOpen && "dropdownControlOpen")}
        onClick={() => setIsOpen((open) => !open)}
        aria-label="Chọn thiết bị"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className={cx(styles, "dropdownValue", value.length === 0 && "dropdownPlaceholder")}>
          {value.length > 0 ? `Đã chọn ${value.length} thiết bị` : "Chọn thiết bị..."}
        </span>
        <Icon iconName="ChevronDown" className={cx(styles, "dropdownArrow", isOpen && "dropdownArrowOpen")} />
      </button>
      {isOpen && (
        <Callout
          target={controlRef.current}
          onDismiss={() => { setIsOpen(false); setSearchTerm(""); }}
          directionalHint={DirectionalHint.bottomLeftEdge}
          directionalHintFixed
          calloutWidth={controlRef.current?.clientWidth}
          setInitialFocus={false}
          styles={{ calloutMain: { maxWidth: "calc(100vw - 24px)", borderRadius: 8 } }}
        >
          <div className={styles.memberSuggestions} role="listbox" style={{ position: "static", maxHeight: 260, padding: "8px 0" }}>
            <input
              type="text"
              className={styles.inputControl}
              placeholder="Tìm kiếm thiết bị..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              style={{ border: "none", borderBottom: "1px solid rgba(148, 163, 184, 0.28)", borderRadius: 0 }}
              autoFocus
            />
            {loadedOptions.map((option) => {
              const isSelected = value.includes(option.key);
              return <button
                key={option.key}
                type="button"
                className={cx(styles, "memberSuggestionItem", isSelected && "dropdownOptionSelected")}
                onClick={() => onChange(isSelected ? value.filter((id) => id !== option.key) : value.concat(option.key))}
                role="option"
                aria-selected={isSelected}
              >
                <input type="checkbox" checked={isSelected} readOnly style={{ margin: "0 8px 0 0" }} />
                <span>{option.text}</span>
              </button>;
            })}
            {nextLink && <DeviceLoadMoreSentinel onVisible={loadNextPage} />}
            {isLoadingMore && <div className={styles.memberSuggestionLoading}>Đang tải thêm thiết bị...</div>}
          </div>
        </Callout>
      )}
      {false && !isOpen && value.length > 0 && (
        <span
          style={{
            position: "absolute",
            left: "8px",
            right: "32px",
            top: "1px",
            bottom: "1px",
            display: "flex",
            alignItems: "center",
            paddingLeft: "4px",
            background: "#fff",
            color: "#1f2937",
            fontSize: "14px",
            pointerEvents: "none",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          Đã chọn {value.length} thiết bị
        </span>
      )}
    </div>
  </div>;
};

export const ProjectFormModal: React.FC<IProjectFormModalProps> = ({
  isOpen, onClose, editingId, draft, setDraft, formError, vmError, isSaving, onSubmit,
  isMobile, isTablet, dynamicCategories, dynamicDeviceOptions, dynamicPoOptions, dynamicVendorOptions,
  dynamicSlaOptions, isSlaOptionsLoading, slaOptionsError, onRetrySlaOptions, loadDeviceOptions, creationContext
}) => {
  const [validationAttempted, setValidationAttempted] = React.useState(false);
  const fieldErrors = {
    code: validationAttempted && !draft.code.trim() ? "Vui lòng nhập Mã dự án." : getFieldError(formError, ["Mã dự án", "Mã Dự án"]),
    name: validationAttempted && !draft.projectName.trim() ? "Vui lòng nhập Tên dự án." : getFieldError(formError, ["Tên dự án", "Tên Dự án"]),
    customer: validationAttempted && !draft.customerName ? "Vui lòng chọn Khách hàng." : getFieldError(formError, ["Khách hàng"]),
  };
  const hasInlineErrors = Object.values(fieldErrors).some(Boolean);
  const handleSubmit = (event: React.FormEvent) => {
    setValidationAttempted(true);
    onSubmit(event);
  };

  React.useEffect(() => {
    if (!isOpen) setValidationAttempted(false);
  }, [isOpen]);

  const activeCustomerOptions = React.useMemo(() => {
    return dynamicCategories
      .filter((c) => c.isActive !== false)
      .map((c) => ({ value: String(c.id), label: `${c.code} - ${c.name}` }));
  }, [dynamicCategories]);

  const deviceOptions = React.useMemo<IProjectDeviceOption[]>(() => dynamicDeviceOptions.map((option) => ({
    key: String(option.value),
    text: option.label,
  })), [dynamicDeviceOptions]);

  const slaOptions = React.useMemo(() => [
    { value: "", label: "Không sử dụng SLA mặc định" },
    ...dynamicSlaOptions,
  ], [dynamicSlaOptions]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingId ? "Cập nhật Dự án" : "Thêm mới Dự án"}
      size={isMobile ? "fullscreen" : isTablet ? "medium" : "large"}
      headerIcon={editingId ? "Edit" : "Add"}
      closeOnOverlayClick={false}
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
          <ActionButton
            variant="full"
            iconName="Save"
            label={isSaving ? "Đang lưu..." : editingId ? "Cập nhật" : "Lưu Dự án"}
            disabled={isSaving}
            buttonType="submit"
            onClick={() => {
              const form = document.getElementById("project-modal-form") as HTMLFormElement;
              if (form) form.requestSubmit();
            }}
          />
        </div>
      }
    >
      {(vmError || (formError && !hasInlineErrors)) && (
        <div style={{ marginBottom: "16px" }}>
          <InlineAlert type="error" message={formError || vmError || ""} />
        </div>
      )}

      <form id="project-modal-form" onSubmit={handleSubmit}>
        <div data-testid="project-primary-fields" style={{ display: "grid", gridTemplateColumns: getProjectPrimaryGridColumns(isMobile, isTablet), gap: "16px", marginBottom: "16px" }}>
          <CustomTextField label="Mã dự án" required value={draft.code} error={fieldErrors.code} placeholder="VD: PRJ-2026-001" onChange={(val) => setDraft((c) => ({ ...c, code: val }))} disabled={!!editingId} />
          <CustomTextField label="Tên dự án" required value={draft.projectName} error={fieldErrors.name} placeholder="VD: Bảo trì hệ thống 2026" onChange={(val) => setDraft((c) => ({ ...c, projectName: val }))} />
          
          {creationContext ? (
            <MdmLockedRelationField
              label="Khách hàng"
              value={`${creationContext.customerCode} - ${creationContext.customerName}`}
            />
          ) : (
            <FeatureDropdownField2
              label="Khách hàng"
              required
              searchable
              placeholder="Chọn khách hàng..."
              value={draft.customerName}
              options={activeCustomerOptions}
              error={fieldErrors.customer}
              onChange={(val) => setDraft((c) => ({ ...c, customerName: val || "" }))}
            />
          )}

          <ProjectDevicePicker
            options={deviceOptions}
            value={draft.deviceIds}
            loadOptions={loadDeviceOptions}
            onChange={(val) => setDraft((c) => ({
              ...c,
              deviceIds: val,
              deviceId: val[0] || "",
            }))}
          />
          
          <FeatureDropdownField2
            label="Đơn hàng (PO)"
            searchable
            placeholder="Chọn PO..."
            value={draft.poId}
            options={dynamicPoOptions}
            onChange={(val) => setDraft((c) => ({ ...c, poId: val || "" }))}
          />
          
          <FeatureDropdownField2
            label="Vendor"
            searchable
            placeholder="Chọn Vendor..."
            value={draft.vendorId}
            options={dynamicVendorOptions}
            onChange={(val) => setDraft((c) => ({ ...c, vendorId: val || "" }))}
          />

          <div style={{ minWidth: 0 }}>
            <FeatureDropdownField2
              label="SLA mặc định"
              searchable
              placeholder={isSlaOptionsLoading ? "Đang tải SLA..." : "SLA mặc định"}
              value={draft.slaDefinitionId}
              options={slaOptions}
              menuMaxHeight={184}
              disabled={isSlaOptionsLoading || Boolean(slaOptionsError)}
              onChange={(val) => setDraft((c) => ({ ...c, slaDefinitionId: val || "" }))}
            />
            {slaOptionsError && (
              <div style={{ marginTop: "8px" }}>
                <InlineAlert type="error" message={slaOptionsError} />
                <div style={{ marginTop: "8px" }}>
                  <ActionButton
                    variant="ghost"
                    size="small"
                    iconName="Refresh"
                    label="Tải lại SLA"
                    onClick={onRetrySlaOptions}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
        
        <div data-testid="project-date-fields" style={{ display: "grid", gridTemplateColumns: getProjectDateGridColumns(isMobile), gap: "16px", marginBottom: "16px" }}>
          <DateField
            label="Bắt đầu Service"
            value={draft.customerServiceStartAt}
            error={getFieldError(formError, ["Thời hạn Service", "ngày bắt đầu dịch vụ"])}
            onChange={(val) => setDraft((c) => ({ ...c, customerServiceStartAt: val }))}
          />
          
          <DateField
            label="Kết thúc Service"
            value={draft.customerServiceEndAt}
            error={getFieldError(formError, ["Thời hạn Service", "ngày kết thúc dịch vụ"])}
            minDate={parseDateFilter(draft.customerServiceStartAt) ? new Date(parseDateFilter(draft.customerServiceStartAt)!.getTime() + 86400000) : undefined}
            onChange={(val) => setDraft((c) => ({ ...c, customerServiceEndAt: val }))}
          />

          <DateField
            label="Bắt đầu Cung cấp"
            value={draft.vendorServiceStartAt}
            error={getFieldError(formError, ["Thời hạn Sup"])}
            onChange={(val) => setDraft((c) => ({ ...c, vendorServiceStartAt: val }))}
          />
          
          <DateField
            label="Kết thúc Cung cấp"
            value={draft.vendorServiceEndAt}
            error={getFieldError(formError, ["Thời hạn Sup"])}
            minDate={parseDateFilter(draft.vendorServiceStartAt) ? new Date(parseDateFilter(draft.vendorServiceStartAt)!.getTime() + 86400000) : undefined}
            onChange={(val) => setDraft((c) => ({ ...c, vendorServiceEndAt: val }))}
          />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "16px", marginBottom: "16px" }}>
          <CustomTextField label="Cảnh báo Khách hàng" value={draft.customerWarning} onChange={(val) => setDraft((c) => ({ ...c, customerWarning: val }))} />
          <CustomTextField label="Cảnh báo Vendor" value={draft.vendorWarning} onChange={(val) => setDraft((c) => ({ ...c, vendorWarning: val }))} />
        </div>
      </form>
    </Modal>
  );
};
