import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import CustomTextField from "@core/ui/fields/CustomTextField";
import { InlineAlert } from "@core/ui/InlineAlert";
import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
import type { ITicket } from "../../models/ITicket";
import type { ITicketScopeCorrectionInput } from "../../contracts/ITicketContracts";
import type {
  ITicketCustomerOption,
  ITicketDeviceOption,
  ITicketScopeProjectOption,
} from "../TicketForm/TicketScopeFields";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import styles from "../../styles/TicketActionPanel.module.scss";

export type ITicketScopeCorrectionValues = ITicketScopeCorrectionInput;

export interface ITicketScopeCorrectionFormProps {
  readonly ticket: ITicket;
  readonly catalogAdapter?: TicketCatalogAdapter;
  readonly embedded?: boolean;
  onBack(): void;
  onSubmit(values: ITicketScopeCorrectionValues, expectedVersion?: string): Promise<void> | void;
  onValuesChange?(values: ITicketScopeCorrectionValues, isReady: boolean): void;
  onSuccess(message: string): void;
  onError(message: string): void;
}

const EMPTY_CUSTOMERS: readonly ITicketCustomerOption[] = [];
const EMPTY_PROJECTS: readonly ITicketScopeProjectOption[] = [];
const EMPTY_DEVICES: readonly ITicketDeviceOption[] = [];

export const TicketScopeCorrectionForm: React.FC<ITicketScopeCorrectionFormProps> = ({
  ticket,
  catalogAdapter,
  embedded = false,
  onBack,
  onSubmit,
  onValuesChange,
  onSuccess,
  onError,
}) => {
  const [customers, setCustomers] = React.useState<readonly ITicketCustomerOption[]>(EMPTY_CUSTOMERS);
  const [projects, setProjects] = React.useState<readonly ITicketScopeProjectOption[]>(EMPTY_PROJECTS);
  const [devices, setDevices] = React.useState<readonly ITicketDeviceOption[]>(EMPTY_DEVICES);
  const [customerId, setCustomerId] = React.useState<number | undefined>(ticket.customerId);
  const [projectId, setProjectId] = React.useState<number | undefined>(ticket.supportProjectId);
  const [deviceId, setDeviceId] = React.useState<number | undefined>(ticket.assetId);
  const [reason, setReason] = React.useState("");
  const [isLoadingCustomers, setIsLoadingCustomers] = React.useState(false);
  const [isLoadingProjects, setIsLoadingProjects] = React.useState(false);
  const [isLoadingDevices, setIsLoadingDevices] = React.useState(false);
  const [error, setError] = React.useState<string | undefined>();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const projectRequestVersionRef = React.useRef(0);
  const deviceRequestVersionRef = React.useRef(0);
  const customerEffectInitializedRef = React.useRef(false);
  const projectEffectInitializedRef = React.useRef(false);

  React.useEffect(() => {
    const values = { customerId, projectId, deviceId, reason: reason.trim() };
    onValuesChange?.(values, Boolean(customerId && projectId && reason.trim()));
  }, [customerId, deviceId, onValuesChange, projectId, reason]);

  React.useEffect(() => {
    if (!catalogAdapter) {
      setError("Danh mục Customer/Project/Device chưa được cấu hình.");
      return;
    }
    let active = true;
    setIsLoadingCustomers(true);
    const loadCustomers = typeof catalogAdapter.loadCustomersForScopeCorrection === "function"
      ? catalogAdapter.loadCustomersForScopeCorrection()
      : catalogAdapter.loadCustomers();
    void loadCustomers.then((loaded) => {
      if (active) setCustomers(loaded);
    }).catch((loadError) => {
      if (active) setError(toTicketUserMessage(loadError, "Không thể tải danh sách Customer."));
    }).finally(() => {
      if (active) setIsLoadingCustomers(false);
    });
    return () => { active = false; };
  }, [catalogAdapter]);

  React.useEffect(() => {
    const requestVersion = projectRequestVersionRef.current + 1;
    projectRequestVersionRef.current = requestVersion;
    const preserveInitialSelection = !customerEffectInitializedRef.current;
    customerEffectInitializedRef.current = true;
    setProjects([]);
    setDevices([]);
    // Keep the ticket's existing canonical Project/Device on the initial
    // render. Subsequent Customer changes intentionally clear dependent
    // selections so a stale relationship cannot be submitted.
    if (!preserveInitialSelection || !customerId) {
      setProjectId(undefined);
      setDeviceId(undefined);
    }
    if (!catalogAdapter || !customerId) {
      setIsLoadingProjects(false);
      return () => undefined;
    }
    let active = true;
    setIsLoadingProjects(true);
    const loadProjects = typeof catalogAdapter.loadProjectsForScopeCorrection === "function"
      ? catalogAdapter.loadProjectsForScopeCorrection(customerId)
      : catalogAdapter.loadProjects(customerId);
    void loadProjects.then((loaded) => {
      if (active && projectRequestVersionRef.current === requestVersion) setProjects(loaded);
    }).catch((loadError) => {
      if (active && projectRequestVersionRef.current === requestVersion) setError(toTicketUserMessage(loadError, "Không thể tải danh sách Dự án."));
    }).finally(() => {
      if (active && projectRequestVersionRef.current === requestVersion) setIsLoadingProjects(false);
    });
    return () => { active = false; };
  }, [catalogAdapter, customerId]);

  React.useEffect(() => {
    const requestVersion = deviceRequestVersionRef.current + 1;
    deviceRequestVersionRef.current = requestVersion;
    const preserveInitialSelection = !projectEffectInitializedRef.current;
    projectEffectInitializedRef.current = true;
    setDevices([]);
    // Preserve an existing Device while its initial Project catalog loads;
    // reset it only after the user changes Project.
    if (!preserveInitialSelection || !projectId) setDeviceId(undefined);
    if (!catalogAdapter || !projectId) {
      setIsLoadingDevices(false);
      return () => undefined;
    }
    let active = true;
    setIsLoadingDevices(true);
    void catalogAdapter.loadDevices(projectId).then((loaded) => {
      if (active && deviceRequestVersionRef.current === requestVersion) setDevices(loaded);
    }).catch((loadError) => {
      if (active && deviceRequestVersionRef.current === requestVersion) setError(toTicketUserMessage(loadError, "Không thể tải danh sách Thiết bị."));
    }).finally(() => {
      if (active && deviceRequestVersionRef.current === requestVersion) setIsLoadingDevices(false);
    });
    return () => { active = false; };
  }, [catalogAdapter, projectId]);

  const handleProjectChange = (value: string): void => {
    const nextProjectId = Number(value) || undefined;
    setProjectId(nextProjectId);
    const project = projects.find((candidate) => candidate.id === nextProjectId);
    if (project?.customerId !== undefined && project.customerId !== customerId) setCustomerId(project.customerId);
  };

  const handleSubmit = async (): Promise<void> => {
    if (isSubmitting) return;
    if (!customerId || !projectId) {
      setError("Vui lòng chọn Customer và Dự án cần hiệu chỉnh.");
      return;
    }
    if (!reason.trim()) {
      setError("Vui lòng nhập lý do hiệu chỉnh phạm vi.");
      return;
    }
    setError(undefined);
    setIsSubmitting(true);
    try {
      await onSubmit({ customerId, projectId, deviceId, reason: reason.trim() }, ticket.version);
      onSuccess("Đã bổ sung phạm vi cho Ticket. SLA Out of scope được giữ nguyên theo nghiệp vụ.");
    } catch (submitError) {
      const message = toTicketUserMessage(submitError, "Không thể hiệu chỉnh phạm vi Ticket.");
      setError(message);
      onError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox}>
      <h4>Hiệu chỉnh phạm vi Ticket</h4>
      <InlineAlert
        type="warning"
        message="Chỉ dùng khi đã xác minh SN ngoài phạm vi. Hệ thống sẽ kiểm tra lại quan hệ Customer – Dự án – Thiết bị và giữ nguyên lịch sử SLA ngoài phạm vi."
      />
      {error && <div className={styles.formError} role="alert">{error}</div>}
      <div className={styles.formGrid}>
        <DropdownField
          disabled={isSubmitting || isLoadingCustomers}
          label="Khách hàng"
          onChange={(value) => {
            setCustomerId(Number(value) || undefined);
            setError(undefined);
          }}
          options={customers.map((customer) => ({ value: String(customer.id), label: customer.label }))}
          placeholder={isLoadingCustomers ? "Đang tải Khách hàng..." : "Chọn Khách hàng..."}
          required
          searchable
          value={customerId ? String(customerId) : ""}
        />
        <DropdownField
          disabled={isSubmitting || !customerId || isLoadingProjects}
          label="Dự án"
          onChange={handleProjectChange}
          options={projects.map((project) => ({
            value: String(project.id),
            label: project.label,
            badge: project.isActive === false ? "Hết hạn" : undefined,
          }))}
          placeholder={isLoadingProjects ? "Đang tải Dự án..." : "Chọn Dự án..."}
          required
          searchable
          value={projectId ? String(projectId) : ""}
        />
        <DropdownField
          disabled={isSubmitting || !projectId || isLoadingDevices}
          label="Thiết bị (tuỳ chọn)"
          onChange={(value) => setDeviceId(Number(value) || undefined)}
          options={devices.map((device) => ({ value: String(device.id), label: `${device.label}${device.serialNumber ? ` – ${device.serialNumber}` : ""}` }))}
          placeholder={isLoadingDevices ? "Đang tải Thiết bị..." : "Để trống nếu chưa xác minh được..."}
          searchable
          value={deviceId ? String(deviceId) : ""}
        />
      </div>
      <CustomTextField
        disabled={isSubmitting}
        label="Lý do hiệu chỉnh"
        multiline
        onChange={setReason}
        placeholder="Nhập căn cứ xác minh và lý do gắn Ticket vào Dự án..."
        required
        rows={4}
        value={reason}
      />
      {!embedded && <div className={styles.stickyFooter}>
        <ActionButton disabled={isSubmitting} iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        <ActionButton
          disabled={isSubmitting || !customerId || !projectId || !reason.trim()}
          iconName="Save"
          label={isSubmitting ? "Đang xử lý..." : "Xác nhận hiệu chỉnh"}
          loading={isSubmitting}
          onClick={() => void handleSubmit()}
          variant="full"
        />
      </div>}
    </div>
  );
};
