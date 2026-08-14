# REP Diverse SLA Timeline Seed Design

## Mục tiêu

Làm cho phần **Diễn biến SLA** của REP có dữ liệu QA đa dạng, dễ đọc trong 14 ngày gần nhất: Cảnh báo, Vi phạm, Tạm dừng, Tiếp tục và Chuyển cấp đều có giá trị thay đổi theo ngày.

## Phạm vi

Chỉ mở rộng `REP-MASTER-QA` seeder và chỉ ghi các bản ghi liên kết ticket/TicketSLA mang prefix QA. Không thay đổi UI, công thức báo cáo, SLA Definition production hay ticket production.

## Dữ liệu được tạo

1. Giữ event trạng thái nền `START` và event kết thúc phù hợp (`WARN`, `BREACH`, `MET`) để tái dựng trạng thái SLA tại thời điểm hiện tại.
2. Bổ sung event timeline idempotent cho các TicketSLA QA trên 14 ngày gần nhất:
   - `WARN` và `BREACH` được đặt trên các TicketSLA khác nhau, không ghi đè event trạng thái nền.
   - `PAUSE` luôn có `RESUME` cùng ticket sau đó, giữ thứ tự thời gian hợp lệ.
   - Mỗi ngày có tổ hợp và số lượng event khác nhau để tỷ lệ không phẳng.
3. Bổ sung notification log SLA `EscalateL1`, `EscalateL2`, `EscalateL3` trạng thái `Sent`, liên kết TicketId và TicketSLAId, phân bổ xen kẽ trong 14 ngày để biểu đồ có series Chuyển cấp.

## Idempotency và an toàn

- Mỗi record timeline có `Title` QA xác định theo TicketSLA, event type và ngày; seeder đọc trước và chỉ tạo record còn thiếu.
- Chỉ event đã nằm trước thời điểm hiện tại mới được tạo, nên không tác động trạng thái tương lai.
- Event `PAUSE`/`RESUME` không đổi trạng thái SLA do REP tái dựng; các event `WARN`/`BREACH` timeline bổ sung được đặt trước event kết thúc nền khi cần để trạng thái cuối vẫn khớp `TSS_TicketSLA.SlaStatus`.
- Nếu schema thiếu cột hoặc choice cần thiết, hoặc readback thiếu một series, seeder dừng lỗi và không báo thành công.

## Kiểm chứng

- Unit test xác nhận lịch 14 ngày có đủ `WARN`, `BREACH`, `PAUSE`, `RESUME`; cặp `PAUSE` đứng trước `RESUME`; escalation có đủ ba cấp; record có sẵn không bị tạo lại.
- Readback sau apply kiểm tra 14 ngày gần nhất có đủ năm series; event và escalation vẫn liên kết đúng Ticket/TicketSLA QA.
- Manual: tải lại REP với khoảng ngày bao phủ 14 ngày gần nhất; biểu đồ và bảng Diễn biến SLA có đường/giá trị không bằng 0 ở tất cả năm series.
