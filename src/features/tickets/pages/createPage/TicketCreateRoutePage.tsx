import * as React from "react";
import { ticketDiagnosticWarn } from "../../services/ticketDiagnostics";
import { useLocation, useNavigate } from "react-router-dom";

import { PageState } from "@core/ui/page/PageState";

import type { ITicketFormValues } from "../../components/TicketForm/TicketForm";
import type { ITicket } from "../../models/ITicket";
import { TicketCreatePage, type ITicketCreatePageProps } from "./TicketCreatePage";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import {
  ticketAttachmentValidationMessage,
  validateTicketAttachment,
} from "../../services/policies/TicketAttachmentPolicy";

export interface ITicketIntakeCreateContext {
  readonly id: number;
  readonly status?: string;
  readonly confirmedTicketId?: number | string;
  readonly initialValues: Partial<ITicketFormValues>;
}

interface IPendingIntakeTicket {
  readonly intakeId: number;
  readonly ticketId: number;
  readonly fingerprint: string;
}

const stableHash = (value: string): string => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
};

const pendingTicketStorageKey = (scope: string, intakeId: number): string =>
  `tss:tkt:intake:${stableHash(scope)}:${intakeId}:created-ticket`;

const formFingerprint = (values: ITicketFormValues): string => stableHash(JSON.stringify({
  summary: values.summary.trim(),
  description: values.description.trim(),
  requesterEmail: values.requesterEmail?.trim().toLowerCase() || "",
  customerId: values.customerId,
  projectId: values.supportProjectId ?? values.projectId,
  deviceId: values.deviceId,
  serial: values.serial?.trim() || "",
}));

const ticketFingerprint = (ticket: ITicket): string => stableHash(JSON.stringify({
  summary: ticket.summary.trim(),
  description: ticket.description.trim(),
  requesterEmail: ticket.requesterEmail?.trim().toLowerCase() || "",
  customerId: ticket.customerId,
  projectId: ticket.supportProjectId,
  deviceId: ticket.assetId,
  serial: ticket.serialNumber?.trim() || "",
}));

const readPendingTicket = (scope: string, intakeId: number): IPendingIntakeTicket | null | undefined => {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(pendingTicketStorageKey(scope, intakeId));
  } catch {
    return undefined;
  }
  if (!raw) return undefined;

  try {
    const parsed = JSON.parse(raw) as Partial<IPendingIntakeTicket>;
    if (parsed.intakeId !== intakeId || !Number.isInteger(parsed.ticketId) || Number(parsed.ticketId) <= 0 || typeof parsed.fingerprint !== "string") {
      return null;
    }
    return parsed as IPendingIntakeTicket;
  } catch {
    return null;
  }
};

const writePendingTicket = (scope: string, record: IPendingIntakeTicket): void => {
  try {
    window.localStorage.setItem(pendingTicketStorageKey(scope, record.intakeId), JSON.stringify(record));
  } catch {
    // Browser storage may be unavailable. The in-memory guard below still protects the current render session.
  }
};

const clearPendingTicket = (scope: string, intakeId: number): void => {
  try {
    window.localStorage.removeItem(pendingTicketStorageKey(scope, intakeId));
  } catch {
    // Nothing else is required when browser storage is unavailable.
  }
};

/** Owns navigation and the narrow INT-to-TKT create integration boundary. */
export const TicketCreateRoutePage: React.FC<
  Omit<ITicketCreatePageProps, "onCreated"> & {
    onIntakeConverted?: (intakeId: number, ticketId: number) => Promise<void>;
    intakeLoader?: (intakeId: number) => Promise<ITicketIntakeCreateContext | undefined>;
    createdTicketLoader?: (ticketId: number) => Promise<ITicket | undefined>;
    recoveryScope?: string;
  }
> = (props) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [intakeContext, setIntakeContext] = React.useState<ITicketIntakeCreateContext>();
  const [isFetchingIntake, setIsFetchingIntake] = React.useState(false);
  const [fetchError, setFetchError] = React.useState<string>();
  const [loadAttempt, setLoadAttempt] = React.useState(0);
  const intakeIdParam = React.useMemo(
    () => new URLSearchParams(location.search).get("intakeId"),
    [location.search],
  );
  const requestedIntakeId = intakeIdParam && /^\d+$/.test(intakeIdParam)
    ? Number(intakeIdParam)
    : undefined;
  const recoveryScope = props.recoveryScope || window.location.origin;

  React.useEffect(() => {
    setIntakeContext(undefined);
    setFetchError(undefined);

    if (!intakeIdParam) {
      setIsFetchingIntake(false);
      return;
    }
    if (!requestedIntakeId || requestedIntakeId <= 0) {
      setIsFetchingIntake(false);
      setFetchError("Mã yêu cầu tiếp nhận trên đường dẫn không hợp lệ.");
      return;
    }
    if (!props.intakeLoader) {
      setIsFetchingIntake(false);
      setFetchError("Không thể tải yêu cầu tiếp nhận từ đường dẫn này.");
      return;
    }

    let disposed = false;
    setIsFetchingIntake(true);
    props.intakeLoader(requestedIntakeId).then((item) => {
      if (disposed) return;
      if (item) setIntakeContext(item);
      else setFetchError("Không tìm thấy yêu cầu tiếp nhận này.");
    }).catch((error) => {
      if (!disposed) {
        setFetchError(toTicketUserMessage(error, "Không thể tải yêu cầu tiếp nhận."));
      }
    }).finally(() => {
      if (!disposed) setIsFetchingIntake(false);
    });

    return () => { disposed = true; };
  }, [intakeIdParam, loadAttempt, props.intakeLoader, requestedIntakeId]);

  const initializationKey = intakeContext ? `intake-${intakeContext.id}` : "manual";
  const createdTicketRef = React.useRef<ITicket>();
  const [recoveryState, setRecoveryState] = React.useState<{
    key: string;
    status: "loading" | "ready" | "error";
    error?: string;
  }>({ key: "manual", status: "ready" });
  const [recoveryAttempt, setRecoveryAttempt] = React.useState(0);

  React.useEffect(() => {
    createdTicketRef.current = undefined;
    if (!intakeContext) {
      setRecoveryState({ key: initializationKey, status: "ready" });
      return;
    }

    const pending = readPendingTicket(recoveryScope, intakeContext.id);
    if (pending === undefined) {
      setRecoveryState({ key: initializationKey, status: "ready" });
      return;
    }
    if (pending === null) {
      setRecoveryState({
        key: initializationKey,
        status: "error",
        error: "Dữ liệu khôi phục phiếu của yêu cầu tiếp nhận này không hợp lệ. Hệ thống đã khóa thao tác tạo mới để tránh trùng phiếu.",
      });
      return;
    }
    if (!props.createdTicketLoader) {
      setRecoveryState({
        key: initializationKey,
        status: "error",
        error: "Đã ghi nhận một phiếu được tạo cho yêu cầu tiếp nhận này nhưng không thể xác minh lại phiếu. Vui lòng liên hệ quản trị viên để tránh tạo trùng.",
      });
      return;
    }

    let disposed = false;
    setRecoveryState({ key: initializationKey, status: "loading" });
    props.createdTicketLoader(pending.ticketId).then((ticket) => {
      if (disposed) return;
      if (!ticket || ticketFingerprint(ticket) !== pending.fingerprint) {
        setRecoveryState({
          key: initializationKey,
          status: "error",
          error: "Không thể xác minh phiếu đã tạo trước đó cho yêu cầu tiếp nhận này. Hệ thống đã khóa thao tác tạo mới để tránh trùng phiếu.",
        });
        return;
      }
      createdTicketRef.current = ticket;
      setRecoveryState({ key: initializationKey, status: "ready" });
    }).catch((error) => {
      if (!disposed) {
        const detail = ` ${toTicketUserMessage(error, "Vui lòng thử lại hoặc liên hệ quản trị viên.")}`;
        setRecoveryState({
          key: initializationKey,
          status: "error",
          error: `Không thể tải lại phiếu đã tạo trước đó.${detail}`,
        });
      }
    });

    return () => { disposed = true; };
  }, [initializationKey, intakeContext, props.createdTicketLoader, recoveryAttempt, recoveryScope]);

  const dataSource = React.useMemo(() => ({
    ...props.dataSource,
    createTicket: async (values: ITicketFormValues): Promise<ITicket> => {
      if (intakeContext && createdTicketRef.current) return createdTicketRef.current;
      const ticket = await props.dataSource.createTicket(values);
      if (intakeContext) {
        createdTicketRef.current = ticket;
        writePendingTicket(recoveryScope, {
          intakeId: intakeContext.id,
          ticketId: ticket.id,
          fingerprint: formFingerprint(values),
        });
      }
      return ticket;
    },
  }), [intakeContext, props.dataSource, recoveryScope]);

  const mappedInitialValues = React.useMemo(
    () => intakeContext
      ? { ...props.initialValues, ...intakeContext.initialValues }
      : props.initialValues,
    [intakeContext, props.initialValues],
  );
  const hasLinkedAttachments = Boolean(
    mappedInitialValues.attachments?.some((attachment) => attachment.linkUrl),
  );
  const [preparedInitialValues, setPreparedInitialValues] = React.useState<{
    key: string;
    values: ITicketCreatePageProps["initialValues"];
  }>();

  React.useEffect(() => {
    let disposed = false;

    async function prepareLinkedAttachments(): Promise<void> {
      if (!hasLinkedAttachments) return;

      try {
        const processedAttachments = await Promise.all(
          (mappedInitialValues.attachments || []).map(async (attachment) => {
            if (attachment.linkUrl) {
              try {
                const response = await fetch(attachment.linkUrl);
                if (response.ok) {
                  const blob = await response.blob();
                  const file = new File([blob], attachment.name, { type: blob.type });
                  const validationCode = validateTicketAttachment({
                    name: attachment.name,
                    file,
                    size: file.size,
                    contentType: file.type,
                  });
                  if (validationCode) {
                    const validationMessage = ticketAttachmentValidationMessage(validationCode);
                    ticketDiagnosticWarn("[TKT_INTAKE_ATTACHMENT_INVALID]", {
                      fileName: attachment.name,
                      code: validationCode,
                      size: file.size,
                      contentType: file.type,
                    });
                    return {
                      ...attachment,
                      file: undefined,
                      linkUrl: undefined,
                      size: file.size,
                      status: "error" as const,
                      errorMessage: `Không thể import tệp từ Intake: ${validationMessage}.`,
                    };
                  }
                  return { ...attachment, file, linkUrl: undefined, size: file.size, isExisting: true };
                }
                ticketDiagnosticWarn("[TKT_INTAKE_ATTACHMENT_FETCH_FAILED]", {
                  fileName: attachment.name,
                  status: response.status,
                });
              } catch (error) {
                ticketDiagnosticWarn("[TKT_INTAKE_ATTACHMENT_FETCH_FAILED]", { fileName: attachment.name, error });
              }
              return {
                ...attachment,
                file: undefined,
                linkUrl: undefined,
                status: "error" as const,
                errorMessage: "Không thể tải tệp từ Intake về TKT. Vui lòng tải lại Intake hoặc thêm lại tệp.",
              };
            }
            return attachment;
          }),
        );

        if (!disposed) {
          setPreparedInitialValues({
            key: initializationKey,
            values: { ...mappedInitialValues, attachments: processedAttachments },
          });
        }
      } catch (error) {
        ticketDiagnosticWarn("[TKT_INTAKE_ATTACHMENT_PREPARE_FAILED]", { error });
        if (!disposed) {
          setPreparedInitialValues({ key: initializationKey, values: mappedInitialValues });
        }
      }
    }

    void prepareLinkedAttachments();
    return () => { disposed = true; };
  }, [hasLinkedAttachments, initializationKey, mappedInitialValues]);

  if (fetchError) {
    const invalidId = Boolean(intakeIdParam && !requestedIntakeId);
    return (
      <PageState
        kind="error"
        message={fetchError}
        action={invalidId
          ? { label: "Tạo phiếu thủ công", onClick: () => navigate("/tickets/new", { replace: true }) }
          : { label: "Thử lại", onClick: () => setLoadAttempt((current) => current + 1) }}
      />
    );
  }
  if (isFetchingIntake || Boolean(intakeIdParam && (!requestedIntakeId || intakeContext?.id !== requestedIntakeId))) {
    return <PageState kind="loading" message="Đang tải dữ liệu yêu cầu tiếp nhận..." />;
  }
  if (intakeContext && (intakeContext.status === "Confirmed" || intakeContext.confirmedTicketId)) {
    return <PageState kind="empty" message="Yêu cầu tiếp nhận này đã được chuyển thành phiếu hỗ trợ." />;
  }
  if (intakeContext && (recoveryState.key !== initializationKey || recoveryState.status === "loading")) {
    return <PageState kind="loading" message="Đang xác minh phiếu đã tạo trước đó..." />;
  }
  if (intakeContext && recoveryState.status === "error") {
    return (
      <PageState
        kind="error"
        message={recoveryState.error || "Không thể xác minh phiếu đã tạo trước đó."}
        action={{ label: "Thử xác minh lại", onClick: () => setRecoveryAttempt((current) => current + 1) }}
      />
    );
  }
  if (hasLinkedAttachments && preparedInitialValues?.key !== initializationKey) {
    return <PageState kind="loading" message="Đang tải dữ liệu đính kèm..." />;
  }

  const initialValues = hasLinkedAttachments
    ? preparedInitialValues?.values || mappedInitialValues
    : mappedInitialValues;

  return (
    <TicketCreatePage
      key={initializationKey}
      {...props}
      dataSource={dataSource}
      initialValues={initialValues}
      onCancel={() => navigate("/tickets")}
      onCreated={async (ticket) => {
        if (intakeContext && props.onIntakeConverted) {
          try {
            await props.onIntakeConverted(intakeContext.id, ticket.id);
            clearPendingTicket(recoveryScope, intakeContext.id);
          } catch (error) {
            const code = ticket.ticketNumber || `#${ticket.id}`;
            const reason = ` ${toTicketUserMessage(error, "Không thể hoàn tất liên kết yêu cầu tiếp nhận.")}`;
            throw new Error(`Phiếu ${code} đã được tạo nhưng chưa thể liên kết với yêu cầu tiếp nhận.${reason} Hãy thử lại; hệ thống sẽ xác minh và dùng lại phiếu đã tạo.`);
          }
        }
        const queryParam = intakeContext ? `?autoReplyFromIntake=${intakeContext.id}` : "";
        navigate(`/tickets/${ticket.id}${queryParam}`);
      }}
    />
  );
};

export default TicketCreateRoutePage;
