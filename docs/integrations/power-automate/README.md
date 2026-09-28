# Power Automate trong CTIN-TSS

Cập nhật: **2026-09-24**.

## Gửi email đang sử dụng

Phần **Trao đổi email** trên Ticket dùng flow hiện có **Send email endpoint - Anyone**, qua `PowerAutomateEmailService` và `POWER_AUTOMATE_FLOW_URL`.

- [Hướng dẫn gửi email hiện hành](send-email-anyone.md): luồng UI, payload, cấu hình hai môi trường, retry và giới hạn.
- [Runbook vận hành](../../runbooks/tkt-communication-operations.md): kiểm thử và xử lý sự cố.
- [Schema Communication](../../../.docs/knowledge/sharepoint/TKT/communication/README.md): list/library và công cụ migration.

Cả `.env` và `.env.staging` dùng chung flow gửi. `pnpm run serve` dùng dữ liệu **ho-tro-ky-thuat**; `pnpm run serve:staging` dùng **TestSite**. Hai biến `TSS_TICKET_COMM_COMMAND_URL` và `TSS_TICKET_COMM_COMMAND_RESOURCE` để trống.

Hướng dẫn triển khai gateway, OAuth probe/pilot, outbound ZIP và Graph reconciliation cũ đã được gỡ theo yêu cầu người dùng. Artifact/source của chúng nếu còn trong repository không phải đường gửi live hoặc hướng dẫn triển khai hiện hành.

## Trách nhiệm xử lý

1. TSS kiểm tra quyền, recipient/profile, lưu Message/body/attachment và Notification Log trong SharePoint của môi trường.
2. Adapter TKT đọc lại nội dung archive, tạo payload email và gọi flow chung.
3. Power Automate gửi thư qua connection/action đã cấu hình.
4. TSS ghi trạng thái và Activity summary.

Không coi response HTTP thành công là bằng chứng thư đã vào Inbox. Cần kiểm tra run history và hộp thư người nhận. Reply-To, provider ID và đối soát Graph chưa được triển khai trong adapter hiện tại; xem giới hạn trong hướng dẫn gửi.

## Các tích hợp email khác

Các phạm vi sau được theo dõi độc lập, không suy ra hoàn tất từ thay đổi gửi TKT:

- **INT — Email Intake:** [nhật ký luồng nhận email](../../../.docs/knowledge/chat/poware-automate/send-email.md), [hướng dẫn classification](../../../.docs/knowledge/sharepoint/INT/email/README.md), [hướng dẫn và nhật ký sửa Flow chống trùng Intake khi reply](intake-email-ingestion/README.md). Ngày 24/09/2026 đã xác nhận lỗi production bằng dữ liệu SharePoint và run history, tạo package sửa cho production và staging; package production đã được import dạng `Update`, nhưng chưa có bằng chứng Flow checker/Save/Turn on và UAT thành công. Package staging mới dừng ở trạng thái đã tạo và kiểm tra offline.
- **TKT — Communication inbound:** [mẫu trigger mailbox](../../../.docs/knowledge/sharepoint/TKT/communication/tkt-communication-inbound-trigger-template.md) và [child flow ingest](../../../.docs/knowledge/sharepoint/TKT/communication/tkt-communication-ingest-child-flow.md). Đây là thiết kế riêng; chưa xác nhận runtime bằng việc gửi qua Anyone.
- **SLA — Notification outbox:** [tài liệu kiến trúc SLA](../../../.docs/knowledge/architecture/power-automate-sla-notification-outbox.md). Không dùng kết quả thử TKT để xác nhận cutover SLA.
- **INT — Telegram:** [hướng dẫn Telegram Intake](../telegram-power-automate.md); kiểm tra trạng thái triển khai riêng.

## Nguồn yêu cầu và dữ liệu

- [SRS hợp nhất](../../../.docs/documents/tss-srs-v2-ai-context.md) và [chỉ mục addendum](../../../.docs/documents/README.md).
- [Chỉ mục module](../../../.docs/features/README.md).
- [Schema SharePoint đầy đủ](../../../.docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json).

Giữ phân biệt quyết định triển khai, test local và bằng chứng tenant. Không đưa signed URL, token hoặc nội dung thư thật vào tài liệu/log chia sẻ.
