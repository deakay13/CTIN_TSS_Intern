# TSS Telegram Intake (TMS_BOT → SharePoint)

Bridge này là boundary backend giữa TMS_BOT và TSS.
TMS giữ Telegram bot, hội thoại và nút xác nhận; bridge nhận JSON payload đã xác nhận,
chống ghi trùng theo `eventId`, lưu dữ liệu bền vào file local hoặc map sang SharePoint,
và trả `intakeCode` cho bot.

## Chạy local

1. Tạo `server/intakeRequest/telegram/.env.local` từ `.env.example`.
   Mặc định dùng `TSS_INTAKE_STORAGE=file`, không cần Entra ID.
2. Mở terminal thứ nhất và chạy bot/bridge:

   ```powershell
   npm run bot
   ```

   Bridge lắng nghe tại `http://127.0.0.1:3301` mặc định.

3. Mở terminal thứ hai và chạy TSS:

   ```powershell
   npm run serve
   ```

4. Trong `C:\Quyen_CTIN\TMS_BOT\.env.local`, đặt cùng API key:

   ```text
   TSS_INTAKE_API_URL=http://127.0.0.1:3301/api/intake/telegram
   TSS_INTAKE_API_KEY=<same-local-shared-key>
   TSS_INTAKE_API_TIMEOUT_MS=10000
   ```

5. Chạy TMS bằng `npm run dev`. Không cần chạy một Telegram server thứ hai trong TSS.

File mặc định là `server/intakeRequest/telegram/data/intake-requests.local.json`.
File có hậu tố `.local.json` nên không được Git theo dõi và vẫn còn sau khi restart.

Khi TSS hiển thị Intake từ bridge, bản ghi vẫn được giữ trong JSON để admin xử lý.
Sau khi thao tác `Xác nhận`, `Từ chối` hoặc `Chuyển thành Ticket` ghi thành công vào
SharePoint, TSS gọi cleanup theo từng `bridgeIntakeId`; nếu ghi SharePoint hoặc cleanup
thất bại, bản ghi vẫn được giữ lại để retry.

## Tuỳ chọn ghi SharePoint trực tiếp

Chỉ dùng `TSS_INTAKE_STORAGE=sharepoint` khi muốn bridge tự gọi SharePoint.
Khi đó mới cần `TSS_SP_TENANT_ID`, `TSS_SP_CLIENT_ID` và `TSS_SP_CLIENT_SECRET`.

## Contract

## SharePoint catalog snapshot

When the bridge runs with `TSS_INTAKE_STORAGE=file`, the TSS SPFx webpart reads
`TSS_Customers`, `TSS_Projects`, `TSS_Devices`, and `TSS_Severity` with the
current SharePoint user session. It posts the normalized snapshot to
`POST /api/catalog/snapshot` when TSS opens and every 15 minutes while the page
remains open. The bridge accepts this call only from `TSS_CATALOG_SYNC_ORIGIN`,
persists the exact SharePoint IDs, and expires the snapshot after
`TSS_CATALOG_SNAPSHOT_MAX_AGE_MS`.

TMS reads the snapshot through the existing hierarchical catalog endpoints.
There is no fallback to `supportMock/catalog.json`.

### Required TMS data and ID ownership

The TMS payload must provide the data needed to create a Ticket:
`request.subject`, `request.bodyOriginal`, requester name, organization, email or phone,
`analysis.customerId`, `analysis.projectId`, `analysis.ticketType`,
`analysis.severityLevel`, `analysis.priorityProposal`, and `analysis.routeProposal`.
`analysis.deviceId` may be omitted only when the user selects "Khong ap dung".

The bridge validates customer, project, and device against the TSS catalog. A project
must belong to the selected customer and a device must belong to the selected project.
In SharePoint mode, `severityLevel` is resolved to the actual `SeverityId` in
`TSS_Severity` before creating the Intake.

TMS must never send `Id`, `ID`, `id`, `IntakeCode`, or `intakeCode`; the bridge rejects
those fields. SharePoint creates the item first, then the bridge uses the `Id` returned
by SharePoint to update `IntakeCode` as `INT-<year>-<Id>`.

`POST /api/intake/telegram` yêu cầu header `x-tss-intake-api-key` và payload schema `1.0`.
Các trường bắt buộc gồm `eventId`, `occurredAt`, `request`, `requester` và `source=Telegram`.
Gửi lại cùng `eventId` trả bản ghi Intake đã có (`replay=true`) thay vì tạo dòng mới.

Khi dùng `TSS_INTAKE_STORAGE=file`, Intake page đọc danh sách local qua
`GET /api/intake/requests`; endpoint này trả các item trong
`server/intakeRequest/telegram/data/intake-requests.local.json`.

`TSS_IntakeRequests.SourceType` được cấu hình là choice `Telegram` cho luồng TMS_BOT;
bridge ghi `TSS_INTAKE_SOURCE_TYPE=Telegram`, còn request type và dữ liệu phân tích nằm trong `Note` JSON.

## Kiểm thử không gọi SharePoint

Bridge test dùng repository memory chỉ để kiểm tra contract và idempotency:

```powershell
node --test server/intakeRequest/telegram/test/bridge.test.mjs
```
