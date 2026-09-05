# Runbook vận hành TKT Communication

## Trạng thái bàn giao hiện tại

Source và tài liệu triển khai đã được chuẩn bị local. Schema Communication đã được migrate lên SharePoint và được người vận hành xác minh ngày 2026-09-03. Chưa tạo/enable flow, chưa activate mailbox/profile và chưa thay đổi permission assignment. Endpoint command để trống thì runtime live trả `Unavailable` theo feature gate.

## Điều kiện trước cutover

Tất cả Gate A–H trong `.docs/knowledge/sharepoint/TKT/communication/README.md` phải có owner và bằng chứng phê duyệt. Đặc biệt:

- BA/Owner duyệt TO-BE schema và recipient/profile matrix.
- Exchange Admin xác minh Full Access và Send As/Send on Behalf cho connection owner.
- Security duyệt OAuth endpoint, DLP, archive access, retention và malware policy.
- Permission Set mappings và UAT assignments được duyệt riêng; không cấp `ADM_SYS_ADMIN` để vượt lỗi UAT.
- Dữ liệu test đã sanitize.

## Thứ tự triển khai

1. [x] Load `migrate-tkt-communication-schema.js`, rồi `audit-tkt-communication-schema.js` trong browser console của đúng site; chạy `await migrateTicketCommunicationSchema()` để dry-run; không chạy `apply` khi chưa review.
2. [x] Review plan, display/internal name, lookup target, Choice, required/indexed/unique flags, versioning, library permission và folder policy. Migration không cần đọc ACL; nếu audit trả `permissionsError`, nhờ SharePoint owner bổ sung evidence quyền riêng. Dừng nếu có drift hoặc conflict. [Hướng dẫn tạo thủ công](../../.docs/knowledge/sharepoint/TKT/communication/manual-create-tkt-communication-schema.md) vẫn là phương án thay thế.
3. [x] Sau approval, chạy `await migrateTicketCommunicationSchema({ apply: true, confirm: "APPLY_20260902_TKT_COMMUNICATION_V1" })`, rồi chạy `await auditTicketCommunicationSchema()` và dry-run lại; người vận hành xác nhận đã verify migration ngày 2026-09-03.
4. [ ] Chụp evidence và ghi change record; không seed profile, recipient, mailbox hoặc dữ liệu email trong bước schema. Hiện chưa lưu raw audit output/ảnh chụp trong repository.
5. [ ] Cấu hình Permission Set/action mapping và assignment theo phê duyệt riêng; không cấp `ADM_SYS_ADMIN` để vượt UAT.
6. [ ] Deploy package với endpoint/profile/listener disabled.
7. [ ] Import Solution Power Automate, bind connection references, bật Secure Inputs/Outputs và xác minh OAuth audience.
8. [ ] Enable Customer mailbox trước; sau UAT mới enable từng Vendor mailbox/profile một.
9. [ ] Giữ RMA link disabled cho tới khi RMA runtime, `rma.read`/link permission và read API compatibility đều pass.

## Kiểm tra sau deploy

- Customer và Vendor không dùng chung thread/profile/recipient.
- Duplicate outbound/inbound chỉ có một MessageKey/outbox/activity.
- Inbound ambiguous vào INT `NeedsReview`, không gắn Ticket.
- Email inbound không đổi Ticket status, SLA hoặc RMA.
- `.eml`, body và attachment nằm trong archive; list/log không có binary/full body.
- Reporting status query chỉ nhận `ActivityType eq 'Status'`; workload chỉ nhận Worklog/WorklogCorrection.
- Mobile/tablet/desktop và forbidden/unavailable/error/empty/loading states đạt UAT.

## Sự cố thường gặp

### Mailbox trả 401/403 hoặc đổi connection owner

Disable listener/profile liên quan, giữ outbox pending, xác minh lại connection reference và quyền Exchange. Không chuyển tự động sang mailbox khác. Sau khi health check pass, enable listener rồi chạy reconciliation overlap; không advance cursor thủ công khi chưa audit.

### Delivery timeout hoặc trạng thái không chắc chắn

Không nhấn resend bằng key mới. Reconcile provider/immutable/InternetMessageId với MessageKey cũ. Chỉ retry external send khi đã loại trừ email đã gửi.

### Dead-letter tăng

Phân loại 403/recipient/DLP/payload/429/5xx; sửa nguyên nhân, giữ nguyên MessageKey và requeue bằng action `ticket.communication.retry`. Không sửa trực tiếp status list để bỏ qua service policy.

### Archive Pending/Failed

Retry đúng artifact key; không resend email và không xóa Message/Activity đã hoàn thành. Nếu permission/library/retention lỗi, dừng công bố link và báo Security/SharePoint owner.

### Cursor không tiến hoặc trigger bỏ sót

Giữ cursor cuối thành công, chọn `replayFromUtc` được duyệt và chạy reconciliation có overlap. Theo dõi duplicate count; idempotency phải giữ message/outbox/activity duy nhất.

### Profile không hợp lệ hoặc bị disable

Ngừng mở/gửi Vendor thread mới bằng profile đó. Thread cũ giữ `SenderMailbox` snapshot cho audit; không tự thay recipient/mailbox. Owner sửa profile, readiness check pass rồi mới activate.

### Defender Quarantine

TSS không liệt kê hay release Quarantine. Security/Exchange xử lý trong công cụ Microsoft 365 được phê duyệt; email sau release đi lại qua trigger/reconciliation bình thường và giữ idempotency. Không ingest thủ công để bypass scan.

## Rollback

- Tắt endpoint/feature flag, triggers, dispatcher và profiles; giữ nguyên evidence/outbox để điều tra.
- Không xóa list/library, Choice `Communication`, action catalog hoặc message data trong rollback ứng dụng.
- Không rollback email đã gửi. Reconciliation phân loại trạng thái thực tế trước khi mở lại.
- Mọi thao tác dữ liệu/permission tenant cần change record, owner approval và audit sau thay đổi.

## Bằng chứng nghiệm thu tối thiểu

Khung fixture đã sanitize nằm tại `docs/integrations/fixtures/tkt-communication/flow-contract-fixtures.json`. Khi UAT tenant, bổ sung migration plan/audit read-back (hoặc bằng chứng schema thủ công), 403, timeout/uncertain send và cursor replay từ môi trường đã duyệt. Validate input/output bằng ba JSON schema trong `docs/integrations`; record MessageKey, ThreadKey, outcome và correlation ID, không lưu body/recipient thật vào ticket vận hành.
