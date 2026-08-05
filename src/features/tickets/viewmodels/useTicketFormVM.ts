import * as React from "react";
import type { TicketSeverity, TicketSource } from "@features/supportCore";
import type { ITicketCustomerOption, ITicketDeviceOption, ITicketScopeProjectOption } from "../components/TicketForm/TicketScopeFields";
import type { ITicketPriorityOption, ITicketSeverityOption, ITicketTypeOption } from "../components/TicketForm/TicketClassificationFields";
import type { IAttachmentItem } from "../components/TicketForm/TicketAttachmentField";
import type { ITicketSystemResolutionValues } from "../components/TicketForm/TicketSystemResolutionCard";
import type { ITicketConfirmSummary } from "../components/TicketForm/TicketConfirmDialog";
import { validateTicketForm, type TicketFormErrors, type TicketFormField } from "../components/TicketForm/TicketFormValidation";

export interface ITicketFormValues {
  summary: string;
  description?: string;
  requesterName?: string;
  requesterEmail: string;
  source: TicketSource;
  ticketType?: string;
  customerId?: number;
  projectId?: number;
  supportProjectId?: number;
  deviceId?: number;
  serial: string;
  severityId?: number;
  /** Transitional compatibility; never pass legacy Severity as a create payload field. */
  severity?: TicketSeverity;
  priority?: string;
  isOverride?: boolean;
  overrideReason?: string;
  attachments?: readonly IAttachmentItem[];
}

export interface IUseTicketFormVMOptions {
  initialValues: ITicketFormValues;
  supportCustomers?: readonly ITicketCustomerOption[];
  supportProjects?: readonly ITicketScopeProjectOption[];
  supportDevices?: readonly ITicketDeviceOption[];
  severityOptions?: readonly ITicketSeverityOption[];
  priorityOptions?: readonly ITicketPriorityOption[];
  ticketTypeOptions?: readonly ITicketTypeOption[];
  onSubmit(values: ITicketFormValues): Promise<void> | void;
  onCancel?(): void;
}

export const useTicketFormVM = ({
  initialValues,
  supportCustomers = [],
  supportProjects = [],
  supportDevices = [],
  severityOptions = [],
  priorityOptions = [],
  ticketTypeOptions = [],
  onSubmit,
  onCancel,
}: IUseTicketFormVMOptions) => {
  const [values, setValues] = React.useState<ITicketFormValues>(() => ({
    ...initialValues,
    description: initialValues.description || "",
    requesterName: initialValues.requesterName || "",
    serial: initialValues.serial || "",
    ticketType: initialValues.ticketType || "",
    supportProjectId: initialValues.supportProjectId ?? initialValues.projectId,
    projectId: initialValues.projectId ?? initialValues.supportProjectId,
    attachments: initialValues.attachments || [],
  }));

  const [errors, setErrors] = React.useState<TicketFormErrors>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | undefined>();
  const [createdTicketCode, setCreatedTicketCode] = React.useState<string | undefined>();

  // Cascading scope updates
  const handleScopeChange = (field: string, value: number | string | boolean | undefined): void => {
    if (field === "customerId") {
      const custId = value as number | undefined;
      setValues((prev) => ({
        ...prev,
        customerId: custId,
        supportProjectId: undefined,
        projectId: undefined,
        deviceId: undefined,
        serial: "",
      }));
      return;
    }
    if (field === "supportProjectId" || field === "projectId") {
      const projId = value as number | undefined;
      const foundProj = supportProjects.find((p) => p.id === projId);
      const autoCustId = foundProj?.customerId;
      setValues((prev) => ({
        ...prev,
        supportProjectId: projId,
        projectId: projId,
        ...(autoCustId ? { customerId: autoCustId } : {}),
        deviceId: undefined,
        serial: "",
      }));
      return;
    }
    if (field === "deviceId") {
      const devId = value as number | undefined;
      const foundDev = supportDevices.find((d) => d.id === devId);
      const autoProjId = foundDev?.supportProjectId;
      const devSerial = foundDev?.serial || foundDev?.serialNumber;
      setValues((prev) => ({
        ...prev,
        deviceId: devId,
        ...(devSerial ? { serial: devSerial } : {}),
        ...(autoProjId ? { supportProjectId: autoProjId, projectId: autoProjId } : {}),
      }));
      return;
    }
    if (field === "serial") {
      const serialVal = (value as string) || "";
      const foundDev = supportDevices.find(
        (d) => (d.serial || d.serialNumber || "").trim().toLowerCase() === serialVal.trim().toLowerCase(),
      );
      const autoDevId = foundDev?.id;
      const autoProjId = foundDev?.supportProjectId;
      const foundProj = autoProjId ? supportProjects.find((p) => p.id === autoProjId) : undefined;
      const autoCustId = foundProj?.customerId;
      setValues((prev) => ({
        ...prev,
        serial: serialVal,
        ...(autoDevId ? { deviceId: autoDevId } : {}),
        ...(autoProjId ? { supportProjectId: autoProjId, projectId: autoProjId } : {}),
        ...(autoCustId ? { customerId: autoCustId } : {}),
      }));
      return;
    }
    setValues((prev) => ({ ...prev, [field]: value }));
  };

  const updateField = (field: TicketFormField, value: any): void => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  // Resolution preview calculation
  const resolution = React.useMemo<ITicketSystemResolutionValues>(() => {
    const cust = supportCustomers.find((c) => c.id === values.customerId);
    const proj = supportProjects.find((p) => p.id === (values.supportProjectId ?? values.projectId));
    const dev = supportDevices.find((d) => d.id === values.deviceId);
    const sev = severityOptions.find((s) => s.id === values.severityId);

    const hasEnoughData = Boolean(cust && proj && values.ticketType);

    let slaName = "SLA Standard (24x7)";
    let firstResponseTarget = "60 phút";
    let resolutionTarget = "8 giờ";
    let recommendedTeam = "Network & Infrastructure Support";

    if (sev?.code === "Critical" || sev?.code === "P1" || values.priority === "P1") {
      slaName = "SLA Gold (Critical Response)";
      firstResponseTarget = "15 phút";
      resolutionTarget = "2 giờ";
      recommendedTeam = "L2 High Severity Incident Team";
    } else if (sev?.code === "High" || values.priority === "P2") {
      slaName = "SLA Silver (High Priority)";
      firstResponseTarget = "30 phút";
      resolutionTarget = "4 giờ";
    }

    return {
      customerName: cust?.label,
      projectName: proj?.label,
      deviceName: dev?.label,
      serialNumber: values.serial,
      slaName,
      firstResponseTarget,
      resolutionTarget,
      recommendedTeam,
      isProjectActive: proj?.isActive !== false,
      hasEnoughData,
    };
  }, [values, supportCustomers, supportProjects, supportDevices, severityOptions]);

  // Confirm Summary
  const confirmSummary = React.useMemo<ITicketConfirmSummary>(() => {
    const cust = supportCustomers.find((c) => c.id === values.customerId);
    const proj = supportProjects.find((p) => p.id === (values.supportProjectId ?? values.projectId));
    const sev = severityOptions.find((s) => s.id === values.severityId);

    return {
      summary: values.summary,
      customerName: cust?.label,
      projectName: proj?.label,
      severityLabel: sev?.label || sev?.code,
      priorityLabel: values.priority,
      ticketTypeLabel: values.ticketType,
      slaName: resolution.slaName,
      recommendedTeam: resolution.recommendedTeam,
      isOverride: values.isOverride,
      overrideReason: values.overrideReason,
    };
  }, [values, supportCustomers, supportProjects, severityOptions, resolution]);

  const initiateSubmit = (): void => {
    const nextErrors = validateTicketForm(values);
    if (values.isOverride && !values.overrideReason?.trim()) {
      nextErrors.overrideReason = "Vui lòng nhập lý do tạo ngoại lệ.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setIsConfirmDialogOpen(true);
  };

  const confirmAndSubmit = async (): Promise<void> => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError(undefined);
    try {
      await onSubmit(values);
      setIsConfirmDialogOpen(false);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Không thể tạo phiếu yêu cầu. Vui lòng thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    values,
    errors,
    isSubmitting,
    isConfirmDialogOpen,
    submitError,
    createdTicketCode,
    resolution,
    confirmSummary,
    handleScopeChange,
    updateField,
    initiateSubmit,
    confirmAndSubmit,
    cancelConfirm: () => setIsConfirmDialogOpen(false),
    onCancel,
  };
};
