import * as React from "react";
import type { ICurrentUser } from "@core/models";
import { InlineAlert } from "@core/ui/InlineAlert";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IRouteMeta } from "@webparts/tss/routing/routes";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react";
import { HomeDashboardGrid } from "../components/ui/HomeDashboardGrid/HomeDashboardGrid";
import { useHomePageVM } from "../viewmodels/useHomePageVM";
import { HomeDashboardProvider } from "../context/HomeDashboardContext";
import styles from "./HomePage.module.scss";

export interface IHomePageProps {
  context: WebPartContext;
  currentUser: ICurrentUser;
  routes: IRouteMeta[];
}

const getGreetingMessage = (): { greeting: string; wish: string; iconName: string } => {
  const hour = new Date().getHours();

  if (hour >= 5 && hour < 12) {
    return {
      greeting: "Chào buổi sáng",
      wish: "Chúc bạn một ngày làm việc hiệu quả!",
      iconName: "Sunrise",
    };
  }

  if (hour >= 12 && hour < 18) {
    return {
      greeting: "Chào buổi chiều",
      wish: "Chúc bạn buổi chiều làm việc năng suất!",
      iconName: "Sunny",
    };
  }

  if (hour >= 18 && hour < 22) {
    return {
      greeting: "Chào buổi tối",
      wish: "Chúc bạn buổi tối vui vẻ!",
      iconName: "ClearNight",
    };
  }

  return {
    greeting: "Xin chào",
    wish: "Chúc bạn nghỉ ngơi tốt!",
    iconName: "ClearNight",
  };
};

const getCurrentDateLabel = (): string => {
  const days = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  const now = new Date();
  const dayName = days[now.getDay()];
  const date = now.getDate().toString().padStart(2, "0");
  const month = (now.getMonth() + 1).toString().padStart(2, "0");
  const year = now.getFullYear();
  return `${dayName}, ${date}/${month}/${year}`;
};

export const HomePage: React.FC<IHomePageProps> = ({ context, currentUser }) => {
  const displayName = currentUser?.displayName || "Bạn";
  const navigate = useNavigate();

  const vmState = useHomePageVM(context, currentUser);
  const { greeting, wish, iconName } = getGreetingMessage();
  const currentDate = getCurrentDateLabel();

  const contextValue = React.useMemo(
    () => vmState,
    [vmState]
  );

  return (
    <div className={styles.homeShell}>
      <HomeDashboardProvider value={contextValue}>
        <header className={styles.homeHeader}>
          <div className={styles.headerTitles}>
            <div className={styles.greetingTitleWrapper}>
              <span className={styles.greetingIcon} aria-hidden="true">
                <Icon iconName={iconName} />
              </span>
              <h1>
                {greeting}, {displayName}!
              </h1>
            </div>
            <p>{wish}</p>
          </div>
          <div className={styles.headerInfo}>
            <div className={styles.dateBadge}>
              <Icon iconName="Calendar" className={styles.dateIcon} />
              <span>{currentDate}</span>
            </div>
          </div>
        </header>

        {vmState.error ? (
          <InlineAlert type="error" message={vmState.error} className={styles.marginBottom} />
        ) : (
          <HomeDashboardGrid homeVariant={vmState.homeVariant} />
        )}
      </HomeDashboardProvider>
    </div>
  );
};
