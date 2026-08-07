import * as React from "react";
import { DefaultButton, Dropdown, Icon, MessageBar, MessageBarType, Spinner, SpinnerSize, TextField } from "@fluentui/react";
import type { IFrmTicketSample, ITicketSampleQueryPort } from "../contracts/ITicketSampleQueryPort";
import styles from "./DynamicForms.module.scss";

export interface ITicketSamplePickerProps {
  readonly query: ITicketSampleQueryPort;
  readonly selectedId?: number;
  onChange(sample: IFrmTicketSample | undefined): void;
  readonly label?: string;
}

export const TicketSamplePicker: React.FC<ITicketSamplePickerProps> = ({
  query,
  selectedId,
  onChange,
  label = "Ticket thật dùng để xem trước",
}) => {
  const [samples, setSamples] = React.useState<readonly IFrmTicketSample[]>([]);
  const [search, setSearch] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string>();
  const [reloadToken, setReloadToken] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const pageSize = 25;

  React.useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(undefined);
    void query.listSamples({ search: search.trim() || undefined, page, pageSize })
      .then((items) => {
        if (!active) return;
        setSamples(items);
        if (selectedId !== undefined) {
          const selected = items.find((item) => item.id === selectedId);
          if (!selected) onChange(undefined);
        } else if (items.length > 0) {
          onChange(items[0]);
        }
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, [onChange, page, query, reloadToken, search, selectedId]);

  const options = samples.map((sample) => ({
    key: String(sample.id),
    text: `${sample.ticketCode} · ${sample.subject}`,
  }));

  return (
    <div className={styles.ticketPicker} role="group" aria-label="Chọn Ticket thật">
      <div className={styles.ticketPickerHeader}>
        <div>
          <h2 className={styles.ticketPickerTitle}>
            <Icon iconName="Search" />
            Chọn Ticket mẫu thật
          </h2>
          <p className={styles.ticketPickerHint}>
            Dữ liệu được đọc trực tiếp từ SharePoint và chỉ dùng cho xem trước.
          </p>
        </div>
        <span className={styles.liveDataBadge}>
          <Icon iconName="Database" /> SharePoint
        </span>
      </div>
      <div className={styles.ticketPickerControls}>
        <div className={styles.ticketPickerSearch}>
          <TextField
            label="Tìm Ticket"
            value={search}
            onChange={(_event, value) => {
              setSearch(value || "");
              setPage(1);
            }}
            placeholder="TicketCode, tiêu đề..."
          />
        </div>
        <div className={styles.ticketPickerSelect}>
          <Dropdown
            label={label}
            options={options}
            selectedKey={selectedId === undefined ? undefined : String(selectedId)}
            disabled={isLoading || options.length === 0}
            onChange={(_event, option) => {
              const sample = option ? samples.find((item) => item.id === Number(option.key)) : undefined;
              onChange(sample);
            }}
          />
        </div>
      </div>
      {isLoading && (
        <div className={styles.ticketPickerStatus} role="status">
          <Spinner size={SpinnerSize.small} label="Đang tải Ticket thật..." />
        </div>
      )}
      {error && (
        <div className={styles.ticketPickerStatus}>
          <MessageBar
            messageBarType={MessageBarType.error}
            actions={<DefaultButton text="Thử lại" onClick={() => setReloadToken((value) => value + 1)} />}
          >
            Không thể tải Ticket thật từ SharePoint: {error}
          </MessageBar>
        </div>
      )}
      {!error && !isLoading && options.length === 0 && (
        <div className={styles.ticketPickerStatus}>
          <MessageBar messageBarType={MessageBarType.warning}>
            Không có Ticket thật phù hợp với điều kiện tìm kiếm.
          </MessageBar>
        </div>
      )}
      <div className={styles.ticketPickerPagination} role="navigation" aria-label="Phân trang Ticket">
        <DefaultButton
          text="Trang trước"
          disabled={isLoading || page <= 1}
          onClick={() => setPage((value) => Math.max(1, value - 1))}
        />
        <span aria-live="polite">Trang {page}</span>
        <DefaultButton
          text="Trang sau"
          disabled={isLoading || samples.length < pageSize}
          onClick={() => setPage((value) => value + 1)}
        />
      </div>
    </div>
  );
};

export default TicketSamplePicker;
