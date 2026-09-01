import * as React from "react";
import { DefaultButton, Dropdown, Icon, Link, PrimaryButton, SearchBox } from "@fluentui/react";

import DataTable, { type Column } from "@core/ui/table/DataTable";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import formControlStyles from "@core/ui/styles/FormControls.module.scss";
import type { IRmaActor } from "../domain/RmaCommands";
import { buildRmaStatusBarModel } from "../domain/RmaStatusBarModel";
import type { IRmaCaseListItem, RmaOutcome, RmaStatus } from "../domain/RmaTypes";
import type { RmaCaseService } from "../services/RmaCaseService";
import { useRmaListVM } from "../viewmodels/useRmaListVM";
import styles from "../styles/Rma.module.scss";

export interface IRmaListPageContentProps {
  readonly actor: IRmaActor;
  readonly service: Pick<RmaCaseService, "listPage">;
  readonly initialDeviceId?: number;
  readonly onOpen: (rmaCaseId: number) => void;
}

const statusOptions = [
  "Draft", "SubmittedToVendor", "VendorProcessing", "GoodDeviceReceived", "InstalledAndVerified",
  "DefectiveDeviceReceived", "Closed", "VendorRejected", "Cancelled",
].map((key) => ({ key, text: key }));
const outcomeOptions = [
  { key: "Pending", text: "Chưa xác định" }, { key: "Repair", text: "Sửa chữa" }, { key: "Replacement", text: "Thay thế" },
];

const openDays = (item: IRmaCaseListItem): number => {
  const start = new Date(`${item.rmaCreatedAt.slice(0, 10)}T00:00:00`);
  const end = item.closedAt ? new Date(item.closedAt) : new Date();
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / 86400000));
};

const nextStep = (item: IRmaCaseListItem): string => {
  const model = buildRmaStatusBarModel(item);
  return model.terminal?.label || model.steps.find((step) => step.state === "current")?.label
    || model.steps.find((step) => step.state === "pending")?.label || "Hoàn tất";
};

const StatusBadge: React.FC<{ value: string }> = ({ value }) => (
  <span className={styles.statusBadge}><Icon iconName="StatusCircleCheckmark" aria-hidden="true" />{value}</span>
);

const columns = (onOpen: (id: number) => void): Column<IRmaCaseListItem>[] => [
  { id: "code", title: "Mã RMA", width: "145px", render: (item) => <Link onClick={() => onOpen(item.id)}>{item.code}</Link> },
  { id: "vendorRef", title: "SR / RMA hãng", width: "160px", render: (item) => item.vendorSrNumber || item.vendorRmaNumber || "—" },
  { id: "ticket", title: "Ticket", width: "120px", render: (item) => item.ticketCode || `#${item.ticketId}` },
  { id: "scope", title: "Khách hàng / Dự án", width: "190px", wrapText: true, render: (item) => `${item.customerCode || item.customerId} / ${item.projectCode || item.projectId}` },
  { id: "owner", title: "Người phụ trách", width: "165px", wrapText: true, render: (item) => item.ownerName || item.ownerEmail || `#${item.ownerId}` },
  { id: "oldSerial", title: "Serial cũ", width: "145px", render: (item) => item.oldSerialSnapshot },
  { id: "newSerial", title: "Serial mới", width: "145px", render: (item) => item.newSerialCandidate || "—" },
  { id: "outcome", title: "Kết quả", width: "110px", render: (item) => item.outcomeType },
  { id: "status", title: "Trạng thái", width: "170px", render: (item) => <StatusBadge value={item.status} /> },
  { id: "next", title: "Bước tiếp theo", width: "170px", wrapText: true, render: nextStep },
  { id: "days", title: "Số ngày mở", width: "95px", align: "right", render: openDays },
  { id: "modified", title: "Cập nhật", width: "125px", render: (item) => item.modifiedAt.slice(0, 10) },
];

export const RmaListPageContent: React.FC<IRmaListPageContentProps> = ({ actor, service, initialDeviceId, onOpen }) => {
  const vm = useRmaListVM({ actor, service, initialDeviceId });
  return (
    <PageLayout title="RMA" description="Theo dõi bảo hành, sửa chữa và thay thế thiết bị từ Ticket.">
      <div className={styles.surface}>
        {initialDeviceId && (
          <div className={styles.consistencyInfo} role="status">
            Đang lọc lịch sử RMA theo thiết bị #{initialDeviceId}.
          </div>
        )}
        <div className={styles.filterBar}>
          <div className={formControlStyles.fieldGroup} style={{ flex: "0 1 260px", minWidth: 220 }}>
            <label className={formControlStyles.fieldLabel}>Tìm kiếm</label>
            <SearchBox value={vm.filters.keyword} onChange={(_, value) => vm.setFilter("keyword", value || "")} placeholder="Mã RMA, SR, serial..." />
          </div>
          <div className={formControlStyles.fieldGroup} style={{ flex: "0 0 160px", minWidth: 140 }}>
            <label className={formControlStyles.fieldLabel}>Trạng thái</label>
            <Dropdown
              multiSelect placeholder="Tất cả" options={statusOptions}
              selectedKeys={[...vm.filters.statuses]}
              onChange={(_, option) => option && vm.setFilter("statuses", option.selected
                ? vm.filters.statuses.concat(option.key as RmaStatus)
                : vm.filters.statuses.filter((value) => value !== option.key))}
            />
          </div>
          <div className={formControlStyles.fieldGroup} style={{ flex: "0 0 150px", minWidth: 140 }}>
            <label className={formControlStyles.fieldLabel}>Kết quả</label>
            <Dropdown
              multiSelect placeholder="Tất cả" options={outcomeOptions}
              selectedKeys={[...vm.filters.outcomes]}
              onChange={(_, option) => option && vm.setFilter("outcomes", option.selected
                ? vm.filters.outcomes.concat(option.key as RmaOutcome)
                : vm.filters.outcomes.filter((value) => value !== option.key))}
            />
          </div>
          <div className={styles.filterActions}>
            <DefaultButton text="Đặt lại" iconProps={{ iconName: "ClearFilter" }} onClick={vm.reset} />
            <PrimaryButton text="Áp dụng" iconProps={{ iconName: "Filter" }} onClick={vm.apply} />
          </div>
        </div>
        {vm.state === "error" ? <PageState kind="error" message={vm.error || "Không thể tải danh sách RMA."} action={{ label: "Thử lại", onClick: () => void vm.retry() }} /> : (
          <>
            <div className={styles.desktopTable}>
              <DataTable items={[...vm.items]} columns={columns(onOpen)} loading={vm.state === "loading"} scrollMode="page" emptyTitle="Chưa có hồ sơ RMA" emptyDescription="Không có hồ sơ phù hợp với bộ lọc đang áp dụng." />
            </div>
            <div className={styles.mobileCards} aria-label="Danh sách RMA dạng thẻ">
              {vm.items.map((item) => (
                <article className={styles.mobileCard} key={item.id}>
                  <div className={styles.mobileCardHeader}><Link onClick={() => onOpen(item.id)}>{item.code}</Link><StatusBadge value={item.status} /></div>
                  <div className={styles.mobileFields}>
                    <div className={styles.field}><span className={styles.fieldLabel}>Ticket</span><span>{item.ticketCode || `#${item.ticketId}`}</span></div>
                    <div className={styles.field}><span className={styles.fieldLabel}>Dự án</span><span>{item.projectCode || item.projectId}</span></div>
                    <div className={styles.field}><span className={styles.fieldLabel}>Người phụ trách</span><span>{item.ownerName || item.ownerEmail || `#${item.ownerId}`}</span></div>
                    <div className={styles.field}><span className={styles.fieldLabel}>Serial cũ / mới</span><span>{item.oldSerialSnapshot} / {item.newSerialCandidate || "—"}</span></div>
                    <div className={styles.field}><span className={styles.fieldLabel}>Bước tiếp theo</span><span>{nextStep(item)}</span></div>
                  </div>
                </article>
              ))}
              {vm.isEmpty && <PageState kind="empty" message="Chưa có hồ sơ RMA phù hợp." />}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <DefaultButton text="Trang trước" onClick={vm.previous} disabled={!vm.hasPrevious || vm.state === "loading"} />
              <DefaultButton text="Trang sau" onClick={vm.next} disabled={!vm.hasNext || vm.state === "loading"} />
            </div>
          </>
        )}
      </div>
    </PageLayout>
  );
};
