import * as React from "react";
import { Icon } from "@fluentui/react";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { PageState } from "@core/ui/page/PageState";
import type { IProjectPo } from "../../models/IProjectPo";
import { formatDateDisplay } from "../../helpers/utils";

export interface IProjectPoListProps {
  items: readonly IProjectPo[];
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
}

export const ProjectPoList: React.FC<IProjectPoListProps> = ({ items, loading, error, onRetry }) => {
  if (loading) return <PageState kind="loading" message="Đang tải danh sách PO..." />;
  if (error) return <PageState kind="error" message={error} action={onRetry ? { label: "Thử lại", onClick: onRetry } : undefined} />;
  if (!items.length) return <PageState kind="empty" message="Dự án chưa có PO." />;
  const columns: Column<IProjectPo>[] = [
    { id: "poCode", title: "Mã PO", width: "24%", render: item => <strong>{item.poCode}</strong> },
    { id: "dates", title: "Thời hạn", width: "36%", render: item => `${formatDateDisplay(item.serviceStartAt)} – ${formatDateDisplay(item.serviceEndAt)}` },
    { id: "devices", title: "Thiết bị", width: "18%", render: item => `${item.deviceCount.toLocaleString("vi-VN")} thiết bị` },
    { id: "status", title: "Trạng thái", width: "22%", render: item => <span><Icon iconName={item.status === "Active" ? "CompletedSolid" : "Blocked2Solid"} aria-hidden="true" /> {item.status === "Active" ? "Đang hiệu lực" : "Ngừng hiệu lực"}</span> },
  ];
  return <div style={{ overflowX: "auto" }}><DataTable items={[...items]} columns={columns} scrollMode="page" /></div>;
};

export default ProjectPoList;
