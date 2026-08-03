import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react";
import styles from "./SpotlightSearch.module.scss";
import { getNavigableTssRoutes } from "@core/config/tssRoutes";
import { useAdmAccess } from "@features/supportAccess/ui";

interface ISearchResult {
    id: string;
    type: "page" | "action" | "employee";
    title: string;
    description?: string;
    icon: string;
    path?: string;
    action?: () => void;
}

interface ISpotlightSearchProps {
    isOpen: boolean;
    onClose: () => void;
}

export const SpotlightSearch: React.FC<ISpotlightSearchProps> = ({
    isOpen,
    onClose,
}) => {
    const navigate = useNavigate();
    const { isLoading: isAdmAccessLoading, access: admAccess } = useAdmAccess();
    const [query, setQuery] = React.useState("");
    const [selectedIndex, setSelectedIndex] = React.useState(0);
    const [isClosing, setIsClosing] = React.useState(false);
    const inputRef = React.useRef<HTMLInputElement>(null);
    const resultsRef = React.useRef<HTMLDivElement>(null);

    // Handle close with animation
    const handleClose = React.useCallback(() => {
        setIsClosing(true);
        setTimeout(() => {
            setIsClosing(false);
            onClose();
        }, 150); // Match CSS animation duration
    }, [onClose]);

    // Build searchable items from routes
    const searchableItems = React.useMemo((): ISearchResult[] => {
        const items: ISearchResult[] = [];

        getNavigableTssRoutes()
            .filter((route) => route.key !== "admHub" || (!isAdmAccessLoading && admAccess.hasAnyAccess))
            .forEach((route) => {
            items.push({
                id: `page-${route.key}`,
                type: "page",
                title: route.label,
                description: route.description || `Đi đến ${route.label}`,
                icon: route.icon || "Page",
                path: route.path,
            });
        });

        // Add quick actions
        const quickActions: ISearchResult[] = [
            {
                id: "action-leave",
                type: "action",
                title: "Tạo đơn xin nghỉ phép",
                description: "Tạo đơn xin nghỉ phép mới",
                icon: "Calendar",
                path: "/leave?action=create",
            },
            {
                id: "action-explanation",
                type: "action",
                title: "Giải trình chấm công",
                description: "Giải trình bản ghi chấm công",
                icon: "ClipboardList",
                path: "/attendance",
            },
            {
                id: "action-timekeeping",
                type: "action",
                title: "Xem bảng chấm công",
                description: "Xem bảng chấm công tháng này",
                icon: "Table",
                path: "/timekeeping",
            },
        ];

        return [...items, ...quickActions];
    }, [admAccess.hasAnyAccess, isAdmAccessLoading]);

    // Filter results based on query
    const filteredResults = React.useMemo(() => {
        if (!query.trim()) {
            return searchableItems.slice(0, 8);
        }

        const lowerQuery = query.toLowerCase();
        return searchableItems
            .filter(
                (item) =>
                    item.title.toLowerCase().includes(lowerQuery) ||
                    item.description?.toLowerCase().includes(lowerQuery)
            )
            .slice(0, 10);
    }, [query, searchableItems]);

    // Reset selection when results change
    React.useEffect(() => {
        setSelectedIndex(0);
    }, [filteredResults]);

    // Focus input when opened
    React.useEffect(() => {
        if (isOpen) {
            setQuery("");
            setSelectedIndex(0);
            setTimeout(() => {
                inputRef.current?.focus();
            }, 100);
        }
    }, [isOpen]);

    // Handle keyboard navigation
    React.useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                handleClose();
                return;
            }

            if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIndex((prev) =>
                    prev < filteredResults.length - 1 ? prev + 1 : prev
                );
            } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIndex((prev) => (prev > 0 ? prev - 1 : prev));
            } else if (e.key === "Enter") {
                e.preventDefault();
                const selected = filteredResults[selectedIndex];
                if (selected) {
                    handleSelect(selected);
                }
            }
        };

        // Use capture phase for ESC to work reliably
        window.addEventListener("keydown", handleKeyDown, { capture: true });
        return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
    }, [isOpen, filteredResults, selectedIndex, handleClose]);

    // Scroll selected item into view
    React.useEffect(() => {
        if (resultsRef.current) {
            const selectedEl = resultsRef.current.querySelector(
                `[data-index="${selectedIndex}"]`
            );
            if (selectedEl) {
                selectedEl.scrollIntoView({ block: "nearest" });
            }
        }
    }, [selectedIndex]);

    const handleSelect = (item: ISearchResult) => {
        if (item.action) {
            item.action();
        } else if (item.path) {
            navigate(item.path);
        }
        handleClose();
    };

    const handleOverlayClick = (e: React.MouseEvent) => {
        if (e.target === e.currentTarget) {
            handleClose();
        }
    };

    const getTypeLabel = (type: string): string => {
        switch (type) {
            case "page":
                return "Trang";
            case "action":
                return "Thao tác";
            case "employee":
                return "Nhân viên";
            default:
                return "";
        }
    };

    if (!isOpen) return null;

    return (
        <div className={`${styles.overlay} ${isClosing ? styles.closing : ''}`} onClick={handleOverlayClick}>
            <div className={`${styles.spotlightContainer} ${isClosing ? styles.closing : ''}`}>
                {/* Search Input */}
                <div className={styles.searchHeader}>
                    <Icon iconName="Search" className={styles.searchIcon} />
                    <input
                        ref={inputRef}
                        type="text"
                        className={styles.searchInput}
                        placeholder="Tìm kiếm trang, thao tác..."
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        autoComplete="off"
                    />
                    <div className={styles.shortcutHint}>
                        <kbd>ESC</kbd> để đóng
                    </div>
                </div>

                {/* Results */}
                <div className={styles.resultsContainer} ref={resultsRef}>
                    {filteredResults.length === 0 ? (
                        <div className={styles.noResults}>
                            <Icon iconName="SearchIssue" />
                            <span>Không tìm thấy kết quả cho "{query}"</span>
                        </div>
                    ) : (
                        filteredResults.map((item, index) => (
                            <div
                                key={item.id}
                                data-index={index}
                                className={`${styles.resultItem} ${index === selectedIndex ? styles.selected : ""
                                    }`}
                                onClick={() => handleSelect(item)}
                                onMouseEnter={() => setSelectedIndex(index)}
                            >
                                <div
                                    className={styles.resultIcon}
                                    style={{
                                        background:
                                            item.type === "action"
                                                ? "#fff4ce"
                                                : item.type === "page"
                                                    ? "#deecf9"
                                                    : "#dff6dd",
                                        color:
                                            item.type === "action"
                                                ? "#8a6d3b"
                                                : item.type === "page"
                                                    ? "#0078d4"
                                                    : "#107c10",
                                    }}
                                >
                                    <Icon iconName={item.icon} />
                                </div>
                                <div className={styles.resultContent}>
                                    <span className={styles.resultTitle}>{item.title}</span>
                                    {item.description && (
                                        <span className={styles.resultDescription}>
                                            {item.description}
                                        </span>
                                    )}
                                </div>
                                <span className={styles.resultType}>
                                    {getTypeLabel(item.type)}
                                </span>
                            </div>
                        ))
                    )}
                </div>

                {/* Footer */}
                <div className={styles.footer}>
                    <div className={styles.footerHint}>
                        <kbd>↑</kbd> <kbd>↓</kbd> để di chuyển
                    </div>
                    <div className={styles.footerHint}>
                        <kbd>Enter</kbd> để chọn
                    </div>
                </div>
            </div>
        </div>
    );
};
