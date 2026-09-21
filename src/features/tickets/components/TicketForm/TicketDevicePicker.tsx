import * as React from "react";
import { Callout, DirectionalHint, Icon } from "@fluentui/react";

import { cx } from "@core/helper/cx";
import { useDebounce } from "@core/hooks";
import controlStyles from "@core/ui/styles/FormControls.module.scss";
import type { ITicketDeviceOption } from "./TicketScopeFields";

export interface ITicketDeviceOptionPage {
  options: readonly ITicketDeviceOption[];
  nextLink?: string;
}

export interface ITicketDevicePickerProps {
  projectId?: number;
  value?: number;
  selectedOption?: ITicketDeviceOption;
  className?: string;
  disabled?: boolean;
  error?: string;
  isLoading?: boolean;
  loadOptions(keyword: string, nextLink?: string): Promise<ITicketDeviceOptionPage>;
  onChange(option: ITicketDeviceOption): void;
}

const LOAD_MORE_THRESHOLD_PX = 24;

type DevicePickerLoadMode = "initial" | "search" | "retry" | "load_more";
type DevicePickerLoadPhase = "start" | "success" | "stale" | "error";

const logDevicePickerLoad = (payload: {
  phase: DevicePickerLoadPhase;
  mode: DevicePickerLoadMode;
  requestId: number;
  projectId?: number;
  keyword: string;
  nextLink?: string;
  returnedCount?: number;
  resultingNextLink?: string;
  durationMs?: number;
  error?: string;
}): void => {
  console.info(JSON.stringify({
    event: "TICKET_DEVICE_PICKER_LOAD",
    ...payload,
  }));
};

const mergeOptions = (
  current: readonly ITicketDeviceOption[],
  incoming: readonly ITicketDeviceOption[],
): ITicketDeviceOption[] => {
  const byId = new Map<number, ITicketDeviceOption>();
  current.forEach((option) => byId.set(option.id, option));
  incoming.forEach((option) => byId.set(option.id, option));
  return Array.from(byId.values());
};

export const TicketDevicePicker: React.FC<ITicketDevicePickerProps> = ({
  projectId,
  value,
  selectedOption,
  className,
  disabled = false,
  error: fieldError,
  isLoading: isExternalLoading = false,
  loadOptions,
  onChange,
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [options, setOptions] = React.useState<ITicketDeviceOption[]>([]);
  const [nextLink, setNextLink] = React.useState<string>();
  const [isLoading, setIsLoading] = React.useState(false);
  const [isLoadingMore, setIsLoadingMore] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string>();
  const requestVersionRef = React.useRef(0);
  const requestSequenceRef = React.useRef(0);
  const isLoadingMoreRef = React.useRef(false);
  const loadOptionsRef = React.useRef(loadOptions);
  const controlRef = React.useRef<HTMLButtonElement>(null);
  const inputIdRef = React.useRef(`ticket-device-${Math.random().toString(36).slice(2)}`);
  loadOptionsRef.current = loadOptions;
  // An empty search (e.g. clearing the box) restores the initial page and should not
  // wait out a debounce; only an active keystroke search is throttled.
  const debouncedSearchTerm = useDebounce(searchTerm, searchTerm ? 300 : 0);

  const loadFirstPage = React.useCallback(async (mode: Exclude<DevicePickerLoadMode, "load_more">): Promise<void> => {
    const requestVersion = ++requestVersionRef.current;
    const requestId = ++requestSequenceRef.current;
    const startedAt = Date.now();
    logDevicePickerLoad({ phase: "start", mode, requestId, projectId, keyword: debouncedSearchTerm });
    setIsLoading(true);
    setLoadError(undefined);
    try {
      const page = await loadOptionsRef.current(debouncedSearchTerm);
      const isCurrent = requestVersion === requestVersionRef.current;
      logDevicePickerLoad({
        phase: isCurrent ? "success" : "stale",
        mode,
        requestId,
        projectId,
        keyword: debouncedSearchTerm,
        returnedCount: page.options.length,
        resultingNextLink: page.nextLink,
        durationMs: Date.now() - startedAt,
      });
      if (!isCurrent) return;
      setOptions(page.options.slice());
      setNextLink(page.nextLink);
    } catch (reason) {
      logDevicePickerLoad({
        phase: "error",
        mode,
        requestId,
        projectId,
        keyword: debouncedSearchTerm,
        durationMs: Date.now() - startedAt,
        error: reason instanceof Error ? reason.message : String(reason),
      });
      if (requestVersion === requestVersionRef.current) {
        setOptions([]);
        setNextLink(undefined);
        setLoadError("Không thể tải danh sách thiết bị. Vui lòng thử lại.");
      }
    } finally {
      if (requestVersion === requestVersionRef.current) setIsLoading(false);
    }
  }, [projectId, debouncedSearchTerm]);

  React.useEffect(() => {
    requestVersionRef.current += 1;
    isLoadingMoreRef.current = false;
    setIsOpen(false);
    setSearchTerm("");
    setOptions([]);
    setNextLink(undefined);
    setIsLoading(false);
    setIsLoadingMore(false);
    setLoadError(undefined);
  }, [projectId]);

  React.useEffect(() => {
    if (!isOpen || disabled) return;
    const mode: Exclude<DevicePickerLoadMode, "load_more"> = debouncedSearchTerm ? "search" : "initial";
    void loadFirstPage(mode);
  }, [disabled, isOpen, loadFirstPage, debouncedSearchTerm]);

  const loadNextPage = React.useCallback(async (): Promise<void> => {
    if (!nextLink || isLoading || isLoadingMore || isLoadingMoreRef.current) return;
    const requestVersion = requestVersionRef.current;
    const requestId = ++requestSequenceRef.current;
    const startedAt = Date.now();
    isLoadingMoreRef.current = true;
    logDevicePickerLoad({ phase: "start", mode: "load_more", requestId, projectId, keyword: debouncedSearchTerm, nextLink });
    setIsLoadingMore(true);
    try {
      const page = await loadOptionsRef.current(debouncedSearchTerm, nextLink);
      const isCurrent = requestVersion === requestVersionRef.current;
      logDevicePickerLoad({
        phase: isCurrent ? "success" : "stale",
        mode: "load_more",
        requestId,
        projectId,
        keyword: debouncedSearchTerm,
        nextLink,
        returnedCount: page.options.length,
        resultingNextLink: page.nextLink,
        durationMs: Date.now() - startedAt,
      });
      if (!isCurrent) return;
      setOptions((current) => mergeOptions(current, page.options));
      setNextLink(page.nextLink);
    } catch (reason) {
      logDevicePickerLoad({
        phase: "error",
        mode: "load_more",
        requestId,
        projectId,
        keyword: debouncedSearchTerm,
        nextLink,
        durationMs: Date.now() - startedAt,
        error: reason instanceof Error ? reason.message : String(reason),
      });
      if (requestVersion === requestVersionRef.current) {
        setLoadError("Không thể tải thêm thiết bị. Vui lòng thử lại.");
      }
    } finally {
      isLoadingMoreRef.current = false;
      if (requestVersion === requestVersionRef.current) setIsLoadingMore(false);
    }
  }, [isLoading, isLoadingMore, nextLink, projectId, debouncedSearchTerm]);

  const handleScroll = (event: React.UIEvent<HTMLDivElement>): void => {
    const container = event.currentTarget;
    const remaining = container.scrollHeight - container.scrollTop - container.clientHeight;
    if (remaining <= LOAD_MORE_THRESHOLD_PX) void loadNextPage();
  };

  const currentOption = options.find((option) => option.id === value) || selectedOption;
  const placeholder = (isLoading || isExternalLoading)
    ? "Đang tải danh sách thiết bị..."
    : projectId
      ? "Không bắt buộc"
      : "Vui lòng chọn Dự án trước";

  return (
    <div className={`${controlStyles.fieldGroup}${className ? ` ${className}` : ""}`}>
      <label className={controlStyles.fieldLabel} htmlFor={inputIdRef.current}>Thiết bị</label>
      <div className={controlStyles.dropdownField}>
        <button
          ref={controlRef}
          id={inputIdRef.current}
          type="button"
          className={cx(
            controlStyles,
            "dropdownControl",
            isOpen && "dropdownControlOpen",
            disabled && "dropdownControlDisabled",
            fieldError && "inputControlError",
          )}
          disabled={disabled}
          onClick={() => { if (!disabled) setIsOpen((current) => !current); }}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-label="Chọn thiết bị"
        >
          <span className={cx(controlStyles, "dropdownValue", !currentOption && "dropdownPlaceholder")}>
            {currentOption?.label || placeholder}
          </span>
          <Icon iconName={isOpen ? "ChevronUp" : "ChevronDown"} className={controlStyles.dropdownArrow} />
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
            <div
              className={controlStyles.memberSuggestions}
              role="listbox"
              style={{ position: "static", maxHeight: 260, padding: "8px 0" }}
              onScroll={handleScroll}
            >
              <input
                type="search"
                className={controlStyles.inputControl}
                placeholder="Tìm theo mã, tên hoặc số sê-ri..."
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Escape") return;
                  event.preventDefault();
                  setIsOpen(false);
                  controlRef.current?.focus();
                }}
                aria-label="Tìm thiết bị"
                style={{ border: "none", borderBottom: "1px solid rgba(148, 163, 184, 0.28)", borderRadius: 0 }}
                autoFocus
              />

              {isLoading && <div className={controlStyles.memberSuggestionLoading}>Đang tải thiết bị...</div>}
              {!isLoading && loadError && (
                <div className={controlStyles.memberSuggestionLoading} role="alert">
                  {loadError} <button type="button" onClick={() => void loadFirstPage("retry")}>Tải lại</button>
                </div>
              )}
              {!isLoading && !loadError && options.length === 0 && (
                <div className={controlStyles.memberSuggestionLoading}>Không có thiết bị phù hợp trong dự án này.</div>
              )}
              {options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={cx(controlStyles, "memberSuggestionItem", option.id === value && "dropdownOptionSelected")}
                  onClick={() => { onChange(option); setIsOpen(false); setSearchTerm(""); }}
                  role="option"
                  aria-selected={option.id === value}
                  style={{ display: "block", textAlign: "left" }}
                >
                  <span style={{ display: "block" }}>{option.label}</span>
                  {option.serial && <span style={{ display: "block", marginTop: 2, color: "#605e5c", fontSize: 12 }}>SN: {option.serial}</span>}
                </button>
              ))}
              {isLoadingMore && <div className={controlStyles.memberSuggestionLoading}>Đang tải thêm thiết bị...</div>}
            </div>
          </Callout>
        )}
      </div>
      {fieldError && <span className={controlStyles.fieldError}>{fieldError}</span>}
    </div>
  );
};
