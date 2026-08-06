import * as React from "react";
import {
  ChoiceGroup,
  Dropdown,
  type IChoiceGroupOption,
  type IDropdownOption,
} from "@fluentui/react";
import type { FormTemplateAction } from "../../models/formTemplate";
import type { IRuntimeFormContext } from "../../models/runtimeForm";
import type {
  IFrmScopeCatalogPort,
  ISampleTicketOption,
} from "../../contracts/IFrmScopeCatalogPort";
import { useScopeCatalogOptions } from "../FormTemplateCatalog/useScopeCatalogOptions";
import styles from "./TemplatePreview.module.scss";

export type PreviewMode = "ticket" | "custom";

export interface ISampleTicketSelectorProps {
  mode: PreviewMode;
  context: IRuntimeFormContext;
  selectedTicketCode?: string;
  scopeCatalogPort?: IFrmScopeCatalogPort;
  disabled?: boolean;
  onChangeMode(mode: PreviewMode): void;
  onChangeContext(nextContext: IRuntimeFormContext): void;
  onSelectTicket(ticket: ISampleTicketOption): void;
}

const ACTION_OPTIONS: IDropdownOption[] = [
  { key: "Create", text: "Tiếp nhận (Create)" },
  { key: "Update", text: "Cập nhật (Update)" },
  { key: "Resolve", text: "Xử lý xong (Resolve)" },
  { key: "Close", text: "Đóng (Close)" },
  { key: "Escalate", text: "Chuyển cấp (Escalate)" },
  { key: "Approve", text: "Phê duyệt (Approve)" },
];

const MODE_OPTIONS: IChoiceGroupOption[] = [
  {
    key: "ticket",
    text: "Chọn Ticket mẫu có sẵn (Chế độ chính)",
  },
  {
    key: "custom",
    text: "Tự cấu hình ngữ cảnh (Chế độ nâng cao / QA)",
  },
];

export const SampleTicketSelector: React.FC<ISampleTicketSelectorProps> = ({
  mode,
  context,
  selectedTicketCode = "",
  scopeCatalogPort,
  disabled,
  onChangeMode,
  onChangeContext,
  onSelectTicket,
}) => {
  const [ticketList, setTicketList] = React.useState<readonly ISampleTicketOption[]>([]);
  const [ticketLoadError, setTicketLoadError] = React.useState<string>();
  const [isLoadingTickets, setIsLoadingTickets] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    setTicketList([]);
    setTicketLoadError(undefined);

    if (!scopeCatalogPort?.listSampleTickets) {
      setTicketLoadError("Chưa kết nối được catalog Ticket từ SharePoint.");
      return () => {
        active = false;
      };
    }

    setIsLoadingTickets(true);
    void scopeCatalogPort.listSampleTickets()
      .then((fetched) => {
        if (active) setTicketList(fetched);
      })
      .catch(() => {
        if (active) {
          setTicketLoadError("Không thể tải Ticket mẫu từ SharePoint.");
        }
      })
      .then(() => {
        if (active) setIsLoadingTickets(false);
      });

    return () => {
      active = false;
    };
  }, [scopeCatalogPort]);

  const liveProjects = useScopeCatalogOptions("Project", scopeCatalogPort);
  const liveCustomers = useScopeCatalogOptions("Customer", scopeCatalogPort);
  const liveTicketTypes = useScopeCatalogOptions("TicketType", scopeCatalogPort);
  const liveSeverities = useScopeCatalogOptions("Severity", scopeCatalogPort);
  const liveStatuses = useScopeCatalogOptions("Status", scopeCatalogPort);

  const ticketOptions: IDropdownOption[] = ticketList.map((t) => ({
    key: t.ticketCode,
    text: t.title,
  }));

  const projectOptions: IDropdownOption[] = [
    { key: "", text: "-- Tất cả / Mặc định --" },
    ...liveProjects,
  ];

  const customerOptions: IDropdownOption[] = [
    { key: "", text: "-- Tất cả / Mặc định --" },
    ...liveCustomers,
  ];

  const ticketTypeOptions: IDropdownOption[] = [
    { key: "", text: "-- Tất cả / Mặc định --" },
    ...liveTicketTypes,
  ];

  const severityOptions: IDropdownOption[] = [
    { key: "", text: "-- Tất cả / Mặc định --" },
    ...liveSeverities,
  ];

  const statusOptions: IDropdownOption[] = [
    { key: "", text: "-- Tất cả / Mặc định --" },
    ...liveStatuses,
  ];

  return (
    <div className={styles.ticketSelectorCard}>
      <div className={styles.cardHeader}>
        <h3 className={styles.cardTitle}>1. Chọn Ticket mẫu hoặc Ngữ cảnh kiểm thử</h3>
        <p className={styles.cardSubtitle}>
          Hệ thống lấy thông tin Ticket để kiểm tra khả năng Runtime Resolver và nạp giá trị ban đầu.
        </p>
      </div>

      <ChoiceGroup
        selectedKey={mode}
        options={MODE_OPTIONS}
        disabled={disabled}
        onChange={(_event, option) => {
          if (option) onChangeMode(option.key as PreviewMode);
        }}
      />

      {mode === "ticket" ? (
        <div className={styles.ticketModeContainer}>
          <Dropdown
            label="Ticket mẫu *"
            placeholder="Chọn một Ticket mẫu..."
            options={ticketOptions}
            selectedKey={selectedTicketCode}
            disabled={disabled || isLoadingTickets}
            errorMessage={ticketLoadError}
            onChange={(_event, option) => {
              if (option) {
                const found = ticketList.find((t) => t.ticketCode === option.key);
                if (found) onSelectTicket(found);
              }
            }}
          />

          <div className={styles.readonlyContextBox}>
            <span className={styles.contextBoxTitle}>Ngữ cảnh tự động trích xuất từ Ticket:</span>
            <div className={styles.contextBadgesGrid}>
              <span className={styles.contextBadge}>
                <strong>Thao tác (Action):</strong> {context.action}
              </span>
              <span className={styles.contextBadge}>
                <strong>Dự án (Project):</strong> {context.projectKey || "Mặc định"}
              </span>
              <span className={styles.contextBadge}>
                <strong>Khách hàng (Customer):</strong> {context.customerKey || "Mặc định"}
              </span>
              <span className={styles.contextBadge}>
                <strong>Loại Ticket (TicketType):</strong> {context.ticketTypeKey || "Mặc định"}
              </span>
              <span className={styles.contextBadge}>
                <strong>Độ nghiêm trọng (Severity):</strong> {context.severityCode || "Mặc định"}
              </span>
              <span className={styles.contextBadge}>
                <strong>Trạng thái (Status):</strong> {context.statusKey || "Mặc định"}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className={styles.selectorGrid}>
          <Dropdown
            label="Thao tác (Action)"
            options={ACTION_OPTIONS}
            selectedKey={context.action}
            disabled={disabled}
            onChange={(_event, option) => {
              if (option) {
                onChangeContext({
                  ...context,
                  action: option.key as FormTemplateAction,
                });
              }
            }}
          />

          <Dropdown
            label="Dự án (Project)"
            options={projectOptions}
            selectedKey={context.projectKey || ""}
            disabled={disabled}
            onChange={(_event, option) =>
              onChangeContext({
                ...context,
                projectKey: option?.key ? String(option.key) : undefined,
              })
            }
          />

          <Dropdown
            label="Khách hàng (Customer)"
            options={customerOptions}
            selectedKey={context.customerKey || ""}
            disabled={disabled}
            onChange={(_event, option) =>
              onChangeContext({
                ...context,
                customerKey: option?.key ? String(option.key) : undefined,
              })
            }
          />

          <Dropdown
            label="Loại Ticket (TicketType)"
            options={ticketTypeOptions}
            selectedKey={context.ticketTypeKey || ""}
            disabled={disabled}
            onChange={(_event, option) =>
              onChangeContext({
                ...context,
                ticketTypeKey: option?.key ? String(option.key) : undefined,
              })
            }
          />

          <Dropdown
            label="Độ nghiêm trọng (Severity)"
            options={severityOptions}
            selectedKey={context.severityCode || ""}
            disabled={disabled}
            onChange={(_event, option) =>
              onChangeContext({
                ...context,
                severityCode: option?.key ? String(option.key) : undefined,
              })
            }
          />

          <Dropdown
            label="Trạng thái (Status)"
            options={statusOptions}
            selectedKey={context.statusKey || ""}
            disabled={disabled}
            onChange={(_event, option) =>
              onChangeContext({
                ...context,
                statusKey: option?.key ? String(option.key) : undefined,
              })
            }
          />
        </div>
      )}
    </div>
  );
};
