import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { ConfirmDialog } from "@core/ui/fields";
import { InlineAlert } from "@core/ui/InlineAlert";
import { useToast } from "@core/ui/Toast";
import DataTable, {
  type Column,
} from "@core/ui/table/DataTable";

import type { ISlaPolicyAdministrationRecord } from "../../models/ISlaPolicyAdministration";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { SlaDefinitionFlow } from "../forms";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import styles from "../../pages/SlaManagementPage.module.scss";

export const SlaDefinitionsSection: React.FC<{
  vm: SlaAdministrationVM;
}> = ({ vm }) => {
  const toast = useToast();
  const [seed, setSeed] =
    React.useState<ISlaPolicyAdministrationRecord>();
  const [formOpen, setFormOpen] = React.useState(false);
  const [archiveTarget, setArchiveTarget] =
    React.useState<ISlaPolicyAdministrationRecord>();
  const [isArchiving, setIsArchiving] = React.useState(false);

  const columns = React.useMemo<
    Column<ISlaPolicyAdministrationRecord>[]
  >(() => [
    {
      id: "code",
      title: "Mã SLA",
      width: "150px",
      sortAccessor: (policy) => policy.code,
      render: (policy) => <strong>{policy.code}</strong>,
    },
    {
      id: "severity",
      title: "Severity",
      width: "130px",
      render: (policy) => policy.severity,
    },
    {
      id: "response",
      title: "Response",
      width: "120px",
      render: (policy) => `${policy.responseMinutes}m`,
    },
    {
      id: "resolution",
      title: "Resolution",
      width: "130px",
      render: (policy) => policy.resolutionMinutes
        ? `${policy.resolutionMinutes}m`
        : "—",
    },
    {
      id: "effective",
      title: "Hiệu lực",
      width: "150px",
      sortAccessor: (policy) => policy.effectiveFrom,
      render: (policy) => (
        <div className={styles.cellStack}>
          <span>{policy.effectiveFrom}</span>
          <small>Priority {policy.priority}</small>
        </div>
      ),
    },
    {
      id: "version",
      title: "Version",
      width: "90px",
      sortAccessor: (policy) => policy.version,
      render: (policy) => `v${policy.version}`,
    },
    {
      id: "status",
      title: "Trạng thái",
      width: "120px",
      render: (policy) => (
        <span
          className={styles.statusBadge}
          data-status={policy.status}
        >
          {policy.status}
        </span>
      ),
    },
    {
      id: "actions",
      title: "Thao tác",
      sticky: "right",
      right: 0,
      width: "210px",
      render: (policy) => (
        <div className={styles.compactActions}>
          {vm.canManageCatalog && policy.status === "Published" && (
            <ActionButton
              iconName="BranchFork2"
              label="Tạo version mới"
              onClick={() => {
                setSeed(policy);
                setFormOpen(true);
              }}
              size="small"
              variant="ghost"
            />
          )}
          {vm.canManageCatalog && policy.status !== "Archived" && (
            <ActionButton
              iconName="Archive"
              label="Archive"
              onClick={() => setArchiveTarget(policy)}
              size="small"
              variant="ghost"
            />
          )}
        </div>
      ),
    },
  ], [vm.canManageCatalog]);

  const archive = async (): Promise<void> => {
    if (!archiveTarget) return;
    setIsArchiving(true);
    try {
      if (await vm.archive(archiveTarget.id)) {
        toast.success(
          `Đã archive ${archiveTarget.code} v${archiveTarget.version}.`,
        );
        setArchiveTarget(undefined);
      } else {
        toast.error(vm.error || "Không thể archive SLA.");
      }
    } finally {
      setIsArchiving(false);
    }
  };

  return (
    <>
      <SlaMetricStrip metrics={[
        { label: "T\u1ed5ng s\u1ed1 version", value: vm.policies.length },
        {
          label: "Published",
          value: vm.policies.filter((item) => item.status === "Published").length,
          tone: "success",
        },
        {
          label: "Draft",
          value: vm.policies.filter((item) => item.status === "Draft").length,
          tone: "warning",
        },
        {
          label: "Archived",
          value: vm.policies.filter((item) => item.status === "Archived").length,
        },
      ]} />
      <div className={styles.sectionToolbar}>
        <span>
          Published version là immutable; mọi thay đổi tạo version mới.
        </span>
        {vm.canManageCatalog && (
          <ActionButton
            iconName="Add"
            label="Tạo SLA Definition"
            onClick={() => {
              setSeed(undefined);
              setFormOpen(true);
            }}
            variant="full"
          />
        )}
      </div>

      {!vm.canManageCatalog && (
        <InlineAlert
          message="Bạn chỉ có quyền xem SLA catalog."
          type="info"
        />
      )}

      <DataTable
        columns={columns}
        emptyDescription="Tạo SLA Definition đầu tiên để bắt đầu catalog."
        emptyTitle="Chưa có SLA Definition"
        items={[...vm.policies]}
      />

      <SlaDefinitionFlow
        calendars={vm.calendars}
        onCancel={() => setFormOpen(false)}
        onPublish={async (draft) => {
          const saved = await vm.publish(draft);
          if (saved) toast.success("Publish SLA version thành công.");
          else toast.error(vm.error || "Không thể publish SLA.");
          return saved;
        }}
        open={formOpen}
        seed={seed}
      />

      <ConfirmDialog
        cancelDisabled={isArchiving}
        confirmDisabled={isArchiving}
        confirmLabel={isArchiving ? "Đang archive..." : "Archive"}
        open={!!archiveTarget}
        subText={archiveTarget
          ? `${archiveTarget.code} v${archiveTarget.version} sẽ ngừng được chọn cho cấu hình mới.`
          : ""}
        title="Archive SLA version?"
        onCancel={() => setArchiveTarget(undefined)}
        onConfirm={() => { void archive(); }}
      />
    </>
  );
};

export default SlaDefinitionsSection;
