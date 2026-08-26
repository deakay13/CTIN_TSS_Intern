import * as React from "react";
import { Icon } from "@fluentui/react";
import { ListEmptyState } from "@core";
import { PaginationControls } from "../pagination";
import { useIsMobile, useResetScroll } from "@core/hooks";
import styles from "./DataTable.module.scss";

export type Column<T> = {
  /** Stable identifier used by sorting, pinning, and user-defined column order. */
  id?: string;
  title: React.ReactNode;
  render: (item: T) => React.ReactNode;
  width?: string;
  align?: "left" | "center" | "right";
  wrapText?: boolean;
  sticky?: "left" | "right";
  left?: string | number;
  right?: string | number;
  sortAccessor?: (item: T) => string | number | Date | null | undefined;
};

function getColumnId<T>(column: Column<T>, index: number): string {
  return column.id || `column-${index}`;
}

type DataTableProps<T> = {
  items: T[];
  columns: Column<T>[];
  loading?: boolean;
  compact?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  wrapperStyle?: React.CSSProperties;
  /** Controls whether vertical wheel scrolling chains to the containing page. */
  scrollMode?: "contained" | "page";
  groupBy?: (item: T) => string;
  onRowClick?: (item: T) => void;
  onContextMenu?: (e: React.MouseEvent, item: T) => void;
  sortGroups?: (groupA: string, groupB: string) => number;
  hideGroupCount?: boolean;
  renderExpandRow?: (item: T) => React.ReactNode | null;
  getRowStyle?: (item: T) => React.CSSProperties | undefined;
  scrollContainerRef?: React.MutableRefObject<HTMLDivElement | null>;
  showPagination?: boolean;
  pageSize?: number;
  hidePaginationInfo?: boolean;
  hidePageSizeSelector?: boolean;
  paginationClassName?: string;
};

function getHeaderAlignClass(align?: "left" | "center" | "right"): string {
  if (align === "center") return styles.headerContentCenter;
  if (align === "right") return styles.headerContentRight;
  return "";
}

function GroupRow<T>({
  groupName,
  groupItems,
  columns,
  onRowClick,
  onContextMenu,
  hideGroupCount,
  getStickyState,
  isScrolled,
  lastStickyIndex,
  getRowStyle,
}: {
  groupName: string;
  groupItems: T[];
  columns: Column<T>[];
  onRowClick?: (item: T) => void;
  onContextMenu?: (e: React.MouseEvent, item: T) => void;
  hideGroupCount?: boolean;
  getStickyState: (index: number) => { isSticky: boolean; left: number | string };
  isScrolled: boolean;
  lastStickyIndex: number;
  getRowStyle?: (item: T) => React.CSSProperties | undefined;
}) {
  const [isExpanded, setIsExpanded] = React.useState(true);
  const [shouldRender, setShouldRender] = React.useState(true);
  const [isVisible, setIsVisible] = React.useState(true);

  React.useEffect(() => {
    if (isExpanded) {
      setShouldRender(true);
      // Wait for next frame to start transition
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsVisible(true);
        });
      });
    } else {
      setIsVisible(false);
      const timer = setTimeout(() => {
        setShouldRender(false);
      }, 300); // Match CSS transition duration
      return () => clearTimeout(timer);
    }
  }, [isExpanded]);

  return (
    <tbody>
      <tr
        className={styles.groupHeader}
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <td colSpan={columns.length}>
          <div className={styles.groupHeaderContent}>
            <span
              className={`${styles.expandIcon} ${!isExpanded ? styles.expandIconCollapsed : ""
                }`}
            >
              ▼
            </span>
            {groupName} {hideGroupCount ? "" : `(${groupItems.length})`}
          </div>
        </td>
      </tr>
      {shouldRender &&
        groupItems.map((item, index) => {
          const rowStyle = getRowStyle?.(item);
          const cellBackgroundColor = rowStyle?.backgroundColor;
          const itemId = item && typeof item === "object" && "id" in item ? (item as any).id : undefined;

          return (
            <tr
              key={index}
              data-item-id={itemId}
              className={`${styles.rowTransition} ${isVisible ? styles.rowVisible : styles.rowHidden
                }`}
              onClick={() => onRowClick && onRowClick(item)}
              onContextMenu={(e) => onContextMenu && onContextMenu(e, item)}
              style={{
                ...(onRowClick ? { cursor: "pointer" } : undefined),
                ...rowStyle,
              }}
            >
              {columns.map((col, i) => {
                const { isSticky, left } = getStickyState(i);
                return (
                  <td
                    key={i}
                    className={`${isSticky ? styles.stickyLeft : ""} ${col.sticky === "right" ? styles.stickyRight : ""} ${isSticky && i === lastStickyIndex && isScrolled ? styles.lastSticky : ""}`}
                    style={{
                      width: col.width,
                      minWidth: col.width,
                      maxWidth: col.width,
                      left,
                      right: col.sticky === "right" ? col.right ?? 0 : undefined,
                      ...(cellBackgroundColor
                        ? { backgroundColor: cellBackgroundColor }
                        : undefined),
                      ...(col.wrapText && {
                        whiteSpace: "normal",
                        wordBreak: "break-word",
                        lineHeight: 1.4,
                      }),
                    }}
                  >
                    {col.render(item)}
                  </td>
                );
              })}
            </tr>
          );
        })}
    </tbody>
  );
}

function DataTable<T>({
  items,
  columns,
  loading = false,
  compact = false,
  emptyTitle = "No data",
  emptyDescription = "Try adjusting your filter or search keyword.",
  wrapperStyle,
  scrollMode = "contained",
  groupBy,
  onRowClick,
  onContextMenu,
  sortGroups,
  hideGroupCount,
  renderExpandRow,
  getRowStyle,
  scrollContainerRef,
  showPagination = false,
  pageSize = 10,
  hidePaginationInfo,
  hidePageSizeSelector,
  paginationClassName,
}: DataTableProps<T>) {
  const hasItems = items && items.length > 0;
  const isMobile = useIsMobile(768);
  const [sortState, setSortState] = React.useState<{
    columnId: string;
    direction: "asc" | "desc";
  } | null>(null);

  const [currentPage, setCurrentPage] = React.useState(1);
  const [userPageSize, setUserPageSize] = React.useState<number | null>(null);

  const defaultPageSize = React.useMemo(() => {
    if (pageSize !== 10) {
      return pageSize;
    }
    return isMobile ? 5 : 10;
  }, [pageSize, isMobile]);

  const pageSizeState = userPageSize ?? defaultPageSize;

  React.useEffect(() => {
    setUserPageSize(null);
  }, [pageSize, isMobile]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [items, sortState]);

  const [isScrolled, setIsScrolled] = React.useState(false);
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const setWrapperElement = React.useCallback(
    (element: HTMLDivElement | null) => {
      wrapperRef.current = element;
      if (scrollContainerRef) {
        scrollContainerRef.current = element;
      }
    },
    [scrollContainerRef],
  );

  const handleScroll = React.useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const scrollLeft = e.currentTarget.scrollLeft;
    setIsScrolled(scrollLeft > 0);
  }, []);

  // Tự động cuộn thân bảng về đầu trang khi dữ liệu thay đổi (chuyển trang, tìm kiếm, lọc)
  useResetScroll(wrapperRef, items);

  /* ── Drag-to-scroll ──────────────────────────────────── */
  const dragState = React.useRef<{
    isDown: boolean;
    didDrag: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ isDown: false, didDrag: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });

  const onMouseDown = React.useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    // Don't drag on interactive elements
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "BUTTON" || tag === "INPUT" || tag === "A" || tag === "SELECT") return;
    if ((e.target as HTMLElement).closest("button, a, input, select")) return;

    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    dragState.current = {
      isDown: true,
      didDrag: false,
      startX: e.pageX - wrapper.offsetLeft,
      startY: e.pageY - wrapper.offsetTop,
      scrollLeft: wrapper.scrollLeft,
      scrollTop: wrapper.scrollTop,
    };
    wrapper.style.cursor = "grabbing";
    wrapper.style.userSelect = "none";
  }, []);

  const onMouseMove = React.useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragState.current.isDown) return;
    e.preventDefault();
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const x = e.pageX - wrapper.offsetLeft;
    const y = e.pageY - wrapper.offsetTop;
    const walkX = (x - dragState.current.startX) * 1.2;
    const walkY = (y - dragState.current.startY) * 1.2;

    // Mark as drag if moved more than 5px in any direction
    if (Math.abs(walkX) > 5 || Math.abs(walkY) > 5) {
      dragState.current.didDrag = true;
    }

    wrapper.scrollLeft = dragState.current.scrollLeft - walkX;
    // Only scroll horizontally. Vertical scroll should remain locked during drag to prevent jitter/shaking.
  }, []);

  const onMouseUp = React.useCallback(() => {
    dragState.current.isDown = false;
    const wrapper = wrapperRef.current;
    if (wrapper) {
      wrapper.style.cursor = "";
      wrapper.style.userSelect = "";
    }
  }, []);

  const onMouseLeave = React.useCallback(() => {
    if (dragState.current.isDown) {
      dragState.current.isDown = false;
      const wrapper = wrapperRef.current;
      if (wrapper) {
        wrapper.style.cursor = "";
        wrapper.style.userSelect = "";
      }
    }
  }, []);

  // Initialize pinned state from columns config
  // Check for mobile view (adjust breakpoint as needed, e.g., 768px)
  const [pinnedColumnIds, setPinnedColumnIds] = React.useState<string[]>(() => {
    // If mobile, start with no columns pinned
    if (isMobile) return [];

    return columns
      .map((col, index) => (col.sticky === "left" ? getColumnId(col, index) : ""))
      .filter(Boolean);
  });

  // Reactively reset/restore pinned columns when viewport transitions desktop ↔ mobile
  // The useState initializer only runs once, so without this effect, pinned columns
  // persist incorrectly when the window is resized.
  React.useEffect(() => {
    if (isMobile) {
      setPinnedColumnIds([]);
    } else {
      setPinnedColumnIds(
        columns
          .map((col, index) => (col.sticky === "left" ? getColumnId(col, index) : ""))
          .filter(Boolean)
      );
    }
  }, [isMobile]); // eslint-disable-line react-hooks/exhaustive-deps
  // Note: columns intentionally omitted — only viewport change should trigger reset

  const togglePin = React.useCallback((columnId: string) => {
    setPinnedColumnIds((prev) => {
      if (prev.includes(columnId)) {
        return prev.filter((id) => id !== columnId);
      }
      return [...prev, columnId];
    });
  }, []);

  const getStickyState = React.useCallback(
    (
      colIndex: number,
    ): { isSticky: boolean; left: number | string; zIndex?: number } => {
      const columnId = getColumnId(columns[colIndex], colIndex);
      if (!pinnedColumnIds.includes(columnId)) {
        return { isSticky: false, left: "auto" };
      }

      // Calculate left offset based on previous pinned columns
      let leftOffset = 0;
      for (let i = 0; i < colIndex; i++) {
        if (pinnedColumnIds.includes(getColumnId(columns[i], i))) {
          const widthVal = parseInt(columns[i].width || "0", 10);
          leftOffset += isNaN(widthVal) ? 0 : widthVal;
        }
      }

      return { isSticky: true, left: leftOffset };
    },
    [pinnedColumnIds, columns],
  );

  const lastStickyIndex = React.useMemo(() => {
    let lastIndex = -1;
    columns.forEach((column, index) => {
      if (pinnedColumnIds.includes(getColumnId(column, index))) {
        lastIndex = index;
      }
    });
    return lastIndex;
  }, [columns, pinnedColumnIds]);

  const sortedItems = React.useMemo(() => {
    if (!sortState) return items;
    const col = columns.find(
      (column, index) => getColumnId(column, index) === sortState.columnId,
    );
    if (!col?.sortAccessor) return items;

    const normalize = (value: string | number | Date | null | undefined) => {
      if (value === null || value === undefined) return "";
      if (value instanceof Date) return value.getTime();
      return value;
    };

    const compare = (
      a: string | number | Date | null | undefined,
      b: string | number | Date | null | undefined,
    ) => {
      const aVal = normalize(a);
      const bVal = normalize(b);

      if (aVal === "" && bVal === "") return 0;
      if (aVal === "") return 1;
      if (bVal === "") return -1;

      if (typeof aVal === "number" && typeof bVal === "number") {
        return aVal - bVal;
      }

      return String(aVal).localeCompare(String(bVal), "vi", {
        sensitivity: "base",
        numeric: true,
      });
    };

    const sorted = [...items].sort((a, b) => {
      const result = compare(col.sortAccessor!(a), col.sortAccessor!(b));
      return sortState.direction === "asc" ? result : -result;
    });

    return sorted;
  }, [items, columns, sortState]);

  const paginatedItems = React.useMemo(() => {
    if (!showPagination) return sortedItems;
    const startIndex = (currentPage - 1) * pageSizeState;
    return sortedItems.slice(startIndex, startIndex + pageSizeState);
  }, [sortedItems, showPagination, currentPage, pageSizeState]);

  const groupedItems = React.useMemo(() => {
    if (!groupBy || !hasItems) return null;
    const groups: Record<string, T[]> = {};
    paginatedItems.forEach((item) => {
      const key = groupBy(item) || "Khác";
      if (!groups[key]) groups[key] = [];
      groups[key].push(item);
    });
    return groups;
  }, [paginatedItems, groupBy, hasItems]);

  const sortedGroupKeys = React.useMemo(() => {
    if (!groupedItems) return [];
    const keys = Object.keys(groupedItems);
    if (sortGroups) {
      return keys.sort(sortGroups);
    }
    return keys;
  }, [groupedItems, sortGroups]);

  const scrollStyle: React.CSSProperties = scrollMode === "page"
    ? { overscrollBehaviorY: "auto" }
    : {};

  // Wrap onRowClick to prevent firing after drag-scroll
  const safeRowClick = React.useCallback((item: T) => {
    if (dragState.current.didDrag) {
      dragState.current.didDrag = false;
      return;
    }
    onRowClick && onRowClick(item);
  }, [onRowClick]);

  if (loading) {
    return (
      <div
        ref={setWrapperElement}
        className={`${styles.tableWrapper} ${compact ? styles.tableWrapperCompact : ""}`}
        style={{ ...wrapperStyle, ...scrollStyle }}
      >
        <table className={styles.table}>
          <thead>
            <tr>
              {columns.map((col, i) => {
                const { isSticky, left } = getStickyState(i);
                const columnId = getColumnId(col, i);
                const isSortable = Boolean(col.sortAccessor);
                const canPin = col.sticky !== "right";
                const isActiveSort = sortState?.columnId === columnId;
                const sortIconName = isActiveSort
                  ? sortState?.direction === "asc"
                    ? "SortUp"
                    : "SortDown"
                  : "Sort";
                return (
                  <th
                    key={i}
                    className={`${isSticky ? styles.stickyLeft : ""} ${col.sticky === "right" ? styles.stickyRight : ""} ${isSticky && i === lastStickyIndex && isScrolled ? styles.lastSticky : ""}`}
                    style={{
                      width: col.width,
                      minWidth: col.width,
                      maxWidth: col.width,
                      left,
                      right: col.sticky === "right" ? col.right ?? 0 : undefined,
                      cursor: isSortable ? "pointer" : "default",
                      textAlign: col.align,
                    }}
                    onClick={() => {
                      if (!isSortable) return;
                      setSortState((prev) => {
                        if (!prev || prev.columnId !== columnId) {
                          return { columnId, direction: "asc" };
                        }
                        return {
                          columnId,
                          direction: prev.direction === "asc" ? "desc" : "asc",
                        };
                      });
                    }}
                  >
                    <div className={`${styles.headerContent} ${getHeaderAlignClass(col.align)}`}>
                      <span className={styles.headerTitle}>{col.title}</span>
                      <span className={styles.headerIcons}>
                        {isSortable && (
                          <Icon
                            iconName={sortIconName}
                            className={`${styles.sortIcon} ${isActiveSort ? styles.sortIconActive : ""}`}
                            title={
                              isActiveSort
                                ? sortState?.direction === "asc"
                                  ? "Đang sắp xếp A-Z"
                                  : "Đang sắp xếp Z-A"
                                : "Sắp xếp"
                            }
                          />
                        )}
                        {canPin && (
                          <Icon
                            iconName="Pinned"
                            className={`${styles.pinIcon} ${pinnedColumnIds.includes(columnId) ? styles.pinIconActive : ""
                              }`}
                            onClick={(e) => {
                              e.stopPropagation();
                              togglePin(columnId);
                            }}
                            title={pinnedColumnIds.includes(columnId) ? "Bỏ ghim cột" : "Ghim cột"}
                          />
                        )}
                      </span>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {[...Array(10)].map((_, rowIndex) => (
              <tr key={rowIndex} className={styles.skeletonRow}>
                {columns.map((col, colIndex) => {
                  const { isSticky, left } = getStickyState(colIndex);
                  return (
                    <td
                      key={colIndex}
                      className={`${isSticky ? styles.stickyLeft : ""} ${col.sticky === "right" ? styles.stickyRight : ""} ${isSticky && colIndex === lastStickyIndex && isScrolled ? styles.lastSticky : ""}`}
                      style={{ left, right: col.sticky === "right" ? col.right ?? 0 : undefined }}
                    >
                      <div
                        className={styles.skeletonCell}
                        style={{ width: `${60 + Math.random() * 30}%` }}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div
      ref={setWrapperElement}
      className={`${styles.tableWrapper} ${compact ? styles.tableWrapperCompact : ""} ${isScrolled ? styles.scrolled : ""}`}
      style={{ ...wrapperStyle, ...scrollStyle, cursor: "grab" }}
      onScroll={handleScroll}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseLeave}
    >
      <table className={styles.table}>
        <thead>
          <tr>
            {columns.map((col, i) => {
              const { isSticky, left } = getStickyState(i);
              const columnId = getColumnId(col, i);
              const isSortable = Boolean(col.sortAccessor);
              const canPin = col.sticky !== "right";
              const isActiveSort = sortState?.columnId === columnId;
              const sortIconName = isActiveSort
                ? sortState?.direction === "asc"
                  ? "SortUp"
                  : "SortDown"
                : "Sort";
              return (
                <th
                  key={i}
                  className={`${isSticky ? styles.stickyLeft : ""} ${col.sticky === "right" ? styles.stickyRight : ""} ${isSticky && i === lastStickyIndex && isScrolled ? styles.lastSticky : ""}`}
                  style={{
                    width: col.width,
                    minWidth: col.width,
                    maxWidth: col.width,
                    left,
                    right: col.sticky === "right" ? col.right ?? 0 : undefined,
                    cursor: isSortable ? "pointer" : "default",
                    textAlign: col.align,
                  }}
                  onClick={() => {
                    if (!isSortable) return;
                    setSortState((prev) => {
                      if (!prev || prev.columnId !== columnId) {
                        return { columnId, direction: "asc" };
                      }
                      return {
                        columnId,
                        direction: prev.direction === "asc" ? "desc" : "asc",
                      };
                    });
                  }}
                >
                  <div className={`${styles.headerContent} ${getHeaderAlignClass(col.align)}`}>
                    <span className={styles.headerTitle}>{col.title}</span>
                    <span className={styles.headerIcons}>
                      {isSortable && (
                        <Icon
                          iconName={sortIconName}
                          className={`${styles.sortIcon} ${isActiveSort ? styles.sortIconActive : ""}`}
                          title={
                            isActiveSort
                              ? sortState?.direction === "asc"
                                ? "Đang sắp xếp A-Z"
                                : "Đang sắp xếp Z-A"
                              : "Sắp xếp"
                          }
                        />
                      )}
                      {canPin && (
                        <Icon
                          iconName="Pinned"
                          className={`${styles.pinIcon} ${pinnedColumnIds.includes(columnId) ? styles.pinIconActive : ""
                            }`}
                          onClick={(e) => {
                            e.stopPropagation();
                            togglePin(columnId);
                          }}
                          title={pinnedColumnIds.includes(columnId) ? "Bỏ ghim cột" : "Ghim cột"}
                        />
                      )}
                    </span>
                  </div>
                </th>
              );
            })}
          </tr>
        </thead>

        {hasItems && !groupBy && (
          <tbody>
            {paginatedItems.map((item, index) => (
              <React.Fragment key={index}>
                {(() => {
                  const rowStyle = getRowStyle?.(item);
                  const cellBackgroundColor = rowStyle?.backgroundColor;
                  const itemId = item && typeof item === "object" && "id" in item ? (item as any).id : undefined;

                  return (
                    <tr
                      data-item-id={itemId}
                      onClick={() => safeRowClick(item)}
                      onContextMenu={(e) => onContextMenu && onContextMenu(e, item)}
                      style={{
                        ...(onRowClick ? { cursor: "pointer" } : undefined),
                        ...rowStyle,
                      }}
                    >
                      {columns.map((col, i) => {
                        const { isSticky, left } = getStickyState(i);
                        return (
                          <td
                            key={i}
                            className={`${isSticky ? styles.stickyLeft : ""} ${col.sticky === "right" ? styles.stickyRight : ""} ${isSticky && i === lastStickyIndex && isScrolled ? styles.lastSticky : ""}`}
                            style={{
                              width: col.width,
                              minWidth: col.width,
                              maxWidth: col.width,
                              left,
                              right: col.sticky === "right" ? col.right ?? 0 : undefined,
                              ...(cellBackgroundColor
                                ? { backgroundColor: cellBackgroundColor }
                                : undefined),
                              ...(col.wrapText && {
                                whiteSpace: "normal",
                                wordBreak: "break-word",
                                lineHeight: 1.4,
                              }),
                            }}
                          >
                            {col.render(item)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })()}
                {renderExpandRow && renderExpandRow(item)}
              </React.Fragment>
            ))}
          </tbody>
        )}

        {hasItems && groupBy && groupedItems && (
          <>
            {sortedGroupKeys.map((groupName) => {
              const groupItems = groupedItems[groupName];
              return (
                <GroupRow
                  key={groupName}
                  groupName={groupName}
                  groupItems={groupItems}
                  columns={columns}
                  onRowClick={safeRowClick}
                  onContextMenu={onContextMenu}
                  hideGroupCount={hideGroupCount}
                  getStickyState={getStickyState}
                  isScrolled={isScrolled}
                  lastStickyIndex={lastStickyIndex}
                  getRowStyle={getRowStyle}
                />
              );
            })}
          </>
        )}
        {!hasItems && (
          <tbody>
            <tr>
              <td
                colSpan={columns.length}
                style={{ padding: "20px", textAlign: "center", borderBottom: "none" }}
              >
                <ListEmptyState
                  title={emptyTitle}
                  description={emptyDescription}
                  iconName="SearchData"
                />
              </td>
            </tr>
          </tbody>
        )}
      </table>
      {showPagination && hasItems && (
        <PaginationControls
          currentPage={currentPage}
          totalPages={Math.max(1, Math.ceil(sortedItems.length / pageSizeState))}
          pageSize={pageSizeState}
          totalItems={sortedItems.length}
          onPageChange={setCurrentPage}
          onPageSizeChange={(newSize) => {
            setUserPageSize(newSize);
            setCurrentPage(1);
          }}
          hideInfo={hidePaginationInfo}
          hidePageSize={hidePageSizeSelector}
          className={paginationClassName}
        />
      )}
    </div>
  );
}

export default React.memo(DataTable);
