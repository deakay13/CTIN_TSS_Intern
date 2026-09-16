# Thiết kế quản lý Kênh tiếp nhận Ticket

**Ngày:** 2026-09-15  
**Trạng thái:** Đã được người dùng duyệt, bao gồm ngoại lệ hẹp để đăng ký route trong `src/core`
**Phạm vi:** MDM, Tạo phiếu yêu cầu, RBAC và SharePoint `TSS_Tickets`

## 1. Bối cảnh

Trường **Kênh tiếp nhận** trên màn hình Tạo phiếu yêu cầu hiện không có một nguồn cấu hình thống nhất:

- UI tạo Ticket chỉ hiển thị `Email` và `Hotline` từ hằng số `TICKET_CREATE_SOURCES`.
- Domain TKT chấp nhận `Email`, `Chat`, `Hotline`, `Manual`, `Portal`, `Telegram` qua `TKT_CHANNELS`.
- Cột `TSS_Tickets.Channel` là Choice bắt buộc và schema hiện chỉ có `Email`, `Chat`, `Hotline`, `Manual`, `Portal`.
- Policy tạo Ticket và mapper SharePoint từ chối giá trị không có trong hằng số code.

Vì vậy, chỉ bổ sung một màn hình nhập liệu sẽ không đủ. Một giá trị được thêm qua UI vẫn có thể bị application validation hoặc SharePoint từ chối. Thiết kế này đưa Kênh tiếp nhận về một danh mục MDM duy nhất, đồng thời giữ tương thích với dữ liệu, báo cáo và Power Automate đang đọc cột `Channel` cũ.

## 2. Mục tiêu

1. Cho phép người được phân quyền quản lý Kênh tiếp nhận mà không cần phát hành lại ứng dụng.
2. Form Tạo phiếu yêu cầu chỉ hiển thị các kênh đang hoạt động theo thứ tự cấu hình.
3. Giữ code kênh ổn định để báo cáo và integration không bị đổi nghĩa khi sửa tên hiển thị.
4. Thay quy tắc hard-code `Email` bằng thuộc tính cấu hình `RequiresRequesterEmail`.
5. Giữ Ticket cũ đọc được trong suốt quá trình migration.
6. Không cho người tạo Ticket nhập kênh tùy ý trên form.
7. Áp dụng phân quyền ở menu, route, UI capability, service và SharePoint.

## 3. Ngoài phạm vi

- Không quản lý kênh gửi thông báo SLA `Email/Teams`; đây là khái niệm khác với Kênh tiếp nhận Ticket.
- Không tạo mới connector, webhook, mailbox hoặc Power Automate khi thêm một kênh.
- Không xóa vật lý kênh đã tạo.
- Không cho phép cấu hình kênh theo Khách hàng, Dự án, Khu vực hoặc Nhóm hỗ trợ.
- Không tự động sửa Ticket lịch sử khi đổi tên hiển thị của kênh.
- Không refactor các màn hình MDM hoặc Ticket ngoài phần cần thiết cho chức năng này.
- Không thay đổi `src/core` ngoài ngoại lệ hẹp đã được người dùng phê duyệt để đăng ký route `/ticket-channels`; không thay dependency, lockfile hoặc build tool.

## 4. Các phương án đã xem xét

### 4.1. Danh mục riêng và Lookup — chọn

Tạo list `TSS_TicketChannels`, thêm Lookup từ `TSS_Tickets`, dùng danh mục làm nguồn cấu hình và giữ `Channel` cũ làm snapshot tương thích.

Ưu điểm:

- Có CRUD mềm, trạng thái hoạt động, thứ tự và quy tắc theo từng kênh.
- Phù hợp với pattern MDM và kiến trúc `Page/Component → ViewModel → Service → Repository` hiện có.
- Có định danh ổn định và quan hệ rõ ràng giữa Ticket với kênh.
- Hỗ trợ thêm kênh mới mà không thay hằng số TypeScript.

Nhược điểm:

- Cần migration schema, seed, backfill và giai đoạn dual-read/dual-write.
- Cần kiểm tra các consumer ngoài ứng dụng đang đọc `TSS_Tickets.Channel`.

### 4.2. Màn hình sửa trực tiếp Choice của `TSS_Tickets.Channel` — không chọn

Phương án này ít cột hơn nhưng biến thao tác nghiệp vụ thành thay đổi SharePoint schema tại runtime, cần quyền cao và không cung cấp được trạng thái, thứ tự, kênh hệ thống hay quy tắc yêu cầu email một cách an toàn.

### 4.3. Cho nhập tự do trên form — không chọn

Phương án này dễ tạo các biến thể như `Hot line`, `hotline`, `Điện thoại`, làm sai báo cáo và khiến automation khó xác định hành vi. Người tạo Ticket chỉ được chọn từ danh mục đang hoạt động.

## 5. Mô hình dữ liệu

### 5.1. List `TSS_TicketChannels`

Danh mục mới có các trường tối thiểu:

- `Title` — Text, bắt buộc: tên hiển thị cho người dùng.
- `ChannelCode` — Text, bắt buộc, unique, indexed: mã kỹ thuật ổn định, dài 2–30 ký tự và chỉ chứa chữ cái, chữ số, `_` hoặc `-`. Kiểm tra trùng không phân biệt hoa/thường nhưng lưu nguyên dạng canonical đã duyệt; các mã seed phải giữ đúng giá trị legacy như `Email`, `Hotline`, `Portal` để không làm đổi dữ liệu báo cáo.
- `IsActive` — Boolean, bắt buộc, mặc định `true`.
- `SortOrder` — Number, bắt buộc, số nguyên không âm.
- `RequiresRequesterEmail` — Boolean, bắt buộc, mặc định `false`.
- `IsDefault` — Boolean, bắt buộc, mặc định `false`.
- `IsSystem` — Boolean, bắt buộc, mặc định `false`.

`ChannelCode` không được sửa sau khi bản ghi đã được sử dụng. `Title` có thể thay đổi mà không đổi nghĩa kỹ thuật của dữ liệu lịch sử.

### 5.2. Mở rộng `TSS_Tickets`

- Thêm `ChannelId` kiểu Lookup, trỏ tới `TSS_TicketChannels` và hiển thị `Title`.
- Giữ cột Choice `Channel` hiện tại làm code snapshot và compatibility field.
- Migration bật fill-in cho Choice `Channel` để dual-write có thể lưu code danh mục mới; SPFx form vẫn không cho nhập tự do.
- Khi đọc Lookup, repository phải `$select` thuộc tính con cần dùng và `$expand=ChannelId` theo quy tắc SharePoint của dự án.

### 5.3. Seed ban đầu

Seed một dòng cho từng giá trị đang tồn tại trong code/schema. Trước khi seed phải audit giá trị distinct thực tế trong `TSS_Tickets.Channel`; không suy đoán rằng schema Choice phản ánh đầy đủ dữ liệu lịch sử.

Kênh do hệ thống hoặc integration tạo phải có `IsSystem=true`. Tối thiểu cần đánh giá `Email`, `Portal` và `Manual`; danh sách cuối cùng phải được đối chiếu với Power Automate/intake consumer trước migration.

`Email` là mặc định ban đầu và có `RequiresRequesterEmail=true`, trừ khi audit production cho thấy cấu hình hiện tại khác.

## 6. Quy tắc nghiệp vụ

1. Chỉ kênh `IsActive=true` được chọn cho Ticket mới.
2. Phải có đúng một kênh mặc định đang hoạt động.
3. Kênh mặc định không thể bị ngừng áp dụng; phải đặt kênh khác làm mặc định trước.
4. Không xóa vật lý kênh.
5. Không đổi `ChannelCode` của kênh đã được Ticket tham chiếu.
6. Kênh `IsSystem=true` không được đổi code, xóa hoặc ngừng áp dụng qua UI.
7. `RequiresRequesterEmail=true` buộc form và command service yêu cầu email người gửi hợp lệ.
8. Kênh bị ngừng áp dụng vẫn đọc được trên Ticket lịch sử.
9. Nếu kênh bị ngừng áp dụng sau khi form đã tải nhưng trước khi submit, command service từ chối và yêu cầu người dùng chọn lại.
10. Thêm kênh vào danh mục không đồng nghĩa đã có connector tiếp nhận tương ứng; đây chỉ là taxonomy của nguồn Ticket.

## 7. Phân quyền

### 7.1. Action code

Thêm hai action vào RBAC hiện có:

- `mdm.ticket_channel.view`: xem màn hình và toàn bộ kênh, bao gồm kênh ngừng áp dụng.
- `mdm.ticket_channel.manage`: thêm, sửa, sắp xếp, đặt mặc định, kích hoạt và ngừng áp dụng.

Quyền `manage` phải được sử dụng cùng `view`. Đây là danh mục toàn hệ thống nên assignment phải có scope `ALL`; không áp dụng Customer/Project/Team scope.

### 7.2. Permission Set mặc định

- `ADM_SYS_ADMIN`: `view` và `manage`.
- `TKT_DISPATCHER`: `view` và `manage`.
- `MDM_Support_Engineer`: `view` và `manage`.
- `TKT_TEAM_LEAD`: chỉ `view`.
- `TKT_SUPPORT_ENGINEER`: không có quyền vào màn hình quản lý.
- `INT_PROCESSOR`: không có quyền vào màn hình quản lý.
- `MDM_PROJECT_OWNER`: mặc định không cấp vì kênh là cấu hình toàn hệ thống.
- Các permission set chỉ xem báo cáo hoặc biểu mẫu: không cấp.

Người có `ticket.create` hoặc flow chuyển Intake hợp lệ vẫn được đọc projection chỉ gồm các kênh đang hoạt động để sử dụng form. Quyền sử dụng dropdown không yêu cầu `mdm.ticket_channel.view`.

### 7.3. Các lớp enforcement

- Navigation visibility: ẩn menu khi không có `mdm.ticket_channel.view`.
- Route guard: chặn truy cập URL trực tiếp khi không có quyền xem.
- UI capability: chỉ render thao tác ghi khi có `mdm.ticket_channel.manage`.
- Service: gọi `require(mdm.ticket_channel.manage)` trước mọi mutation; UI không phải authorization boundary.
- Repository/SharePoint: người tạo Ticket được đọc danh mục; quyền ghi list chỉ cấp cho nhóm quản trị tương ứng, không cấp rộng cho toàn site.
- Audit: giữ `Editor` và `Modified`; thao tác ngừng áp dụng và đổi mặc định phải có confirmation rõ ràng.

## 8. Kiến trúc ứng dụng

### 8.1. MDM management flow

1. Route/page kiểm tra quyền `view` qua MDM access context.
2. Page render loading, error/retry, empty hoặc content state.
3. ViewModel tải danh sách và quản lý filter/form state.
4. Component chỉ render capability do ViewModel/access snapshot cung cấp.
5. Management service kiểm tra quyền `manage` và business rule.
6. Repository query/map/persist `TSS_TicketChannels`.

Không đặt SharePoint internal field name hoặc quyết định RBAC trong React component.

### 8.2. Ticket creation flow

1. `TicketCatalogAdapter` tải projection kênh đang hoạt động, sắp theo `SortOrder`, rồi `Title`.
2. `useTicketFormCatalog` quản lý loading/error/retry và cung cấp options cho form.
3. Form dùng kênh `IsDefault=true` khi tạo draft mới; không dùng fallback hard-code.
4. Khi submit, command mang định danh/code kênh đã chọn.
5. Command service tải lại kênh, xác minh active và áp dụng `RequiresRequesterEmail`.
6. Ticket store ghi cả `ChannelIdId` và `Channel` trong cùng create payload.
7. Read mapper ưu tiên Lookup đã map; nếu Ticket cũ chưa có Lookup thì fallback về `Channel`.

### 8.3. Contract đề xuất

Feature Ticket dùng một gateway semantic, không truy cập repository MDM trực tiếp. Gateway cần hỗ trợ tối thiểu:

- Liệt kê kênh active cho form.
- Tìm kênh theo ID hoặc code cho command validation.
- Trả về `id`, `code`, `label`, `isActive`, `sortOrder`, `requiresRequesterEmail`, `isDefault`, `isSystem`.

Management contract tách riêng read-all và mutation để người chỉ tạo Ticket không nhận capability quản trị.

## 9. Màn hình quản lý

- Route: `/ticket-channels`.
- Nhãn menu MDM: **Kênh tiếp nhận**.
- Header có mô tả ngắn và nút **Thêm kênh** khi có quyền manage.
- Filter tối thiểu: tìm theo mã/tên và trạng thái `Tất cả/Đang áp dụng/Ngừng áp dụng`.
- Danh sách hiển thị: Mã, Tên hiển thị, Yêu cầu email, Mặc định, Loại hệ thống, Thứ tự, Trạng thái và Thao tác.
- Form thêm/sửa có label rõ ràng, validation cục bộ và validation summary khi có nhiều lỗi.
- Không có nút Xóa.
- Ngừng áp dụng và đổi mặc định là consequential action, phải có confirmation.
- Người chỉ có quyền view thấy trạng thái nhưng không thấy action mutation.

### 9.1. Responsive và accessibility

- Mobile `<= 768px`: danh sách chuyển sang card/stack hoặc bảng cuộn theo chuẩn MDM hiện có; action dễ bấm và không gây overflow.
- Tablet `769–1024px`: filter/action được phép wrap; cột phụ có thể thu gọn.
- Desktop `>= 1025px`: bảng đầy đủ và filter/action cùng hàng khi đủ chỗ.
- Checkpoint kiểm thử: 375 px, 834 px và 1440 px.
- Trạng thái không chỉ biểu đạt bằng màu; cần text/icon.
- Icon-only control phải có accessible name và focus rõ ràng.

## 10. Loading, error và concurrency

- Màn hình quản lý có loading, error với retry, và empty state.
- Form Ticket khóa dropdown và submit trong lúc tải channel catalog.
- Tải catalog lỗi: hiển thị thông báo và nút thử lại; không fallback sang hằng số cũ sau khi migration được bật.
- Không có kênh active, không có default hoặc có nhiều default: báo lỗi cấu hình và không cho submit.
- Duplicate `ChannelCode`: trả thông báo nghiệp vụ, không hiển thị raw SharePoint error.
- Update dùng ETag/conditional MERGE để không ghi đè thay đổi đồng thời; HTTP 412 trở thành thông báo tải lại và thử lại.
- Nếu thao tác đặt default cần nhiều SharePoint update, service phải dùng thứ tự an toàn và compensating behavior để không cố ý để danh mục ở trạng thái không có default. Sau thao tác phải đọc lại và xác minh invariant.

## 11. Migration và rollout

### 11.1. Chuẩn bị

1. Audit distinct `TSS_Tickets.Channel` và các consumer Power Automate/report.
2. Tạo list `TSS_TicketChannels` và field theo internal name đã duyệt.
3. Thêm `TSS_Tickets.ChannelId` Lookup.
4. Bật fill-in cho Choice `TSS_Tickets.Channel` bằng migration được phê duyệt; runtime SPFx không tự sửa schema.
5. Seed danh mục bằng code hiện có và dữ liệu production thực tế.

### 11.2. Backfill

1. Match `TSS_Tickets.Channel` với `TSS_TicketChannels.ChannelCode` theo chuẩn hóa được định nghĩa trước.
2. Ghi `ChannelIdId` theo batch có giới hạn; không dùng `$top >= 5000` và đi tiếp bằng `nextLink`.
3. Không sửa text `Channel` lịch sử.
4. Xuất báo cáo các giá trị không match; không tự gộp alias chưa được duyệt.
5. Backfill phải idempotent và có dry-run/report mode.

### 11.3. Application rollout

1. Triển khai dual-read: Lookup trước, legacy `Channel` fallback.
2. Triển khai management page và catalog read path.
3. Triển khai command validation động và dual-write.
4. Sau khi theo dõi đủ dữ liệu, giữ legacy fallback cho đến khi mọi consumer đã chuyển đổi; việc xóa cột legacy là một dự án khác.

## 12. Testing strategy

### 12.1. Domain/service

- Quyền view/manage được đánh giá đúng.
- Mutation thiếu manage bị từ chối tại service.
- Code được trim, kiểm tra định dạng và unique không phân biệt hoa/thường; không tự đổi hoa/thường của mã legacy.
- Không đổi code đã sử dụng.
- Không ngừng áp dụng kênh mặc định hoặc kênh hệ thống.
- Luôn có đúng một default active sau mutation.
- `RequiresRequesterEmail` điều khiển validation thay cho so sánh hard-code với `Email`.
- Kênh bị deactivate giữa load và submit bị từ chối.

### 12.2. Repository/migration

- Query dùng đúng internal field name, page size giới hạn và nextLink.
- Lookup read có `$select` thuộc tính con và `$expand`.
- Create/update payload map đúng Boolean, Number và lookup `ChannelIdId`.
- ETag conflict được chuyển thành lỗi nghiệp vụ.
- Backfill match đúng, báo unmatched, chạy lại không tạo sai lệch.

### 12.3. UI/RBAC

- Menu và route chỉ mở khi có `mdm.ticket_channel.view`.
- Người chỉ view không thấy hoặc gọi được mutation action.
- Người manage thêm/sửa/kích hoạt/ngừng áp dụng/đặt default đúng flow.
- Confirmation xuất hiện cho consequential actions.
- Loading, retry, empty, validation và concurrency states được render đúng.
- Responsive tại 375, 834 và 1440 px; keyboard focus và accessible name đạt yêu cầu.

### 12.4. Ticket integration

- Dropdown lấy active channels, đúng thứ tự và đúng default.
- Người có `ticket.create` nhưng không có MDM view vẫn tạo Ticket được.
- Ticket mới dual-write `ChannelIdId` và `Channel`.
- Ticket cũ thiếu Lookup vẫn đọc bằng legacy `Channel`.
- Mapper không làm hỏng queue/detail khi gặp Ticket legacy hợp lệ.
- Existing create, intake-convert, reporting và notification tests tiếp tục pass hoặc được cập nhật theo contract đã duyệt.

## 13. Tiêu chí nghiệm thu

1. Người có quyền manage có thể thêm và quản lý Kênh tiếp nhận tại màn hình MDM.
2. Người chỉ view xem được nhưng không có mutation affordance và không thể mutation qua service.
3. Người tạo Ticket không cần quyền vào màn hình quản lý vẫn tải được active channel options.
4. Form không còn phụ thuộc vào `TICKET_CREATE_SOURCES` hard-code.
5. Command service xác minh channel active tại thời điểm submit.
6. Quy tắc yêu cầu email đến từ danh mục.
7. Ticket mới ghi được Lookup và legacy snapshot; Ticket cũ vẫn đọc được.
8. Không thể xóa cứng, đổi code đã sử dụng, vô hiệu hóa kênh hệ thống hoặc để danh mục không có đúng một default active.
9. Menu, route, UI và service đều thực thi RBAC đúng action code.
10. Migration/backfill có dry-run, idempotent, report unmatched và không làm mất dữ liệu cũ.
11. UI đạt loading/error/empty, confirmation, accessibility và ba breakpoint bắt buộc.
12. Focused tests và standard build/type-check của repository pass; baseline lỗi không liên quan được báo riêng.

## 14. Rủi ro và giảm thiểu

- **Consumer ngoài code đang phụ thuộc Choice cũ:** audit trước migration, giữ `Channel` và dual-write.
- **Danh mục và snapshot lệch nhau:** command service resolve một channel record rồi tạo payload dual-write từ cùng record.
- **Hai default do update không transaction:** service xác minh invariant, dùng ETag và compensating behavior.
- **Người có quyền SharePoint ghi trực tiếp:** hạn chế list write permission, coi application RBAC và service là lớp nghiệp vụ bắt buộc.
- **Kênh mới bị hiểu là connector mới:** UI/help text nói rõ đây là taxonomy nguồn Ticket, không tự tạo integration.
- **Worktree đang có thay đổi tại MDM/Ticket composition:** implementation phải đọc diff hiện hữu và tránh ghi đè; không refactor ngoài phạm vi.

## 15. Phạm vi file dự kiến

Kế hoạch triển khai sẽ xác định tên file chi tiết, nhưng giữ các boundary sau:

- `src/features/supportCatalog`: model, management contract, service, repository, page/component/viewmodel cho Ticket Channel.
- `src/features/tickets`: catalog gateway/adapter, form catalog, command validation và SharePoint mapping/store.
- Route `/ticket-channels`: đăng ký tối thiểu tại `src/core/config/tssRoutes/modules/mdmRoutes.ts` theo ngoại lệ hẹp đã được người dùng phê duyệt; page, ViewModel, service và repository vẫn nằm trong `src/features`.
- `src/webparts/tss/composition/modules/mdmModule.tsx`: compose page và route gate.
- Navigation permission snapshot/visibility: thêm capability view cho menu mới.
- RBAC constants và migration manifest dưới phạm vi support access/SharePoint ADM permission.
- `.env` và `.env.staging`: thêm list title đồng bộ nếu repository dùng cấu hình môi trường; không sửa trực tiếp `EnvConfig.ts`.
- `.docs/knowledge/sharepoint`: migration, seed/backfill và schema evidence theo quy trình hiện có.
- `test/features/supportCatalog`, `test/features/tickets` và composition tests: focused coverage tương ứng.

Ngoài ngoại lệ route nêu trên, `src/core` vẫn read-only; không tạo dependency trực tiếp giữa React component và SharePoint repository.
