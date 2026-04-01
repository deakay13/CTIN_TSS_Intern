import * as React from "react";
import styles from "../pages/HomePage.module.scss";
import type { HomeVariant } from "../viewmodels/useHomePageVM";
import { getHomeDashboardLayout, getHomeWidgetDefinition } from "./homeDashboardLayout";
import type { IHomeDashboardSharedProps } from "./homeDashboard.types";

interface IHomeDashboardGridProps extends IHomeDashboardSharedProps {
  homeVariant: HomeVariant;
}

export const HomeDashboardGrid: React.FC<IHomeDashboardGridProps> = ({
  homeVariant,
  ...dashboardProps
}) => {
  const layout = getHomeDashboardLayout(
    dashboardProps.loading ? "loading" : homeVariant,
  );

  return (
    <section className={styles.dashboardGrid} aria-label="Tổng quan dashboard">
      {layout.map((item, index) => {
        const widgetDefinition = getHomeWidgetDefinition(item.id);

        if (!widgetDefinition) {
          return null;
        }

        const WidgetComponent = widgetDefinition.component;
        const itemClassName =
          item.size === "2-cell-horizontal" ? styles.gridItemSpan2 : styles.gridItemSpan1;

        return (
          <div
            key={`${item.id}-${index}`}
            className={`${styles.gridItem} ${itemClassName}`}
          >
            <WidgetComponent {...dashboardProps} size={item.size} />
          </div>
        );
      })}
    </section>
  );
};
