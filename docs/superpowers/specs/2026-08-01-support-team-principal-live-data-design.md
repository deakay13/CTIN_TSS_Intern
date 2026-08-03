# Thiết kế nguồn dữ liệu thật cho đối tượng Đội HTKT khi gán quyền

**Ngày:** 2026-08-01  
**Trạng thái:** Đã duyệt hướng thiết kế, chờ người dùng review spec  
**Phạm vi:** ADM Hub → Ma trận Phân quyền → Tạo Gán phân quyền Mới

## 1. Bối cảnh

`CreateAssignmentDialog` hiện hỗ trợ ba loại đối tượng: Cá nhân, Nhóm M365 và
Đội HTKT. Dữ liệu gợi ý Đội HTKT được truyền từ `AdmHubPage`, nhưng dialog tự
fallback sang `MOCK_TEAM_SUGGESTIONS` khi prop không có dữ liệu hoặc là mảng
rỗng. Hành vi này khiến môi trường SharePoint có thể hiển thị và lưu các mã đội
hard-code như `TEAM_NORTH_TSS` dù các đội đó không tồn tại trong
`TSS_SupportTeams`.

`AdmHubPage` đã có luồng khởi tạo `SharePointSupportTeamRepository` khi có SPFx
context và `TSS_DATA_SOURCE=sharepoint`. Vì vậy không cần thêm một nguồn dữ liệu
mới; cần làm cho nguồn hiện có trở thành nguồn duy nhất trong môi trường live,
phân biệt rõ trạng thái tải/lỗi/rỗng và xác minh lại đội trước khi ghi assignment.

Phần Nhóm M365 chưa có tích hợp Microsoft Graph/Entra ID và được tạm hoãn theo
quyết định của người dùng.

## 2. Mục tiêu

- Trong môi trường SharePoint, chỉ cho phép gán quyền cho Đội HTKT đang hoạt động
  và tồn tại trong `TSS_SupportTeams`.
- Không dùng dữ liệu mock làm fallback khi truy vấn live trả về rỗng hoặc lỗi.
- Không cho phép nhập tự do một mã đội rồi lưu.
- Xác minh lại `teamCode` ngay trước thao tác tạo assignment để chặn dữ liệu cũ,
  đội vừa bị vô hiệu hóa hoặc giá trị bị sửa trên client.
- Tiếp tục lưu `PermissionAssignment.principalKey` bằng `teamCode` chuẩn, không
  thay đổi schema SharePoint.
- Giữ mock repository cho local/test thông qua cơ chế chọn repository hiện có.
- Vô hiệu hóa lựa chọn Nhóm M365 và loại bỏ khả năng ghi dữ liệu nhóm M365 mock.
- Đáp ứng mobile, tablet và desktop theo breakpoint của dự án.

## 3. Ngoài phạm vi

- Tìm kiếm hoặc xác minh Nhóm M365 qua Microsoft Graph/Entra ID.
- Thay `PrincipalKey` bằng SharePoint Lookup tới `TSS_SupportTeams`.
- Migration các assignment đã tồn tại.
- Thay đổi logic phân giải thành viên của Đội HTKT khi tính quyền hiệu lực.
- Tự động xử lý assignment trùng lặp; đây là quy tắc riêng nếu cần bổ sung sau.
- Refactor tổng thể `AdmHubPage` hoặc kiến trúc các feature không liên quan.

## 4. Quyết định thiết kế

### 4.1. Nguồn dữ liệu

`CreateAssignmentDialog` không sở hữu dữ liệu fallback. Trang tích hợp chịu trách
nhiệm truyền danh sách Đội HTKT theo repository đã chọn:

- `TSS_DATA_SOURCE=sharepoint` và có SPFx context:
  `SharePointSupportTeamRepository` đọc `TSS_SupportTeams`.
- Local/test hoặc cấu hình mock:
  `SupportTeamRepositoryMock` cung cấp dữ liệu mock qua cùng luồng
  `SupportTeamViewModel → AdmHubPage → CreateAssignmentDialog`.

Xóa `MOCK_TEAM_SUGGESTIONS` khỏi dialog. Mảng live rỗng có nghĩa là trạng thái
rỗng hợp lệ, không phải tín hiệu để đổi sang mock.

### 4.2. Đội có thể được gán quyền

Chỉ đội thỏa cả ba điều kiện sau được hiển thị và lưu:

1. Có `teamCode` không rỗng.
2. Có `status === "Active"`.
3. Vẫn tồn tại và còn active khi xác minh lại trước lúc lưu.

`teamCode` là khóa canonical được lưu vào `PrincipalKey`. Màn quản lý Đội HTKT
hiện đã khóa trường Mã Nhóm khi chỉnh sửa đội, nên khóa này ổn định sau khi tạo.
Kết quả xác minh phải trả lại đúng casing của `teamCode` trong repository; không
lưu trực tiếp chuỗi do client gửi lên.

### 4.3. Nhóm M365 trong giai đoạn tạm hoãn

- Card `Nhóm M365` ở trạng thái disabled, không nhận click và không tham gia tab
  order như một control có thể chọn.
- Hiển thị nhãn trạng thái `Tạm hoãn` hoặc `Sắp triển khai` bằng kiểu status badge
  pastel theo rule dự án.
- Không dùng `MOCK_GROUP_SUGGESTIONS` và không cho lưu principal loại
  `M365Group` từ dialog này.
- Giữ `PrincipalType = "M365Group"` trong domain để không phá contract và phục vụ
  tích hợp Entra ID sau này.

## 5. Kiến trúc và trách nhiệm

Thiết kế giữ luồng `Page/Component → ViewModel → Service → Repository` và không
tạo import mới từ `supportAccess` sang `supportOrganization`.

### 5.1. `SharePointSupportTeamRepository`

- Tiếp tục thực hiện đọc và mapping item SharePoint.
- Tái sử dụng `getTeamByCode(teamCode)` để xác minh trước khi lưu.
- Không thêm query không giới hạn mới; phương thức hiện tại có thể được tối ưu
  riêng sau nếu kích thước danh sách trở thành vấn đề.

### 5.2. `SupportOrganizationService`

Thêm use case xác minh đội có thể nhận assignment, ví dụ:

```ts
type AssignableTeamValidationResult =
  | { isValid: true; teamCode: string }
  | { isValid: false; message: string };

validateAssignableTeam(teamCode: string): Promise<AssignableTeamValidationResult>;
```

Service gọi `teamRepo.getTeamByCode`, kiểm tra tồn tại, `status === "Active"` và
trả canonical `teamCode`. Không ném chi tiết kỹ thuật SharePoint ra UI.

### 5.3. `SupportTeamViewModel`

- Cung cấp danh sách đội active cho UI.
- Ủy quyền việc xác minh `teamCode` cho `SupportOrganizationService`.
- Duy trì trạng thái tải và lỗi hiện có; không tự thay dữ liệu live bằng mock.

### 5.4. `AdmHubPage`

`AdmHubPage` tiếp tục là composition point đang nối hai feature:

- Chờ `teamVM.loadData()` hoàn tất và chủ động trigger React render sau khi tải.
- Map chỉ các đội active thành option `{ name, key: teamCode, title }`.
- Truyền rõ trạng thái `loading`, `ready`, `empty` hoặc `error` vào dialog.
- Trong `onSave`, nếu `principalType === "SupportTeam"`, gọi
  `teamVM.validateAssignableTeam(principalKey)` trước
  `assignmentVM.createAssignment`.
- Nếu hợp lệ, thay `principalKey` bằng canonical `teamCode` rồi mới tạo
  assignment.
- Nếu không hợp lệ, trả lỗi nghiệp vụ cho dialog và không gọi repository tạo
  assignment.

Cách phối hợp này tránh để `supportAccess` phụ thuộc trực tiếp vào model hoặc
repository của `supportOrganization`.

### 5.5. `CreateAssignmentDialog`

- Là component trình bày và thu thập lựa chọn; không tự quyết định nguồn live hay
  mock.
- Khi chọn Đội HTKT, hiển thị `ComboBox` của Fluent UI v8 với
  `allowFreeform={false}` và tìm kiếm theo tên/mã đội.
- Giá trị chỉ hợp lệ sau khi người dùng chọn một option; sửa text không tạo ra
  principal hợp lệ.
- Contract `onSave` nên trả kết quả có thông báo thay vì chỉ `boolean`, ví dụ:

```ts
type CreateAssignmentResult =
  | { success: true }
  | { success: false; message: string };
```

- Khi save thất bại, dialog giữ nguyên trạng thái và hiển thị `MessageBar` lỗi.
- Nút `Lưu Gán quyền` disabled khi danh sách đội đang tải, lỗi, rỗng hoặc chưa có
  option được chọn.

## 6. Luồng dữ liệu

### 6.1. Tải danh sách

1. Người dùng mở tab Ma trận Phân quyền.
2. `AdmHubPage` gọi `teamVM.loadData()`.
3. `SupportTeamViewModel` gọi `SupportOrganizationService.getAllTeams()`.
4. Service gọi repository được inject theo môi trường.
5. `AdmHubPage` render lại sau khi Promise hoàn tất.
6. Chỉ đội active được chuyển thành option cho dialog.
7. Dialog hiển thị option mà không có fallback nội bộ.

### 6.2. Lưu assignment Đội HTKT

1. Người dùng chọn loại Đội HTKT.
2. Người dùng chọn một đội từ `ComboBox`.
3. Dialog gửi `principalType="SupportTeam"` và `principalKey=teamCode` cho
   `AdmHubPage`.
4. Trang gọi `teamVM.validateAssignableTeam(teamCode)`.
5. Service đọc lại đội theo mã và kiểm tra trạng thái.
6. Nếu không hợp lệ, dialog hiển thị lỗi và không ghi SharePoint.
7. Nếu hợp lệ, trang chuyển canonical `teamCode` cho
   `PermissionAssignmentViewModel`.
8. `SharePointPermissionAssignmentRepository` tạo item như hiện tại.

## 7. Trạng thái giao diện và xử lý lỗi

| Trạng thái | Hành vi |
|---|---|
| Đang tải | ComboBox disabled, hiển thị `Đang tải danh sách Đội HTKT...` |
| Sẵn sàng | Cho phép tìm và chọn các đội active |
| Rỗng | Cảnh báo `Chưa có Đội HTKT đang hoạt động.`; khóa lưu |
| Lỗi SharePoint | Hiển thị lỗi thuần Việt; không fallback mock; có nút `Tải lại` |
| Đội vừa inactive/xóa | Save trả `Đội HTKT không còn khả dụng. Vui lòng chọn lại.` |
| Chưa chọn option | Hiển thị `Vui lòng chọn một Đội HTKT trong danh sách.` |

Nút `Tải lại` là action button dạng crisp outline hoặc solid theo rule dự án;
nhãn `Tạm hoãn` của M365 là status badge pastel và không có affordance click.

## 8. Responsive và khả năng sử dụng

- Mobile `<= 768px`: các card loại đối tượng xếp một cột; ComboBox rộng 100%;
  footer xếp dọc và nút rộng 100%.
- Tablet `769px–1024px`: card có thể xếp hai cột nếu modal không đủ rộng;
  trường chọn đội rộng toàn hàng.
- Desktop `>= 1025px`: ba card trên một hàng; dialog giữ kích thước hiện tại.
- Card M365 disabled phải có `aria-disabled="true"` và mô tả trạng thái.
- ComboBox phải có label thuần Việt, hỗ trợ bàn phím và focus rõ ràng.
- Không khai báo React component bên trong component khác.

Checkpoint layout bắt buộc tối thiểu tại chiều rộng 375px, 900px và 1440px.

## 9. Kiểm thử

### 9.1. Unit test

- `SupportOrganizationService` trả canonical code cho đội active.
- Service từ chối mã không tồn tại, mã rỗng và đội inactive.
- `SupportTeamViewModel` không biến lỗi/rỗng thành mock.
- `PermissionAssignmentViewModel` chỉ được gọi sau khi validation đội thành công.

### 9.2. Component test

- Dialog không còn ba suggestion `TEAM_NORTH_TSS`, `TEAM_SOUTH_TSS`,
  `TEAM_CENTER_TSS` khi prop rỗng.
- M365 bị disabled và không thể chuyển `principalType` sang `M365Group`.
- SupportTeam không cho save khi chưa chọn option.
- Loading, empty và error state khóa lưu đúng cách.
- Lỗi revalidation hiển thị trong dialog và dialog không đóng.
- Các hook/layout responsive tồn tại cho mobile, tablet và desktop.

### 9.3. Integration checkpoint

- Với `TSS_DATA_SOURCE=sharepoint` và SPFx context, option khớp các item active
  trong `TSS_SupportTeams`.
- Khi SharePoint trả mảng rỗng hoặc lỗi, không xuất hiện dữ liệu mock.
- Khi đội bị vô hiệu hóa giữa lúc mở dialog và lúc save, không có item mới trong
  `TSS_PermissionAssignments`.
- Với cấu hình mock/test, option đến từ `SupportTeamRepositoryMock` qua đúng DI.

## 10. Tệp dự kiến thay đổi khi triển khai

- `src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx`
- `src/features/supportOrganization/pages/AdmHubPage.tsx`
- `src/features/supportOrganization/services/SupportOrganizationService.ts`
- `src/features/supportOrganization/ui/viewModels/SupportTeamViewModel.ts`
- `test/features/supportAccess/ui/CreateAssignmentDialog.test.ts`
- Test service/viewmodel tương ứng dưới `test/features/supportOrganization/`

Không dự kiến thay đổi `.env`, SharePoint schema, dependency hoặc lockfile.

## 11. Rủi ro và biện pháp

| Rủi ro | Biện pháp |
|---|---|
| Promise tải team hoàn tất nhưng React không render lại | Trigger render trong `finally` sau `teamVM.loadData()` |
| Dữ liệu đội bị thay đổi sau khi UI tải | Revalidate bằng repository ngay trước save |
| Môi trường live lỗi nhưng người dùng tưởng không có đội | Phân biệt rõ `error` và `empty`; không dùng cùng một message |
| Mock lọt vào production | Xóa fallback khỏi dialog; nguồn mock chỉ được inject theo môi trường |
| Team code casing không thống nhất | Lưu canonical code trả về từ repository |
| UI disabled trông giống action có thể click | Dùng trạng thái disabled và status badge đúng rule |

## 12. Tiêu chí nghiệm thu

1. SharePoint live chỉ hiển thị đội active từ `TSS_SupportTeams`.
2. Không có hard-coded team suggestion trong `CreateAssignmentDialog`.
3. Không thể lưu SupportTeam bằng text tự nhập hoặc mã không tồn tại.
4. Đội inactive/xóa sau khi tải bị chặn trước khi tạo assignment.
5. `PrincipalKey` được lưu bằng canonical `teamCode`.
6. Nhóm M365 bị vô hiệu hóa và không thể ghi mock assignment.
7. Mock mode/test vẫn hoạt động qua `SupportTeamRepositoryMock`.
8. Loading, empty và error state có nội dung thuần Việt, không fallback sai nguồn.
9. Test và checkpoint responsive bao phủ mobile, tablet, desktop.
10. Không thêm dependency, không đổi SharePoint schema và không cập nhật lockfile.
