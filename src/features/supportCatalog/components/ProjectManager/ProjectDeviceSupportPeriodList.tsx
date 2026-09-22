import * as React from "react";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { PageState } from "@core/ui/page/PageState";
import type { IProjectDeviceSupportPeriod } from "../../models/IProjectPo";
import { formatDateDisplay } from "../../helpers/utils";

export interface IProjectDeviceSupportPeriodListProps {
  items: readonly IProjectDeviceSupportPeriod[];
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
}

export const ProjectDeviceSupportPeriodList: React.FC<IProjectDeviceSupportPeriodListProps> = ({ items, loading, error, onRetry }) => {
  if (loading) return <PageState kind="loading" message="Đang tải khoảng hỗ trợ..." />;
  if (error) return <PageState kind="error" message={error} action={onRetry ? { label: "Thử lại", onClick: onRetry } : undefined} />;
  if (!items.length) return <PageState kind="empty" message="Chưa có khoảng hỗ trợ được phân bổ cho dự án." />;
  const columns: Column<IProjectDeviceSupportPeriod>[] = [
    { id: "serial", title: "Số serial", render: item => item.serialNumber || String(item.deviceId) },
    { id: "po", title: "PO / nguồn", render: item => item.source === "legacy-device" ? "Dữ liệu thiết bị cũ — chưa phân bổ" : item.poCode || "Không có PO — dữ liệu lịch sử" },
    { id: "start", title: "Bắt đầu hỗ trợ", render: item => item.supportStartAt ? formatDateDisplay(item.supportStartAt) : "Chưa có thông tin" },
    { id: "end", title: "Kết thúc hỗ trợ", render: item => item.supportEndAt ? formatDateDisplay(item.supportEndAt) : "Chưa có thông tin" },
  ];
  return <section aria-label="Khoảng hỗ trợ thiết bị" style={{ minWidth: 0, overflowX: "auto" }}>
    <p>{new Set(items.map(item => item.deviceId)).size.toLocaleString("vi-VN")} thiết bị, {items.length.toLocaleString("vi-VN")} khoảng hỗ trợ</p>
    <DataTable items={[...items]} columns={columns} showPagination pageSize={10} />
  </section>;
};
