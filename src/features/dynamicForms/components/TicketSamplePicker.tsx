import * as React from "react";
import { DefaultButton, Dropdown, MessageBar, MessageBarType, Spinner, SpinnerSize, TextField } from "@fluentui/react";
import type { IFrmTicketSample, ITicketSampleQueryPort } from "../contracts/ITicketSampleQueryPort";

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
    <div style={{ display: "grid", gap: 8, minWidth: 0 }}>
      <TextField
        label="Tìm Ticket"
        value={search}
        onChange={(_event, value) => {
          setSearch(value || "");
          setPage(1);
        }}
        placeholder="TicketCode, tiêu đề..."
      />
      {isLoading && <Spinner size={SpinnerSize.small} label="Đang tải Ticket thật..." />}
      {error && (
        <MessageBar
          messageBarType={MessageBarType.error}
          actions={<DefaultButton text="Thử lại" onClick={() => setReloadToken((value) => value + 1)} />}
        >
          Không thể tải Ticket thật từ SharePoint: {error}
        </MessageBar>
      )}
      {!error && !isLoading && options.length === 0 && (
        <MessageBar messageBarType={MessageBarType.warning}>
          Không có Ticket thật phù hợp với điều kiện tìm kiếm.
        </MessageBar>
      )}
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
      <div role="navigation" aria-label="Phân trang Ticket" style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <DefaultButton
          text="Trang trước"
          disabled={isLoading || page <= 1}
          onClick={() => setPage((value) => Math.max(1, value - 1))}
        />
        <span aria-live="polite" style={{ alignSelf: "center" }}>Trang {page}</span>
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
