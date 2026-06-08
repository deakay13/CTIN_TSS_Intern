import * as React from "react";
import styles from "./HomeDashboardGrid.module.scss";
import type { HomeVariant } from "../../../models/IHomeDashboard";
import { getHomeDashboardLayout, getHomeWidgetDefinition } from "./homeDashboardLayout";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";

interface IHomeDashboardGridProps {
  homeVariant: HomeVariant;
}

export const HomeDashboardGrid: React.FC<IHomeDashboardGridProps> = ({
  homeVariant,
}) => {
  const { loading } = useHomeDashboard();
  const layout = getHomeDashboardLayout(
    loading ? "loading" : homeVariant,
  );

  return (
    <section
      className={styles.dashboardGrid}
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(12, minmax(0, 1fr))",
        gap: "24px",
      }}
      aria-label="Tổng quan dashboard"
    >
      {layout.map((item, index) => {
        const widgetDefinition = getHomeWidgetDefinition(item.id);

        if (!widgetDefinition) {
          return null;
        }

        const WidgetComponent = widgetDefinition.component;
        const itemClassName =
          item.size === "4-cell"
            ? styles.gridItemSpan4
            : item.size === "3-cell"
            ? (styles as Record<string, string>).gridItemSpan3 || ""
            : item.size === "2-cell-horizontal"
            ? styles.gridItemSpan2
            : styles.gridItemSpan1;

        return (
          <div
            key={`${item.id}-${index}`}
            className={`${styles.gridItem} ${itemClassName}`}
            style={{
              padding: "0 12px",
              boxSizing: "border-box"
            }}
          >
            <WidgetComponent size={item.size} />
          </div>
        );
      })}
    </section>
  );
};
