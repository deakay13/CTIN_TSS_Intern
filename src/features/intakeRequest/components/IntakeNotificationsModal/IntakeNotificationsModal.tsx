import * as React from "react";
import Modal from "@core/ui/Modal/Modal";
import Pager from "@core/ui/pager/Pager";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import type { IIntakeNotificationItem, IIntakeRequest } from "../../models/IIntakeRequest";
import { IntakeTaskCard } from "../IntakeTaskCard/IntakeTaskCard";
import styles from "./IntakeNotificationsModal.module.scss";

export interface IIntakeNotificationsModalProps {
  isOpen: boolean;
  onClose(): void;
  title: string;
  headerIcon?: string;
  items: readonly IIntakeNotificationItem[];
  kind?: "alert" | "notification";
  onOpenDetail?: (item: IIntakeRequest) => void;
  onOpenEdit?: (item: IIntakeRequest) => void;
  onOpenReply?: (item: IIntakeRequest) => void;
}

export const IntakeNotificationsModal: React.FC<IIntakeNotificationsModalProps> = ({
  isOpen,
  onClose,
  title,
  headerIcon = "Info",
  items = [],
  onOpenDetail,
  onOpenEdit,
  onOpenReply,
}) => {
  const [keyword, setKeyword] = React.useState("");
  const [currentPage, setCurrentPage] = React.useState(1);
  const pageSize = 5;

  // Filter items by keyword (code, subject, source, description)
  const filteredItems = React.useMemo(() => {
    if (!keyword.trim()) return items;
    const kw = keyword.trim().toLowerCase();
    return items.filter(
      (item) =>
        item.intakeCode.toLowerCase().includes(kw) ||
        item.subject.toLowerCase().includes(kw) ||
        item.source.toLowerCase().includes(kw) ||
        item.description.toLowerCase().includes(kw)
    );
  }, [items, keyword]);

  const totalPages = React.useMemo(() => {
    return Math.max(1, Math.ceil(filteredItems.length / pageSize));
  }, [filteredItems.length, pageSize]);

  // Reset to page 1 on filter/items change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [keyword, items]);

  const paginatedItems = React.useMemo(() => {
    const activePage = Math.min(currentPage, totalPages);
    const start = (activePage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, currentPage, totalPages, pageSize]);

  const footer = (
    <div className={styles.footerRow}>
      <Pager
        currentPage={currentPage}
        totalPages={totalPages}
        onPrevious={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
        onNext={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
        labelBuilder={(c, t) => `Trang ${c} / ${t}`}
      />
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${title} (${items.length})`}
      headerIcon={headerIcon}
      size="medium"
      footer={footer}
    >
      <div className={styles.modalBody}>
        <div className={styles.topBar}>
          <div className={styles.searchWrapper}>
            <SearchBox
              value={keyword}
              onChange={setKeyword}
              placeholder="Tìm kiếm mã phiếu, tiêu đề, kênh..."
            />
          </div>
          <span className={styles.itemsCount}>
            {filteredItems.length} kết quả
          </span>
        </div>

        <div className={styles.notificationsList}>
          {paginatedItems.length > 0 ? (
            paginatedItems.map((item, idx) => (
              <IntakeTaskCard
                key={item.id || idx}
                item={item}
                onOpenDetail={(raw) => {
                  onClose();
                  onOpenDetail?.(raw);
                }}
                onOpenEdit={(raw) => {
                  onClose();
                  onOpenEdit?.(raw);
                }}
                onOpenReply={(raw) => {
                  onClose();
                  onOpenReply?.(raw);
                }}
              />
            ))
          ) : (
            <div className={styles.emptyState}>
              Không tìm thấy thông báo nào phù hợp với từ khóa.
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default IntakeNotificationsModal;
