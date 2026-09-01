import * as React from "react";
import { useLocation } from "react-router-dom";

import { Layout, type LayoutProps } from "@features/layout/layout";
import { RMA_PERMISSION_ACTION_CODES, useRmaAccess } from "@features/rma";

export const RmaAwareLayout: React.FC<LayoutProps> = (props) => {
  const location = useLocation();
  const { isLoading, access } = useRmaAccess();
  const isRmaRoute = props.route.key === "assets"
    && new URLSearchParams(location.search).get("section") === "rma";
  const canReadRma = !isLoading && access?.can(RMA_PERMISSION_ACTION_CODES.read) === true;
  const hiddenSidebarItems = canReadRma
    ? props.hiddenSidebarItems
    : [...(props.hiddenSidebarItems || []), "rma"];
  const route = isRmaRoute
    ? { ...props.route, label: "RMA", icon: "Repair", description: "Theo dõi bảo hành, sửa chữa và thay thế thiết bị." }
    : props.route;

  return <Layout {...props} route={route} hiddenSidebarItems={hiddenSidebarItems} />;
};

