import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import CustomTextField from "@core/ui/fields/CustomTextField";
import { InlineAlert } from "@core/ui/InlineAlert";
import { TICKET_SOURCES } from "@features/supportCore";
import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
import type { ITicket } from "../../models/ITicket";
import type {
  ITicketCustomerOption,
  ITicketDeviceOption,
  ITicketScopeProjectOption,
} from "../TicketForm/TicketScopeFields";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import styles from "../../styles/TicketActionPanel.module.scss";

export interface IUpdateTicketMetadataValues {
  summary: string;
  description: string;
  requesterName?: string;
  requesterEmail?: string;
  source?: string;
  customerId?: number;
  projectId?: number;
  deviceId?: number;
  serialNumber?: string;
  reason: string;
}

export interface ITicketMetadataEditFormProps {
  readonly ticket: ITicket;
  readonly catalogAdapter?: TicketCatalogAdapter;
  onBack(): void;
  onSubmit(values: IUpdateTicketMetadataValues, expectedVersion?: string): Promise<void> | void;
  onSuccess(message: string): void;
  onError(message: string): void;
}

const EMPTY_CUSTOMERS: readonly ITicketCustomerOption[] = [];
const EMPTY_PROJECTS: readonly ITicketScopeProjectOption[] = [];
const EMPTY_DEVICES: readonly ITicketDeviceOption[] = [];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const TicketMetadataEditForm: React.FC<ITicketMetadataEditFormProps> = ({
  ticket,
  catalogAdapter,
  onBack,
  onSubmit,
  onSuccess,
  onError,
}) => {
  const isScopeEditable = ticket.status === "New";
  const [summary, setSummary] = React.useState(ticket.summary || "");
  const [description, setDescription] = React.useState(ticket.description || "");
  const [requesterName, setRequesterName] = React.useState(ticket.requesterName || "");
  const [requesterEmail, setRequesterEmail] = React.useState(ticket.requesterEmail || "");
  const [source, setSource] = React.useState<string>(ticket.source || "Email");
  const [customerId, setCustomerId] = React.useState<number | undefined>(ticket.customerId);
  const [projectId, setProjectId] = React.useState<number | undefined>(ticket.supportProjectId);
  const [deviceId, setDeviceId] = React.useState<number | undefined>(ticket.assetId);
  const [serialNumber, setSerialNumber] = React.useState(ticket.serialNumber || "");
  const [reason, setReason] = React.useState("");

  const [customers, setCustomers] = React.useState<readonly ITicketCustomerOption[]>(EMPTY_CUSTOMERS);
  const [projects, setProjects] = React.useState<readonly ITicketScopeProjectOption[]>(EMPTY_PROJECTS);
  const [devices, setDevices] = React.useState<readonly ITicketDeviceOption[]>(EMPTY_DEVICES);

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
    if (!catalogAdapter) return;
    let active = true;
    setIsLoadingCustomers(true);
    const loadCustomers = typeof catalogAdapter.loadCustomersForScopeCorrection === "function"
      ? catalogAdapter.loadCustomersForScopeCorrection()
      : catalogAdapter.loadCustomers();
    void loadCustomers
      .then((loaded) => {
        if (active) setCustomers(loaded);
      })
      .catch((loadError) => {
        if (active) setError(toTicketUserMessage(loadError, "Không thể tải danh sách Khách hàng."));
      })
      .finally(() => {
        if (active) setIsLoadingCustomers(false);
      });
    return () => {
      active = false;
    };
  }, [catalogAdapter]);

  React.useEffect(() => {
    const requestVersion = projectRequestVersionRef.current + 1;
    projectRequestVersionRef.current = requestVersion;
    const preserveInitialSelection = !customerEffectInitializedRef.current;
    customerEffectInitializedRef.current = true;
    setProjects([]);
    setDevices([]);

    if (!preserveInitialSelection || !customerId) {
      setProjectId(undefined);
      setDeviceId(undefined);
      setSerialNumber("");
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
    void loadProjects
      .then((loaded) => {
        if (active && projectRequestVersionRef.current === requestVersion) setProjects(loaded);
      })
      .catch((loadError) => {
        if (active && projectRequestVersionRef.current === requestVersion) {
          setError(toTicketUserMessage(loadError, "Không thể tải danh sách Dự án."));
        }
      })
      .finally(() => {
        if (active && projectRequestVersionRef.current === requestVersion) setIsLoadingProjects(false);
      });
    return () => {
      active = false;
    };
  }, [catalogAdapter, customerId]);

  React.useEffect(() => {
    const requestVersion = deviceRequestVersionRef.current + 1;
    deviceRequestVersionRef.current = requestVersion;
    const preserveInitialSelection = !projectEffectInitializedRef.current;
    projectEffectInitializedRef.current = true;
    setDevices([]);

    if (!preserveInitialSelection || !projectId) {
      setDeviceId(undefined);
      setSerialNumber("");
    }
    if (!catalogAdapter || !projectId) {
      setIsLoadingDevices(false);
      return () => undefined;
    }
    let active = true;
    setIsLoadingDevices(true);
    void catalogAdapter
      .loadDevices(projectId)
      .then((loaded) => {
        if (active && deviceRequestVersionRef.current === requestVersion) setDevices(loaded);
      })
      .catch((loadError) => {
        if (active && deviceRequestVersionRef.current === requestVersion) {
          setError(toTicketUserMessage(loadError, "Không thể tải danh sách Thiết bị."));
        }
      })
      .finally(() => {
        if (active && deviceRequestVersionRef.current === requestVersion) setIsLoadingDevices(false);
      });
    return () => {
      active = false;
    };
  }, [catalogAdapter, projectId]);

  const handleProjectChange = (value: string): void => {
    const nextProjectId = Number(value) || undefined;
    setProjectId(nextProjectId);
    const project = projects.find((candidate) => candidate.id === nextProjectId);
    if (project?.customerId !== undefined && project.customerId !== customerId) {
      setCustomerId(project.customerId);
    }
  };

  const handleDeviceChange = (value: string): void => {
    const nextDeviceId = Number(value) || undefined;
    setDeviceId(nextDeviceId);
    if (nextDeviceId) {
      const selected = devices.find((d) => d.id === nextDeviceId);
      if (selected) {
        const sn = selected.serialNumber || selected.serial || "";
        if (sn) setSerialNumber(sn);
      }
    }
  };

  const emailInvalid = requesterEmail.trim() !== "" && !EMAIL_REGEX.test(requesterEmail.trim());

  const handleSubmit = async (): Promise<void> => {
    if (isSubmitting) return;
    if (!summary.trim()) {
      setError("Vui lòng nhập tiêu đề phiếu yêu cầu.");
      return;
    }
    if (isScopeEditable && !description.trim()) {
      setError("Vui lòng nhập mô tả phiếu yêu cầu.");
      return;
    }
    if (emailInvalid) {
      setError("Email người yêu cầu không hợp lệ.");
      return;
    }
    if (!reason.trim()) {
      setError("Vui lòng nhập lý do chỉnh sửa thông tin.");
      return;
    }

    setError(undefined);
    setIsSubmitting(true);
    try {
      await onSubmit(
        {
          summary: summary.trim(),
          description: description.trim(),
          requesterName: requesterName.trim() || undefined,
          requesterEmail: requesterEmail.trim() || undefined,
          source: source.trim() || undefined,
          customerId: isScopeEditable ? customerId : undefined,
          projectId: isScopeEditable ? projectId : undefined,
          deviceId: isScopeEditable ? deviceId : undefined,
          serialNumber: isScopeEditable ? (serialNumber.trim() || undefined) : undefined,
          reason: reason.trim(),
        },
        ticket.version,
      );
      onSuccess("Đã cập nhật thông tin phiếu yêu cầu thành công.");
    } catch (submitError) {
      const message = toTicketUserMessage(submitError, "Không thể cập nhật thông tin phiếu yêu cầu.");
      setError(message);
      onError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox}>
      <h4>Chỉnh sửa thông tin phiếu yêu cầu</h4>
      <InlineAlert
        type="info"
        message={
          isScopeEditable
            ? "Chỉnh sửa thông tin tiếp nhận và phạm vi thiết bị khi phiếu ở trạng thái Mới tạo."
            : "Chỉnh sửa thông tin tiếp nhận (tiêu đề, mô tả, người yêu cầu). Phạm vi Khách hàng & Thiết bị đã được cố định cho trạng thái hiện tại."
        }
      />
      {error && (
        <div className={styles.formError} role="alert">
          {error}
        </div>
      )}

      {/* Thông tin tiếp nhận */}
      <CustomTextField
        disabled={isSubmitting}
        label="Tiêu đề phiếu"
        onChange={setSummary}
        placeholder="Nhập tiêu đề phiếu..."
        required={isScopeEditable}
        value={summary}
      />

      <CustomTextField
        disabled={isSubmitting}
        label="Mô tả chi tiết"
        multiline
        onChange={setDescription}
        placeholder="Nhập mô tả chi tiết sự cố / yêu cầu..."
        required
        rows={3}
        value={description}
      />

      <div className={styles.formGrid}>
        <CustomTextField
          disabled={isSubmitting}
          label="Tên người yêu cầu"
          onChange={setRequesterName}
          placeholder="Nhập họ tên người yêu cầu..."
          value={requesterName}
        />
        <CustomTextField
          disabled={isSubmitting}
          error={emailInvalid ? "Email không đúng định dạng" : undefined}
          label="Email người yêu cầu"
          onChange={setRequesterEmail}
          placeholder="example@company.com"
          type="email"
          value={requesterEmail}
        />
        <DropdownField
          disabled={isSubmitting}
          label="Kênh tiếp nhận"
          onChange={setSource}
          options={TICKET_SOURCES.map((s) => ({ value: s, label: s }))}
          required
          value={source}
        />
      </div>

      {/* Phạm vi xử lý */}
      <div style={{ marginTop: 8 }}>
        <h5 style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 700, color: "#0f172a" }}>
          Phạm vi xử lý (Khách hàng & Thiết bị){!isScopeEditable && <span style={{ fontWeight: 400, color: "#64748b", fontSize: 12 }}> (Đã cố định)</span>}
        </h5>
        <div className={styles.formGrid}>
          <DropdownField
            disabled={isSubmitting || !isScopeEditable || isLoadingCustomers}
            label="Khách hàng"
            onChange={(value) => {
              if (!isScopeEditable) return;
              setCustomerId(Number(value) || undefined);
              setError(undefined);
            }}
            options={
              customers.length > 0
                ? customers.map((c) => ({ value: String(c.id), label: c.label }))
                : (customerId ? [{ value: String(customerId), label: ticket.customerSnapshot?.name || ticket.customerSnapshot?.code || String(customerId) }] : [])
            }
            placeholder={isLoadingCustomers ? "Đang tải Khách hàng..." : "Chọn Khách hàng..."}
            searchable
            value={customerId ? String(customerId) : ""}
          />
          <DropdownField
            disabled={isSubmitting || !isScopeEditable || !customerId || isLoadingProjects}
            label="Dự án"
            onChange={isScopeEditable ? handleProjectChange : () => undefined}
            options={
              projects.length > 0
                ? projects.map((p) => ({ value: String(p.id), label: p.label }))
                : (projectId ? [{ value: String(projectId), label: ticket.projectSnapshot?.name || ticket.projectSnapshot?.code || String(projectId) }] : [])
            }
            placeholder={isLoadingProjects ? "Đang tải Dự án..." : "Chọn Dự án..."}
            searchable
            value={projectId ? String(projectId) : ""}
          />
          <DropdownField
            disabled={isSubmitting || !isScopeEditable || !projectId || isLoadingDevices}
            label="Thiết bị"
            onChange={isScopeEditable ? handleDeviceChange : () => undefined}
            options={
              devices.length > 0
                ? devices.map((d) => ({
                    value: String(d.id),
                    label: `${d.label}${d.serialNumber ? ` – ${d.serialNumber}` : ""}`,
                  }))
                : (deviceId ? [{ value: String(deviceId), label: ticket.deviceSnapshot?.name || ticket.deviceSnapshot?.code || String(deviceId) }] : [])
            }
            placeholder={isLoadingDevices ? "Đang tải Thiết bị..." : "Để trống nếu chưa xác minh được..."}
            searchable
            value={deviceId ? String(deviceId) : ""}
          />
          <CustomTextField
            disabled={isSubmitting || !isScopeEditable}
            label="Serial Number"
            onChange={isScopeEditable ? setSerialNumber : () => undefined}
            placeholder="Nhập Serial Number..."
            value={serialNumber}
          />
        </div>
      </div>

      {/* Lý do chỉnh sửa */}
      <CustomTextField
        disabled={isSubmitting}
        label="Lý do chỉnh sửa"
        multiline
        onChange={setReason}
        placeholder="Nhập lý do và căn cứ cập nhật thông tin phiếu..."
        required
        rows={3}
        value={reason}
      />

      <div className={styles.stickyFooter}>
        <ActionButton disabled={isSubmitting} iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        <ActionButton
          disabled={isSubmitting || !summary.trim() || (isScopeEditable && !description.trim()) || !reason.trim() || emailInvalid}
          iconName="Save"
          label={isSubmitting ? "Đang lưu..." : "Lưu thay đổi"}
          loading={isSubmitting}
          onClick={() => void handleSubmit()}
          variant="full"
        />
      </div>
    </div>
  );
};
