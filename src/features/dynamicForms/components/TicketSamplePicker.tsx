import * as React from "react";
import { DefaultButton, Dropdown, Icon, MessageBar, MessageBarType, Spinner, SpinnerSize, TextField } from "@fluentui/react";
import type { ICalloutProps, IDropdownStyles } from "@fluentui/react";
import { useDebounce } from "@core/hooks";
import { toSupportDataAccessMessage } from "@features/supportCore";
import type { IFrmTicketSample, ITicketSampleQueryPort } from "../contracts/ITicketSampleQueryPort";
import styles from "../styles/DynamicForms.module.scss";

const ticketSampleDropdownMaxHeight = 280;
const ticketSampleDropdownCalloutProps: ICalloutProps = {
  calloutMaxHeight: ticketSampleDropdownMaxHeight,
};
const ticketSampleDropdownStyles: Partial<IDropdownStyles> = {
  dropdownItemsWrapper: {
    maxHeight: ticketSampleDropdownMaxHeight,
    overflowY: "auto",
  },
};

export interface ITicketSamplePickerProps {
  readonly query: ITicketSampleQueryPort;
  readonly selectedId?: number;
  onChange(sample: IFrmTicketSample | undefined): void;
  readonly label?: string;
  readonly hideHeader?: boolean;
  readonly autoSelectFirst?: boolean;
}

export const TicketSamplePicker: React.FC<ITicketSamplePickerProps> = ({
  query,
  selectedId,
  onChange,
  label = "Phiếu yêu cầu thực tế dùng để xem trước",
  hideHeader = false,
  autoSelectFirst = true,
}) => {
  const [samples, setSamples] = React.useState<readonly IFrmTicketSample[]>([]);
  const [search, setSearch] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [reloadToken, setReloadToken] = React.useState(0);
  const pageSize = 25;
  const debouncedSearch = useDebounce(search, 300);

  React.useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(undefined);
    setSamples([]);
    void query.listSamples({ search: debouncedSearch.trim() || undefined, page: 1, pageSize })
      .then((items) => {
        if (!active) return;
        setSamples(items);
        if (selectedId !== undefined) {
          const selected = items.find((item) => item.id === selectedId);
          if (!selected) onChange(undefined);
        } else if (autoSelectFirst && items.length > 0) {
          onChange(items[0]);
        }
      })
      .catch((reason) => {
        if (active) setError(toSupportDataAccessMessage(reason, "Không thể tải phiếu yêu cầu mẫu.", "Phiếu hỗ trợ kỹ thuật"));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, [autoSelectFirst, debouncedSearch, onChange, query, reloadToken, selectedId]);

  const options = samples.map((sample) => ({
    key: String(sample.id),
    text: `${sample.ticketCode} · ${sample.subject}`,
  }));

  const selectSample = async (id: number): Promise<void> => {
    setIsLoadingDetail(true);
    setError(undefined);
    try {
      const detail = await query.getSample(id);
      if (!detail) {
        throw new Error("Không tìm thấy dữ liệu chi tiết của phiếu yêu cầu đã chọn.");
      }
      onChange(detail);
    } catch (reason) {
      setError(toSupportDataAccessMessage(reason, "Không thể tải phiếu yêu cầu mẫu.", "Phiếu hỗ trợ kỹ thuật"));
    } finally {
      setIsLoadingDetail(false);
    }
  };

  return (
    <div className={styles.ticketPicker} role="group" aria-label="Tìm phiếu yêu cầu dùng để xem trước">
      {!hideHeader && <div className={styles.ticketPickerHeader}>
        <div>
          <h2 className={styles.ticketPickerTitle}>
            <Icon iconName="Search" />
            Chọn phiếu yêu cầu thực tế
          </h2>
          <p className={styles.ticketPickerHint}>
            Dữ liệu được đọc trực tiếp từ SharePoint và chỉ dùng cho xem trước.
          </p>
        </div>
        <span className={styles.liveDataBadge}>
          <Icon iconName="Database" /> SharePoint
        </span>
      </div>}
      <div className={styles.ticketPickerControls}>
        <div className={styles.ticketPickerSearch}>
          <TextField
            label="Tìm phiếu yêu cầu"
            value={search}
            onChange={(_event, value) => {
              setSearch(value || "");
            }}
            placeholder="Mã phiếu yêu cầu, tiêu đề..."
          />
        </div>
        <div className={styles.ticketPickerSelect}>
          <Dropdown
            label={label}
            options={options}
            calloutProps={ticketSampleDropdownCalloutProps}
            styles={ticketSampleDropdownStyles}
            selectedKey={selectedId === undefined ? undefined : String(selectedId)}
            disabled={isLoading || isLoadingDetail || options.length === 0}
            onChange={(_event, option) => {
              if (!option) {
                onChange(undefined);
                return;
              }
              void selectSample(Number(option.key));
            }}
          />
        </div>
      </div>
      <div className={styles.ticketPickerSourceNote} role="note">
        <span>Nguồn dữ liệu: danh sách SharePoint TSS_Tickets, không phải TSS_EmailTemplates.</span>
        <DefaultButton
          text="Làm mới danh sách"
          iconProps={{ iconName: "Refresh" }}
          disabled={isLoading}
          onClick={() => setReloadToken((value) => value + 1)}
        />
      </div>
      {(isLoading || isLoadingDetail) && (
        <div className={styles.ticketPickerStatus} role="status">
          <Spinner
            size={SpinnerSize.small}
            label={isLoadingDetail
              ? "Đang tải dữ liệu chi tiết của phiếu yêu cầu..."
              : "Đang tải phiếu yêu cầu..."}
          />
        </div>
      )}
      {error && (
        <div className={styles.ticketPickerStatus}>
          <MessageBar
            messageBarType={MessageBarType.error}
            actions={<DefaultButton text="Thử lại" onClick={() => setReloadToken((value) => value + 1)} />}
          >
            Không thể tải phiếu yêu cầu thực tế từ SharePoint: {error}
          </MessageBar>
        </div>
      )}
      {!error && !isLoading && options.length === 0 && (
        <div className={styles.ticketPickerStatus}>
          <MessageBar messageBarType={MessageBarType.warning}>
            Không có phiếu yêu cầu phù hợp với điều kiện tìm kiếm.
          </MessageBar>
        </div>
      )}
    </div>
  );
};

export default TicketSamplePicker;
