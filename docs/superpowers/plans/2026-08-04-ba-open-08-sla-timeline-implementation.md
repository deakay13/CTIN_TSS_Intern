# BA-OPEN-08: Báo cáo SLA Timeline

> **Trạng thái:** Đang triển khai  
> **Phạm vi đã chốt:** `reporting`, `supportSla`, `supportRuntime`; schema SharePoint additive, cấu hình môi trường và design spec. Không sửa nghiệp vụ/UI của Tickets, Intake, Access, Organization, MDM, FRM hay Core.

## Mục tiêu kiểm chứng

1. Mỗi hàng báo cáo là một bucket ngày `Asia/Ho_Chi_Minh` × Severity × phiên bản SLA Definition snapshot.
2. Mỗi metric Warning, Breach, Pause, Resume và Escalation có số event, số TicketSLA ảnh hưởng và tỷ lệ distinct TicketSLA/số TicketSLA đủ điều kiện.
3. Escalation chỉ lấy outbox SLA tự động, action `Escalate*`, trạng thái `Sent`; trước/giao cắt cutover trả unavailable, không suy diễn 0.
4. Event SLA được lưu theo projection chuẩn, có TicketId, TicketSLAId và OccurredAt; TicketSLA lưu lookup SLADefinitionId từ policy snapshot.
5. Outbox SharePoint fail-closed, idempotent và có paging/index-friendly query; migration chỉ additive và dry-run mặc định.

## Trình tự triển khai

1. Khai báo contract/read model, schema field, cutover parser và migration helper.
2. Hoàn thiện persistence TicketSLA/event/outbox, sau đó nối SharePoint outbox vào hybrid runtime.
3. Đổi report source từ Ticket Activity sang SLA notification outbox; aggregate theo bucket ngày và pinned definition.
4. Cập nhật UI/export, sau đó thêm unit, contract, repository và responsive tests.
5. Đánh dấu BA-OPEN-08 closed trong design specs. SRS hợp nhất không thay đổi.

## Rollout vận hành

1. Chạy migration helper ở dry-run rồi apply schema; chạy inspection lại để xác minh field/index.
2. Deploy outbox writer/runtime.
3. Đặt `TSS_SLA_NOTIFICATION_OUTBOX_CUTOVER_AT` thành 00:00:00 tại `Asia/Ho_Chi_Minh` (UTC tương ứng) cho từng môi trường.
4. Deploy/enable báo cáo SLA Timeline.

