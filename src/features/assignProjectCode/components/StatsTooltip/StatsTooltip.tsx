import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import styles from "./StatsTooltip.module.scss";

type CxArg = string | false | undefined | null | Record<string, boolean>;
const cx = (...args: CxArg[]): string =>
    args
        .flatMap((a) =>
            !a
                ? []
                : typeof a === "object"
                ? Object.entries(a)
                    .filter(([, v]) => v)
                    .map(([k]) => k)
                : [a]
        )
        .join(" ");

export interface IStatItem {
    key: "submitted" | "approved" | "rejected";
    label: string;
    count: number;
}

interface IStatsTooltipProps {
    statCards: IStatItem[];
    activeStatFilter?: "submitted" | "approved" | "rejected" | null;
    onStatCardClick?: (key: "submitted" | "approved" | "rejected") => void;
}

const STAT_STYLES: Record<
    "submitted" | "approved" | "rejected",
    { bg: string; border: string; color: string; icon: string }
> = {
    submitted: {
        bg: "rgba(0,106,173,0.07)",
        border: "1px solid rgba(0,106,173,0.18)",
        color: "#0369a1",
        icon: "Send",
    },
    approved: {
        bg: "rgba(16,185,129,0.09)",
        border: "1px solid rgba(16,185,129,0.2)",
        color: "#059669",
        icon: "CheckMark",
    },
    rejected: {
        bg: "rgba(239,68,68,0.09)",
        border: "1px solid rgba(239,68,68,0.2)",
        color: "#dc2626",
        icon: "Cancel",
    },
};

const POPUP_WIDTH = 220;
const POPUP_GAP = 8;

const StatsTooltip: React.FC<IStatsTooltipProps> = ({
    statCards = [],
    activeStatFilter = null,
    onStatCardClick = () => undefined,
}) => {
    const [open, setOpen] = React.useState(false);
    const wrapperRef = React.useRef<HTMLDivElement>(null);
    const [popupPos, setPopupPos] = React.useState<{ top: number; left: number }>({
        top: 0,
        left: 0,
    });

    // ── Tính tọa độ thực tế của popup sau khi mở ──────────────────────────
    React.useLayoutEffect(() => {
        if (!open || !wrapperRef.current) return;
        const rect = wrapperRef.current.getBoundingClientRect();
        const vw = window.innerWidth;

        const top = rect.bottom + POPUP_GAP;

        // Right-align với button: left = rect.right - POPUP_WIDTH
        let left = rect.right - POPUP_WIDTH;

        // Clamp: không tràn bên trái
        if (left < 8) left = 8;

        // Clamp: không tràn bên phải
        if (left + POPUP_WIDTH > vw - 8) left = vw - POPUP_WIDTH - 8;

        setPopupPos({ top, left });
    }, [open]);

    // ── Đóng khi click ra ngoài ───────────────────────────────────────────
    React.useEffect(() => {
        const handleOutside = (e: MouseEvent): void => {
            if (
                wrapperRef.current &&
                !wrapperRef.current.contains(e.target as Node)
            ) {
                setOpen(false);
            }
        };
        if (open) document.addEventListener("mousedown", handleOutside);
        return () => document.removeEventListener("mousedown", handleOutside);
    }, [open]);

    // ── Đóng khi scroll (tránh popup lơ lửng sai vị trí) ─────────────────
    React.useEffect(() => {
        if (!open) return;
        const handleScroll = (): void => setOpen(false);
        window.addEventListener("scroll", handleScroll, true);
        return () => window.removeEventListener("scroll", handleScroll, true);
    }, [open]);

    const activeCount = activeStatFilter ? 1 : 0;

    return (
        <div ref={wrapperRef} style={{ position: "relative", display: "inline-block" }}>
            {/* ── Trigger button ─────────────────────────────────────────── */}
            <button
                type="button"
                id="apc-stats-tooltip-btn"
                onClick={() => setOpen((v) => !v)}
                title="Xem thống kê"
                className={cx(styles.triggerBtn, { [styles.open]: open })}
            >
                <Icon
                    iconName="BarChartVerticalFill"
                    className={styles.triggerIcon}
                />
                Thống kê
                {activeCount > 0 && (
                    <span className={styles.badge}>{activeCount}</span>
                )}
                <Icon
                    iconName={open ? "ChevronUp" : "ChevronDown"}
                    className={styles.triggerChevron}
                />
            </button>

            {/* ── Tooltip popup: position fixed – không bị cắt bởi overflow ── */}
            {open && (
                <div
                    role="dialog"
                    aria-label="Thống kê trạng thái"
                    className={styles.popup}
                    style={{ top: popupPos.top, left: popupPos.left }}
                >
                    {/* Header */}
                    <div className={styles.popupHeader} />

                    {/* Stat items */}
                    <div className={styles.statList}>
                        {statCards.map((card) => {
                            const st = STAT_STYLES[card.key];
                            const isActive = activeStatFilter === card.key;
                            return (
                                <button
                                    key={card.key}
                                    type="button"
                                    onClick={() => onStatCardClick(card.key)}
                                    className={styles.statItem}
                                    style={
                                        isActive
                                            ? { background: st.bg, border: st.border }
                                            : undefined
                                    }
                                    title={
                                        isActive
                                            ? "Nhấn để bỏ lọc"
                                            : "Nhấn để lọc theo trạng thái này"
                                    }
                                >
                                    {/* Icon */}
                                    <span
                                        className={styles.statIcon}
                                        style={{ background: st.bg, border: st.border }}
                                    >
                                        <Icon
                                            iconName={st.icon}
                                            style={{ fontSize: 11, color: st.color }}
                                        />
                                    </span>

                                    {/* Label */}
                                    <span
                                        className={styles.statLabel}
                                        style={{
                                            fontWeight: isActive ? 700 : 500,
                                            color: isActive ? st.color : "#334155",
                                        }}
                                    >
                                        {card.label}
                                    </span>

                                    {/* Count */}
                                    <span
                                        className={styles.statCount}
                                        style={{ color: st.color }}
                                    >
                                        {card.count}
                                    </span>

                                    {/* Active indicator */}
                                    {isActive && (
                                        <Icon
                                            iconName="FilterSolid"
                                            className={styles.activeIndicatorIcon}
                                            style={{ color: st.color }}
                                        />
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {/* Footer: bỏ filter */}
                    {activeStatFilter && (
                        <>
                            <div className={styles.divider} />
                            <button
                                type="button"
                                onClick={() => {
                                    onStatCardClick(activeStatFilter);
                                    setOpen(false);
                                }}
                                className={styles.clearBtn}
                            >
                                <Icon iconName="ClearFilter" style={{ fontSize: 11 }} />
                                Bỏ lọc trạng thái
                            </button>
                        </>
                    )}
                </div>
            )}
        </div>
    );
};

export default StatsTooltip;
