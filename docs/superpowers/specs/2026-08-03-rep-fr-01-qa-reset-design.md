# REP-FR-01 QA Reset Design

## Goal

Thêm chế độ reset có kiểm soát cho fixture `REP-FR-01-QA`: recycle toàn bộ graph QA hiện có, sau đó người vận hành chạy seed lại theo quy trình dry-run/apply hiện hữu.

## Scope

- Chỉ áp dụng cho site cố định `https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat`.
- Chỉ chọn item thuộc graph `REP-FR-01-QA` trong 12 list: Business Calendar, Severity, Support Team, Customer, SLA Definition, Project, Vendor, Device, Ticket, Ticket SLA, Ticket Activity và Ticket SLA Event.
- Nhận diện bằng business key prefix `REP-FR-01-QA`; Severity dùng `Title` bắt đầu `REP-FR-01 QA` vì `SeverityCode` là `Normal`/`Critical`.
- Không sửa schema, không xóa `TSS_ReportSummary`, không động vào item không-QA, và không dùng `ensureUser`.

## Interface

Giữ `seedRepFr01AcceptanceData` là entry point duy nhất. Bổ sung option:

```js
await seedRepFr01AcceptanceData({ resetQa: true });
await seedRepFr01AcceptanceData({
  resetQa: true,
  apply: true,
  confirmReset: "RESET_REP_FR_01_QA_V1"
});
```

- Không có `apply: true`: chỉ đọc và trả `resetPlan`.
- Apply thiếu exact confirmation: không gọi form digest hoặc recycle.
- Sau apply, trả danh sách operation đã recycle. Seed là thao tác riêng, không tự chạy tiếp.

## Safety Rules

1. Reset scan đúng 12 list fixture, không dùng prefix scan rộng với list khác.
2. Mỗi item phải khớp identity QA đã định nghĩa; bất kỳ mismatch nào làm plan invalid và không recycle item nào.
3. Trước khi recycle master, kiểm tra mọi reference từ dữ liệu không-QA. Nếu có, plan invalid với `RESET_NON_QA_REFERENCE`; không có force mode.
4. Operation được sắp child → parent: SLA event, activity, ticket SLA, ticket, device, vendor/project, SLA definition, calendar/team/customer/severity.
5. Recycle Bin là cơ chế xóa duy nhất; không dùng DELETE vĩnh viễn.

## Tests And Documentation

- Unit test reset scan không có data, graph QA đầy đủ, identity mismatch, non-QA reference, thứ tự recycle và confirmation gate.
- Cập nhật README với reset dry-run/apply, warning rằng reset không seed tự động và cần giữ manifest mới sau seed.

## Non-goals

- Không thay KPI semantics hoặc Dashboard.
- Không cleanup bằng manifest cũ trong reset mode; manifest cleanup hiện hữu vẫn giữ nguyên cho cleanup chính xác một run.
- Không tự chạy reset hoặc seed trên tenant.
