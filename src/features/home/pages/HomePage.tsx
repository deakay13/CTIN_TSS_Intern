import * as React from "react";
import { MessageBar, MessageBarType } from "@fluentui/react";
import type { ICurrentUser } from "@core/models";
import { IRouteMeta } from "@webparts/srm/routing/routes";
import styles from "./HomePage.module.scss";

export interface IHomePageProps {
  currentUser: ICurrentUser;
  routes: IRouteMeta[];
}

export const HomePage: React.FC<IHomePageProps> = ({ currentUser }) => {
  const displayName = currentUser?.displayName || "Bạn";

  const getGreetingMessage = (): { greeting: string; wish: string } => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) {
      return {
        greeting: "Chào buổi sáng",
        wish: "Chúc bạn một ngày làm việc hiệu quả!",
      };
    }
    if (hour >= 12 && hour < 18) {
      return {
        greeting: "Chào buổi chiều",
        wish: "Chúc bạn buổi chiều làm việc năng suất!",
      };
    }
    if (hour >= 18 && hour < 22) {
      return {
        greeting: "Chào buổi tối",
        wish: "Chúc bạn buổi tối vui vẻ!",
      };
    }
    return {
      greeting: "Xin chào",
      wish: "Chúc bạn nghỉ ngơi tốt!",
    };
  };

  const { greeting, wish } = getGreetingMessage();

  return (
    <div className={styles.homeShell}>
      <div className={styles.homeHeader}>
        <h1>
          {greeting}, {displayName}!
        </h1>
        <p>{wish}</p>
      </div>

      <MessageBar messageBarType={MessageBarType.warning}>
        Màn hình dashboard đang được cập nhật. Tính năng này đang được phát
        triển và chưa sẵn sàng.
      </MessageBar>
    </div>
  );
};
