import * as React from "react";
import { useLocation } from "react-router-dom";

import { Layout, type LayoutProps } from "@features/layout/layout";
import { RMA_PERMISSION_ACTION_CODES, useRmaAccess } from "@features/rma";

export const RmaAwareLayout: React.FC<LayoutProps> = (props) => {
  const location = useLocation();
  const { isLoading, access } = useRmaAccess();
  const isRmaRoute = props.route.key === "assets"
    && new URLSearchParams(location.search).get("section") === "rma";
  // Không ẩn RMA trong lúc đang tải quyền (isLoading) để tránh RMA xuất hiện sau cùng
  // và phá vỡ thứ tự animation thác đổ (staggered cascade) của Sidebar.
  // Chỉ ẩn khi đã xác định rõ ràng người dùng không có quyền rma.read.
  const isRmaDenied = !isLoading && access && access.can(RMA_PERMISSION_ACTION_CODES.read) === false;
  const hiddenSidebarItems = isRmaDenied
    ? [...(props.hiddenSidebarItems || []), "rma"]
    : props.hiddenSidebarItems;
  const route = isRmaRoute
    ? { ...props.route, label: "RMA", icon: "Repair", description: "Theo dõi bảo hành, sửa chữa và thay thế thiết bị." }
    : props.route;

  return <Layout {...props} route={route} hiddenSidebarItems={hiddenSidebarItems} />;
};

