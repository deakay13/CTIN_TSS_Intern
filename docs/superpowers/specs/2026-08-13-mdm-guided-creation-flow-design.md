# Thiết kế luồng tạo nối tiếp MDM

**Ngày:** 2026-08-13  
**Trạng thái:** Đã được người dùng duyệt  
**Phạm vi:** MDM Khách hàng, Dự án và Thiết bị

## 1. Bối cảnh

MDM hiện đã hỗ trợ ba nghiệp vụ độc lập:

1. Tạo Khách hàng.
2. Tạo Dự án và bắt buộc chọn Khách hàng đang hoạt động.
3. Tạo Thiết bị và bắt buộc chọn một Dự án tồn tại.

Quan hệ dữ liệu đã đúng theo chuỗi `Khách hàng → Dự án → Thiết bị`:

- Dự án lưu lookup Khách hàng qua `CustomerIdId` tại repository.
- Thiết bị lưu lookup Dự án qua `ProjectIdId` tại repository.
- Service từ chối tạo Thiết bị nếu Dự án được chọn không tồn tại.

Nhóm thay đổi MDM cross-screen navigation đang có trong worktree đã bổ sung liên kết và bộ lọc ngữ cảnh giữa ba màn hình. Tuy nhiên, sau khi tạo một bản ghi, người dùng vẫn phải tự chuyển màn hình, mở form và chọn lại bản ghi cha.

Thiết kế này bổ sung một guided flow bán tự động trên các màn hình và form hiện có. Thiết kế không thay đổi SharePoint schema, repository contract hoặc business rule hiện hành.

## 2. Mục tiêu

1. Cho phép người dùng đi từ Khách hàng vừa tạo đến form tạo Dự án đã chọn sẵn Khách hàng.
2. Cho phép người dùng đi từ Dự án vừa tạo đến form tạo Thiết bị đã chọn sẵn Dự án.
3. Không tự chuyển màn hình ngay sau khi lưu; người dùng chủ động chọn bước tiếp theo.
4. Cho phép dừng flow sau bất kỳ bước nào mà không cần rollback dữ liệu đã lưu.
5. Giữ ba màn hình và ba form hoạt động độc lập như hiện tại.
6. Giữ browser Back, deep link, RBAC, data scope và URL contextual filter hoạt động dự đoán được.
7. Không yêu cầu người dùng chọn lại quan hệ cha khi họ tiếp tục guided flow.

## 3. Ngoài phạm vi

- Không xây wizard ba bước trong một modal.
- Không tự tạo Dự án hoặc Thiết bị.
- Không tự chuyển trang ngay sau khi lưu.
- Không rollback Khách hàng hoặc Dự án khi người dùng bỏ qua bước sau.
- Không lưu tiến độ guided flow vào SharePoint, local storage hoặc session storage.
- Không khôi phục guided flow sau khi đóng tab hoặc reload.
- Không thay đổi quy tắc kích hoạt Khách hàng/Dự án, validation hoặc lookup payload.
- Không thay đổi route path, global sidebar, breadcrumb hoặc MDM section navigation.
- Không lọc lại toàn bộ danh sách Dự án chỉ còn active trong phạm vi thay đổi này; guided flow giữ hành vi nghiệp vụ hiện tại là cho phép thêm Thiết bị cho Dự án chưa kích hoạt.
- Không refactor các page MDM lớn ngoài phần cần thiết cho guided flow.

## 4. Các phương án đã xem xét

### 4.1. Bán tự động có CTA và prefill — chọn

Sau khi lưu thành công, màn hình hiển thị một gợi ý bước tiếp theo. Người dùng bấm CTA để sang màn hình kế tiếp; form tự mở một lần, quan hệ cha được điền sẵn và khóa.

Ưu điểm:

- Nhanh hơn flow thủ công nhưng vẫn giữ quyền kiểm soát cho người dùng.
- Tận dụng page, form, route và contextual navigation hiện có.
- Mỗi bản ghi được lưu độc lập, không phát sinh transaction nhiều bước.
- Browser Back và hành vi tạo độc lập vẫn rõ ràng.

Nhược điểm:

- Cần một contract nhỏ cho one-time create intent giữa hai route.
- Page phải xử lý trạng thái intent trong lúc catalog đang tải hoặc tải lỗi.

### 4.2. Tự chuyển ngay sau khi lưu — không chọn

Hệ thống tự điều hướng và mở form kế tiếp ngay khi lưu xong.

Phương án này giảm một lần bấm nhưng gây bất ngờ, bất tiện khi người dùng muốn tạo nhiều bản ghi cùng loại và làm browser history khó dự đoán hơn.

### 4.3. Wizard Khách hàng → Dự án → Thiết bị — không chọn

Ba form được ghép thành một quy trình nhiều bước.

Phương án này trùng lặp form hiện có, làm phức tạp xử lý dữ liệu đã lưu một phần, RBAC, lỗi mạng, hủy flow và rollback. Chi phí không tương xứng với nhu cầu hiện tại.

## 5. Trải nghiệm được chọn

### 5.1. Sau khi tạo Khách hàng

1. Modal đóng và toast thành công xuất hiện như hiện tại.
2. Nếu Khách hàng vừa tạo đang active và người dùng có quyền xem/quản lý Dự án, hiển thị khối **Bước tiếp theo** phía trên bảng.
3. Khối hiển thị bản ghi vừa tạo và CTA **Tạo Dự án cho khách hàng này**.
4. Nút **Bỏ qua** đóng gợi ý và giữ người dùng ở trang Khách hàng.
5. Bấm CTA mở trang Dự án trong đúng ngữ cảnh Khách hàng.

Không hiển thị CTA khi:

- Thao tác vừa thực hiện là cập nhật, không phải tạo mới.
- Khách hàng vừa tạo không active.
- Người dùng thiếu `mdm.project.view` hoặc `mdm.project.manage`.
- Kết quả lưu không chứa định danh Khách hàng hợp lệ.

### 5.2. Form tạo Dự án từ guided flow

1. Trang Dự án tải catalog Khách hàng trong data scope hiện tại.
2. Xác minh `customerCode` trong URL và create intent cùng trỏ tới một Khách hàng active, truy cập được và duy nhất.
3. Tự mở form tạo Dự án đúng một lần.
4. Trường Khách hàng hiển thị giá trị đã chọn ở dạng chỉ đọc với nhãn rõ ràng và biểu tượng khóa.
5. Người dùng nhập các trường còn lại và lưu theo validation hiện tại.
6. Đóng modal giữ người dùng trên trang Dự án đang lọc theo Khách hàng.

Nếu người dùng mở form bằng nút **Thêm dự án mới** thông thường, dropdown Khách hàng vẫn hoạt động như hiện tại.

### 5.3. Sau khi tạo Dự án

1. Modal đóng và toast thành công xuất hiện như hiện tại.
2. Nếu người dùng có quyền xem/quản lý Thiết bị, hiển thị khối **Bước tiếp theo**.
3. CTA có nội dung **Thêm Thiết bị cho dự án này**.
4. Nút **Bỏ qua** đóng gợi ý.
5. Bấm CTA mở trang Thiết bị trong đúng ngữ cảnh Dự án.

Dự án chưa active vẫn được phép hiện CTA. Quyết định này giữ đúng hành vi hiện tại: có thể chuẩn bị master data Thiết bị trước khi Dự án vận hành.

Không hiển thị CTA khi:

- Thao tác vừa thực hiện là cập nhật.
- Người dùng thiếu `mdm.device.view` hoặc `mdm.device.manage`.
- Kết quả lưu không có Project ID dương.

### 5.4. Form tạo Thiết bị từ guided flow

1. Trang Thiết bị tải catalog Dự án trong data scope hiện tại.
2. Xác minh `projectId` trong URL và create intent cùng trỏ tới một Dự án truy cập được.
3. Tự mở form tạo Thiết bị đúng một lần.
4. Trường Dự án hiển thị giá trị chỉ đọc với nhãn và biểu tượng khóa.
5. Thiết bị được lưu qua flow `ViewModel → Service → Repository` hiện tại.
6. Sau khi lưu, toast thành công xuất hiện; không có bước guided tiếp theo.

Nếu người dùng mở form bằng nút **Thêm thiết bị mới** thông thường, dropdown Dự án vẫn hoạt động như hiện tại.

## 6. Kiến trúc

### 6.1. Nguyên tắc

- Giữ `Page/Component → ViewModel → Service → Repository`.
- Page điều phối route, one-time intent, quyền và catalog readiness.
- ViewModel quản lý draft, validation và cách mở form với ngữ cảnh đã xác minh.
- Component chỉ render trạng thái và callback được cung cấp.
- Service và Repository không biết về guided flow.
- Không đưa Router hoặc SharePoint internal field name vào form component/ViewModel.
- Không tạo global context mới cho dữ liệu flow ngắn hạn.

### 6.2. Thành phần mới

#### `MdmNextStepPrompt`

Component trình bày dùng chung cho hai trạng thái sau tạo Khách hàng và sau tạo Dự án.

Contract tối thiểu:

- Tiêu đề/trạng thái bước vừa hoàn tất.
- Mô tả bản ghi vừa tạo.
- Nhãn và callback CTA chính.
- Callback **Bỏ qua**.

Component không kiểm tra quyền, không xây URL và không đọc Router.

#### Guided creation navigation helper

Helper feature-local chịu trách nhiệm:

- Xây route kế tiếp với contextual query hiện có.
- Tạo/validate union type của one-time create intent.
- Đối chiếu intent với query parameter trước khi page sử dụng.

Không dùng một object mở rộng tùy ý. Intent chỉ có hai dạng:

- `createProjectForCustomer` với `customerCode` không rỗng.
- `createDeviceForProject` với `projectId` là số nguyên dương.

Intent được đặt dưới một key route state riêng để không xung đột state khác.

### 6.3. Mở rộng ViewModel hiện có

Giữ nguyên `openAddModal()` cho flow tạo độc lập và thêm API có tên rõ nghĩa:

- Project form ViewModel: mở form tạo cho một Customer ID đã được page xác minh.
- Asset form ViewModel: mở form tạo cho một Project ID đã được page xác minh.

Không thay `openAddModal` thành hàm nhận optional object vì hàm hiện được truyền trực tiếp vào `onClick`; React event có thể bị hiểu nhầm là initial values.

ViewModel lưu một creation context cục bộ để component biết trường quan hệ cần render read-only. Đóng modal hoặc lưu thành công phải xóa context đó. Edit mode luôn bỏ guided creation context.

### 6.4. Quyền

ViewModel quyền MDM cung cấp các capability rõ ràng:

- Có thể tiếp tục tạo Dự án: `mdm.project.view` và `mdm.project.manage`.
- Có thể tiếp tục tạo Thiết bị: `mdm.device.view` và `mdm.device.manage`.

CTA là affordance UX, không phải authorization boundary. Route gate, page action visibility, service và data scope hiện có vẫn là lớp bảo vệ chính.

## 7. Navigation và one-time intent

### 7.1. Customer → Project

- URL mẫu: `/support-projects?customerCode=KH-001`; helper phải encode Customer code thực tế bằng `URLSearchParams`.
- Route state: intent `createProjectForCustomer` chứa cùng Customer code.

### 7.2. Project → Device

- URL mẫu: `/assets?projectId=42`; helper chỉ sinh URL khi Project ID thực tế là số nguyên dương.
- Route state: intent `createDeviceForProject` chứa cùng Project ID.

### 7.3. Quy tắc tiêu thụ intent

1. Page đọc và validate shape của route state.
2. Page sao chép intent hợp lệ sang pending state cục bộ.
3. Page dùng navigation replace trên chính pathname/search để xóa route state ngay lập tức.
4. Khi catalog sẵn sàng, page đối chiếu intent với query và dữ liệu đã scoped.
5. Nếu hợp lệ, page mở form đúng một lần rồi xóa pending intent.

Hệ quả mong muốn:

- Reload không tự mở lại form.
- Back/Forward không phát lại create intent.
- URL vẫn giữ contextual filter để refresh và chia sẻ link danh sách.
- Chỉ CTA do người dùng bấm mới khởi tạo guided form.

Không dùng query parameter như `autoCreate=true`; một URL được chia sẻ không được phép tự bật modal tạo dữ liệu.

## 8. Data flow

### 8.1. Tạo Khách hàng rồi tiếp tục

1. Category form gọi save hiện tại.
2. Page nhận `ISupportCategory` đã lưu.
3. Nếu là create mới và đủ điều kiện, page lưu next-step prompt state.
4. Người dùng bấm CTA.
5. Navigation helper tạo URL và intent.
6. Project page consume intent, load/resolve Khách hàng và gọi API mở form theo Customer ID.

### 8.2. Tạo Dự án rồi tiếp tục

1. Project form gọi save hiện tại.
2. Page nhận `ISupportProject` đã lưu.
3. Nếu là create mới và đủ quyền, page lưu next-step prompt state.
4. Người dùng bấm CTA.
5. Navigation helper tạo URL và intent.
6. Asset page consume intent, load/resolve Dự án và gọi API mở form theo Project ID.

### 8.3. Dữ liệu lưu

Guided flow chỉ prefill giá trị mà form hiện đã chấp nhận:

- Project draft tiếp tục mang định danh Khách hàng qua trường contract hiện có; service/repository resolve thành `CustomerIdId`.
- Asset draft tiếp tục mang `supportProjectId`; repository ghi `ProjectIdId`.

Không thêm field guided-flow vào payload SharePoint.

## 9. Trạng thái, lỗi và retry

| Trạng thái | Hành vi |
| --- | --- |
| Lưu thành công | Đóng modal, toast thành công, hiển thị next-step prompt nếu đủ điều kiện. |
| Lưu thất bại | Giữ modal và draft; hiển thị lỗi/validation hiện có; không tạo prompt. |
| Catalog đang tải | Giữ pending intent trong state cục bộ; chưa mở modal. |
| Catalog tải lỗi | Hiển thị error với **Thử lại** khi callback retry có sẵn; giữ pending intent cho lần retry trong cùng page lifetime. |
| Intent sai shape | Bỏ qua intent, xóa route state, không mở modal. |
| Intent không khớp query | Bỏ qua intent và hiển thị cảnh báo không gây crash. |
| Bản ghi cha không truy cập được | Không mở modal; dùng thông báo chung, không phân biệt không tồn tại với ngoài data scope. |
| Thiếu quyền manage sau khi đã điều hướng | Không mở modal; trang danh sách vẫn hoạt động theo route view permission. |
| Người dùng đóng guided modal | Ở lại danh sách đã lọc theo context; không tự mở lại. |
| Người dùng bấm Bỏ qua | Xóa prompt cục bộ; dữ liệu đã tạo được giữ nguyên. |

Mỗi lần tạo mới thành công thay thế prompt cũ bằng bản ghi mới nhất. Prompt không được persist qua reload.

## 10. UI, responsive và accessibility

### 10.1. Next-step prompt

- Dùng visual language hiện có: surface trắng/xanh nhạt tiết chế, border nhẹ, Fluent UI v8 icon và primary action xanh.
- Hiển thị text bước hoàn tất, ví dụ **Bước 1/3 hoàn tất** hoặc **Bước 2/3 hoàn tất**, nhưng không mô tả flow như một transaction bắt buộc.
- CTA và **Bỏ qua** có accessible name, visible focus và vùng bấm tối thiểu 44 × 44 px.
- Trạng thái hoàn tất không chỉ truyền đạt bằng màu; luôn có icon và text.
- Không dùng animation ngoài interaction feedback hiện có.

### 10.2. Trường quan hệ bị khóa

- Không render một dropdown disabled có độ tương phản thấp.
- Render label, giá trị đã chọn và biểu tượng/ghi chú **Được chọn từ bước trước** ở dạng chỉ đọc.
- Giá trị phải đọc được bằng screen reader và có đủ tương phản.
- Các field còn lại giữ label, validation message và submit loading/disabled feedback hiện tại.

### 10.3. Breakpoint

- Mobile `<= 768px`: prompt xếp dọc; CTA chiếm chiều rộng phù hợp; không gây horizontal overflow.
- Tablet `769–1024px`: nội dung và action có thể wrap thành hai hàng.
- Desktop `>= 1025px`: nội dung và action nằm cùng hàng khi đủ chỗ.

Checkpoint kiểm thử: 375 px, 834 px và 1440 px.

## 11. Testing strategy

### 11.1. Navigation helper

- Xây đúng URL và encode Customer code.
- Chỉ chấp nhận Customer code không rỗng và Project ID nguyên dương.
- Validate đúng hai intent shape được hỗ trợ.
- Từ chối intent sai shape hoặc không khớp query.
- Xóa route state mà vẫn giữ pathname, search và unknown query parameter.

### 11.2. Next-step prompt

- Hiển thị đúng nội dung và CTA cho Khách hàng/Dự án vừa tạo.
- **Bỏ qua** xóa prompt.
- CTA có semantic button/link phù hợp, accessible name và keyboard focus.
- Prompt mới thay prompt cũ.

### 11.3. Customer page

- Create active Customer + đủ quyền: hiện CTA tạo Dự án.
- Create inactive Customer: không hiện CTA.
- Edit Customer: không hiện CTA.
- Thiếu project view hoặc manage: không hiện CTA.
- CTA tạo đúng URL và create intent.

### 11.4. Project page/form

- Consume intent hợp lệ, resolve Customer code thành đúng Customer ID và mở modal một lần.
- Guided form hiển thị Khách hàng read-only.
- Form mở bình thường vẫn cho đổi Khách hàng.
- Đóng modal, reload, Back và Forward không mở lại modal.
- Tạo Dự án thành công sinh CTA thêm Thiết bị.
- Edit Dự án không sinh CTA.
- Dự án inactive vẫn có CTA khi đủ quyền.
- Intent sai, Customer inactive/ambiguous/out-of-scope và catalog error được xử lý an toàn.

### 11.5. Asset page/form

- Consume intent hợp lệ, resolve Project ID và mở modal một lần.
- Guided form hiển thị Dự án read-only.
- Form mở bình thường vẫn cho đổi Dự án.
- Submit tiếp tục gửi đúng numeric `supportProjectId`.
- Intent sai, Project out-of-scope và catalog error được xử lý an toàn.

### 11.6. Responsive và regression

- Kiểm tra prompt/form tại 375, 834 và 1440 px.
- Giữ xanh CRUD, navigation, RBAC, contextual filter và SharePoint mapping tests hiện có.
- Cập nhật test `useAssetForm` đang kỳ vọng thông báo validation cũ để khớp hành vi validation theo từng field hiện tại; không thay đổi business rule chỉ để làm test cũ xanh.
- Chạy focused Jest trước, sau đó chạy standard build/type-check của repository.

## 12. Phạm vi file dự kiến

Kế hoạch triển khai có thể tinh chỉnh tên file nhưng phải giữ phạm vi sau:

- Navigation/intent helper dưới `src/features/supportCatalog/navigation/`.
- `MdmNextStepPrompt` và style feature-local dưới `src/features/supportCatalog/ui/`.
- Mở rộng MDM access/navigation ViewModel cho destination manage capability.
- Mở rộng Project/Asset form ViewModel với API mở form theo parent đã xác minh.
- Cập nhật Customer, Project và Asset page/manager để điều phối prompt và consume intent.
- Cập nhật Project/Asset form modal để render trường parent read-only trong guided mode.
- Export contract qua `src/features/supportCatalog/index.ts` chỉ khi composition thực sự cần.
- Thêm focused tests dưới `test/features/supportCatalog/`.

Không sửa:

- `src/core`.
- SharePoint repositories/schema/payload.
- Environment files.
- Package dependency hoặc lockfile.
- Route paths.

## 13. Tiêu chí nghiệm thu

1. Sau khi tạo active Customer, người đủ quyền có thể chọn tạo Dự án cho Customer đó.
2. Project form tự mở một lần, chọn đúng Customer và không cho thay đổi Customer trong guided mode.
3. Sau khi tạo Project, người đủ quyền có thể chọn thêm Thiết bị cho Project đó.
4. Asset form tự mở một lần, chọn đúng Project và không cho thay đổi Project trong guided mode.
5. Người dùng không phải chọn lại quan hệ cha trong guided flow.
6. Người dùng có thể bỏ qua, đóng modal, quay lại hoặc tạo từng entity độc lập.
7. Không có automatic redirect ngay sau save và không có rollback nhiều bước.
8. Reload/Back/Forward không phát lại create intent.
9. Intent giả mạo, stale, không truy cập được hoặc thiếu quyền không làm crash và không rò rỉ dữ liệu ngoài scope.
10. Quy tắc Customer active, Project lookup, Device lookup, RBAC và SharePoint payload hiện tại không đổi.
11. UI đạt checkpoint mobile, tablet, desktop và yêu cầu keyboard/focus/non-color-only.
12. Focused tests và standard verification pass.

## 14. Rủi ro và giảm thiểu

| Rủi ro | Giảm thiểu |
| --- | --- |
| Router state bị phát lại sau refresh/history | Copy sang pending local state rồi replace xóa route state trước khi resolve catalog. |
| Query và intent trỏ tới hai bản ghi khác nhau | Bắt buộc đối chiếu trước khi mở form. |
| Customer code resolve không duy nhất | Không đoán; bỏ intent và giữ trang danh sách. |
| Bản ghi cha nằm ngoài data scope | Chỉ resolve từ catalog đã scoped và dùng thông báo chung. |
| Dropdown disabled khó đọc | Render field chỉ đọc có label, value và lock context. |
| API mở form nhận nhầm React click event | Giữ `openAddModal()` không tham số và thêm API guided có tên riêng. |
| Guided flow làm thay đổi CRUD độc lập | Test riêng cả guided mode và normal mode. |
| Worktree đang có navigation MDM chưa commit | Triển khai theo đúng contract cross-screen hiện tại, tránh ghi đè hoặc refactor ngoài phạm vi. |
