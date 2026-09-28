import * as React from "react";
import { Callout, DirectionalHint, Icon } from "@fluentui/react";
import { useDebounce } from "@core/hooks";
import {
  isSupportDataAccessError,
  toSupportDataAccessMessage,
} from "@features/supportCore";

export interface IAdmProjectPickerItem {
  readonly id: number;
  readonly code: string;
  readonly title: string;
}

export interface IAdmProjectPickerPage {
  readonly items: readonly IAdmProjectPickerItem[];
  readonly nextLink?: string;
}

export interface IAdmProjectPickerProps {
  readonly label?: string;
  readonly value?: number;
  readonly selectedProject?: IAdmProjectPickerItem;
  readonly disabled?: boolean;
  readonly placeholder?: string;
  readonly errorMessage?: string;
  loadOptions(keyword: string, nextLink?: string): Promise<IAdmProjectPickerPage>;
  onChange(projectId?: number): void;
}

const SEARCH_DEBOUNCE_MS = 300;

const removeVietnameseTones = (str: string): string => str
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/đ/g, "d")
  .replace(/Đ/g, "D");

const displayProject = (code: string, title: string): string => {
  if (!code || code === title) return title || "";
  return `${code} — ${title}`;
};

const mergeOptions = (
  current: readonly IAdmProjectPickerItem[],
  incoming: readonly IAdmProjectPickerItem[],
): IAdmProjectPickerItem[] => {
  const byId = new Map<number, IAdmProjectPickerItem>();
  current.forEach((item) => byId.set(item.id, item));
  incoming.forEach((item) => byId.set(item.id, item));
  return Array.from(byId.values());
};

const LoadMoreSentinel: React.FC<{ onVisible: () => void }> = ({ onVisible }) => {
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

export const AdmProjectPicker: React.FC<IAdmProjectPickerProps> = ({
  label = "Dự án",
  value,
  selectedProject,
  disabled = false,
  placeholder = "Áp dụng cho mọi dự án",
  errorMessage,
  loadOptions,
  onChange,
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [options, setOptions] = React.useState<IAdmProjectPickerItem[]>([]);
  const [selectedOption, setSelectedOption] = React.useState<IAdmProjectPickerItem>();
  const [nextLink, setNextLink] = React.useState<string>();
  const [isLoading, setIsLoading] = React.useState(false);
  const [isLoadingMore, setIsLoadingMore] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string>();
  const controlRef = React.useRef<HTMLDivElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const loadOptionsRef = React.useRef(loadOptions);
  const requestVersionRef = React.useRef(0);
  const isLoadingMoreRef = React.useRef(false);
  loadOptionsRef.current = loadOptions;

  React.useEffect(() => {
    if (value === undefined) {
      setSelectedOption(undefined);
      return;
    }
    if (selectedProject?.id === value) setSelectedOption(selectedProject);
  }, [selectedProject, value]);

  const currentProject = options.find((project) => project.id === value) || selectedOption || selectedProject;
  const selectedLabel = currentProject
    ? displayProject(currentProject.code, currentProject.title)
    : placeholder;
  const normalizedSearch = removeVietnameseTones(searchTerm.trim().toLowerCase());
  const showDefaultOption =
    !normalizedSearch ||
    removeVietnameseTones("ap dung cho moi du an").includes(normalizedSearch) ||
    removeVietnameseTones("tat ca du an").includes(normalizedSearch);

  // An empty search restores the initial page immediately; only an active
  // keystroke search is throttled before hitting the remote lookup.
  const debouncedSearchTerm = useDebounce(searchTerm, searchTerm ? SEARCH_DEBOUNCE_MS : 0);

  const loadFirstPage = React.useCallback(async (): Promise<void> => {
    const requestVersion = ++requestVersionRef.current;
    setIsLoading(true);
    setLoadError(undefined);
    try {
      const page = await loadOptionsRef.current(debouncedSearchTerm);
      if (requestVersion !== requestVersionRef.current) return;
      setOptions(page.items.slice());
      setNextLink(page.nextLink);
    } catch (error) {
      if (requestVersion !== requestVersionRef.current) return;
      setOptions([]);
      setNextLink(undefined);
      setLoadError(isSupportDataAccessError(error)
        ? toSupportDataAccessMessage(error, "Không thể tải danh sách dự án. Vui lòng thử lại.", "Dự án")
        : "Không thể tải danh sách dự án. Vui lòng thử lại.");
    } finally {
      if (requestVersion === requestVersionRef.current) setIsLoading(false);
    }
  }, [debouncedSearchTerm]);

  React.useEffect(() => {
    if (!isOpen || disabled) return;
    void loadFirstPage();
  }, [disabled, isOpen, loadFirstPage]);

  const loadNextPage = React.useCallback(async (): Promise<void> => {
    if (!nextLink || isLoading || isLoadingMore || isLoadingMoreRef.current) return;
    const requestVersion = requestVersionRef.current;
    isLoadingMoreRef.current = true;
    setIsLoadingMore(true);
    try {
      const page = await loadOptionsRef.current(debouncedSearchTerm, nextLink);
      if (requestVersion !== requestVersionRef.current) return;
      setOptions((current) => mergeOptions(current, page.items));
      setNextLink(page.nextLink);
    } catch (error) {
      if (requestVersion === requestVersionRef.current) {
        setLoadError(isSupportDataAccessError(error)
          ? toSupportDataAccessMessage(error, "Không thể tải thêm dự án. Vui lòng thử lại.", "Dự án")
          : "Không thể tải thêm dự án. Vui lòng thử lại.");
      }
    } finally {
      isLoadingMoreRef.current = false;
      if (requestVersion === requestVersionRef.current) setIsLoadingMore(false);
    }
  }, [isLoading, isLoadingMore, nextLink, debouncedSearchTerm]);

  const handleDismiss = React.useCallback(() => {
    requestVersionRef.current += 1;
    isLoadingMoreRef.current = false;
    setIsOpen(false);
    setSearchTerm("");
    setOptions([]);
    setNextLink(undefined);
    setIsLoading(false);
    setIsLoadingMore(false);
    setLoadError(undefined);
  }, []);

  const handleOpen = (): void => {
    if (disabled) return;
    if (isOpen) {
      handleDismiss();
      return;
    }
    setSearchTerm("");
    setOptions([]);
    setNextLink(undefined);
    setLoadError(undefined);
    setIsOpen(true);
  };

  const handleSelect = (projectId?: number): void => {
    setSelectedOption(projectId === undefined ? undefined : options.find((project) => project.id === projectId));
    onChange(projectId);
    handleDismiss();
  };

  const handleClear = (event: React.MouseEvent): void => {
    event.stopPropagation();
    setSelectedOption(undefined);
    onChange(undefined);
  };

  const handleSearchChange = (value: string): void => {
    requestVersionRef.current += 1;
    isLoadingMoreRef.current = false;
    setSearchTerm(value);
    setOptions([]);
    setNextLink(undefined);
    setIsLoadingMore(false);
    setLoadError(undefined);
  };

  return (
    <div style={{ width: "100%", minWidth: 0 }}>
      {label && (
        <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "4px" }}>
          {label}
        </label>
      )}

      <div ref={controlRef} style={{ position: "relative", width: "100%" }}>
        <button
          type="button"
          disabled={disabled}
          onClick={handleOpen}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          style={{
            width: "100%", height: "36px", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 12px",
            borderRadius: "6px", border: `1px solid ${errorMessage ? "#dc2626" : isOpen ? "#0078d4" : "#cbd5e1"}`,
            backgroundColor: disabled ? "#f8fafc" : "#ffffff", color: currentProject ? "#1e293b" : "#64748b", fontSize: "13px",
            textAlign: "left", cursor: disabled ? "not-allowed" : "pointer", boxShadow: isOpen ? "0 0 0 2px rgba(0, 120, 212, 0.15)" : "0 1px 2px rgba(0, 0, 0, 0.03)",
            transition: "all 0.15s ease-in-out", outline: "none",
          }}
        >
          <span style={{ flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {selectedLabel}
          </span>

          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0, marginLeft: "8px" }}>
            {currentProject && !disabled && (
              <span
                role="button"
                tabIndex={0}
                title="Xóa lựa chọn (Áp dụng cho mọi dự án)"
                aria-label="Xóa lựa chọn"
                onClick={handleClear}
                onKeyDown={(event) => event.key === "Enter" && handleClear(event as any)}
                style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "18px", height: "18px", borderRadius: "50%", backgroundColor: "#f1f5f9", color: "#64748b", fontSize: "12px", lineHeight: 1, cursor: "pointer" }}
              >
                ✕
              </span>
            )}
            <Icon iconName="ChevronDown" style={{ fontSize: "12px", color: "#0078d4", transform: isOpen ? "rotate(180deg)" : "none", transition: "transform 0.15s ease" }} />
          </div>
        </button>

        {isOpen && (
          <Callout
            target={controlRef.current}
            onDismiss={handleDismiss}
            directionalHint={DirectionalHint.bottomLeftEdge}
            directionalHintFixed
            calloutWidth={controlRef.current ? controlRef.current.clientWidth : undefined}
            styles={{ calloutMain: { borderRadius: "8px", border: "1px solid #cbd5e1", boxShadow: "0 10px 25px rgba(15, 23, 42, 0.18)", overflow: "hidden", maxHeight: 320 } }}
            setInitialFocus={false}
          >
            <div style={{ position: "relative", padding: "8px 10px", borderBottom: "1px solid #e2e8f0", backgroundColor: "#f8fafc" }}>
              <Icon iconName="Search" style={{ position: "absolute", left: "18px", top: "50%", transform: "translateY(-50%)", color: "#64748b", fontSize: "13px", pointerEvents: "none" }} />
              <input
                ref={searchInputRef}
                autoFocus
                type="text"
                value={searchTerm}
                onChange={(event) => handleSearchChange(event.target.value)}
                placeholder="Tìm theo mã hoặc tên dự án..."
                style={{ width: "100%", height: "32px", padding: "0 30px 0 28px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "13px", color: "#1e293b", outline: "none", backgroundColor: "#ffffff", boxSizing: "border-box" }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    handleDismiss();
                  }
                }}
              />
              {searchTerm && (
                <button type="button" onClick={() => handleSearchChange("")} aria-label="Xóa từ khóa tìm kiếm" style={{ position: "absolute", right: "16px", top: "50%", transform: "translateY(-50%)", border: "none", background: "transparent", color: "#94a3b8", cursor: "pointer", fontSize: "14px", padding: 0 }}>
                  ✕
                </button>
              )}
            </div>

            <div role="listbox" style={{ maxHeight: 240, overflowY: "auto", padding: "4px 0" }}>
              {showDefaultOption && (
                <div
                  role="option"
                  aria-selected={!value}
                  onClick={() => handleSelect(undefined)}
                  style={{ padding: "8px 12px", fontSize: "13px", cursor: "pointer", backgroundColor: !value ? "#eff6ff" : "transparent", color: !value ? "#1d4ed8" : "#1e293b", fontWeight: !value ? 600 : 400, borderBottom: "1px solid #f1f5f9", display: "flex", alignItems: "center", justifyContent: "space-between" }}
                >
                  <span>Áp dụng cho mọi dự án</span>
                  {!value && <Icon iconName="CheckMark" style={{ color: "#0078d4", fontSize: "12px" }} />}
                </div>
              )}

              {isLoading && <div style={{ padding: "16px", textAlign: "center", color: "#64748b", fontSize: "13px" }}>Đang tải dự án...</div>}
              {!isLoading && !showDefaultOption && options.length === 0 && !loadError && (
                <div style={{ padding: "16px", textAlign: "center", color: "#64748b", fontSize: "13px" }}>Không tìm thấy dự án phù hợp</div>
              )}
              {!isLoading && loadError && (
                <div style={{ padding: "12px", textAlign: "center", color: "#b91c1c", fontSize: "13px" }} role="alert">
                  <div>{loadError}</div>
                  <button type="button" onClick={() => { void loadFirstPage(); }} style={{ marginTop: "6px", border: 0, background: "transparent", color: "#0078d4", cursor: "pointer", fontWeight: 600 }}>
                    Thử lại
                  </button>
                </div>
              )}

              {!isLoading && options.map((project) => {
                const isSelected = value === project.id;
                return (
                  <div
                    key={project.id}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(project.id)}
                    style={{ padding: "8px 12px", fontSize: "13px", cursor: "pointer", backgroundColor: isSelected ? "#eff6ff" : "transparent", color: isSelected ? "#1d4ed8" : "#1e293b", fontWeight: isSelected ? 600 : 400, display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", transition: "background-color 0.1s ease" }}
                    onMouseEnter={(event) => { if (!isSelected) event.currentTarget.style.backgroundColor = "#f8fafc"; }}
                    onMouseLeave={(event) => { if (!isSelected) event.currentTarget.style.backgroundColor = "transparent"; }}
                  >
                    <span style={{ flex: 1, minWidth: 0, wordBreak: "break-word" }}>{displayProject(project.code, project.title)}</span>
                    {isSelected && <Icon iconName="CheckMark" style={{ color: "#0078d4", fontSize: "12px", flexShrink: 0 }} />}
                  </div>
                );
              })}

              {nextLink && !isLoading && <LoadMoreSentinel onVisible={() => { void loadNextPage(); }} />}
              {isLoadingMore && <div style={{ padding: "6px 12px", textAlign: "center", color: "#94a3b8", fontSize: "11px" }}>Đang tải thêm dự án...</div>}
            </div>
          </Callout>
        )}
      </div>

      {errorMessage && <span style={{ fontSize: "12px", color: "#dc2626", marginTop: "4px", display: "block" }}>{errorMessage}</span>}
    </div>
  );
};
