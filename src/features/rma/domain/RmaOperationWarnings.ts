const warningMessages: Readonly<Record<string, string>> = {
  RMA_EVENT_NOT_COMPLETED: "Nhật ký RMA chưa lưu hoàn tất.",
  RMA_TICKET_ACTIVITY_FAILED: "Chưa ghi được nhật ký liên kết sang Ticket.",
  RMA_NOTIFICATION_ENQUEUE_FAILED: "Chưa tạo được đầy đủ thông báo RMA.",
  RMA_NOTIFICATION_DISPATCH_FAILED: "Có thông báo RMA chưa gửi thành công.",
  RMA_OLD_OWNER_RESOLUTION_FAILED: "Chưa xác định được người phụ trách trước để gửi thông báo.",
  RMA_RECIPIENT_RESOLUTION_FAILED: "Chưa xác định được người nhận thông báo RMA.",
};

export const rmaOperationWarningMessage = (code: string): string =>
  warningMessages[code] || "Có bước đồng bộ sau khi lưu RMA chưa hoàn tất. Vui lòng kiểm tra nhật ký chẩn đoán.";
