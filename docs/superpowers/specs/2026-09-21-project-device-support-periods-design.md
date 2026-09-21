# Ngày hỗ trợ thiết bị theo Project, PO và khoảng lịch sử

Ngày: 21/09/2026  
Trạng thái: Spec cho triển khai tiếp theo; chưa phải xác nhận code hoặc migration đã hoàn tất.

## 1. Mục tiêu và quan hệ với giai đoạn 1

Lưu đầy đủ ngày hỗ trợ từ Excel khi một thiết bị xuất hiện ở nhiều dự án, nhiều PO hoặc nhiều khoảng hỗ trợ lịch sử. Dự án cũ được phép thiếu PO lâu dài và không phải bổ sung PO mới được nhập.

Spec này bổ sung và thay thế các quy tắc tương ứng trong [spec giai đoạn 1](../../../.docs/superpowers/specs/2026-09-21-project-po-device-import-design.md): ngày hỗ trợ nhà cung cấp không còn là dữ liệu chuẩn toàn cục trên Device; dòng không có PO cũng tạo bản ghi liên kết; nhiều khoảng ngày lịch sử hợp lệ không bị coi là xung đột chỉ vì cùng serial.

Giữ mô hình một Project có nhiều PO, mỗi PO có ngày dịch vụ riêng. Hãng/nhà cung cấp tiếp tục thuộc Device.

## 2. Phân biệt hai loại ngày

| Cột Excel | Nơi lưu chuẩn | Ý nghĩa |
| --- | --- | --- |
| `Start Date`, `End Date` | `TSS_ProjectPOs.ServiceStartDate/ServiceEndDate` khi có PO | Thời hạn dịch vụ của PO |
| `Start Date Sup`, `End Date Sup` | `TSS_ProjectPODevices.SupportStartAt/SupportEndAt` | Khoảng hỗ trợ của thiết bị trong Project và PO cụ thể, hoặc trong lịch sử chưa có PO |

Không suy ra ngày PO từ ngày hỗ trợ thiết bị. Các field ngày cũ trên Project tiếp tục theo cơ chế tương thích hiện hành cho dòng không có PO.

## 3. Mô hình dữ liệu

Dùng chung `TSS_ProjectPODevices`; mỗi bản ghi đại diện cho một liên kết có PO hoặc một khoảng hỗ trợ lịch sử chưa có PO. Không tạo bảng riêng hay PO giả cho dự án cũ.

| Field | Kiểu dự kiến | Bắt buộc cuối migration | Quy tắc |
| --- | --- | --- | --- |
| `ProjectId` | Lookup → `TSS_Projects` | Có | Bổ sung; Project của bản ghi |
| `ProjectPOId` | Lookup → `TSS_ProjectPOs` | Không | Cho phép trống lâu dài |
| `DeviceId` | Lookup → `TSS_Devices` | Có | Thiết bị dùng chung theo serial chuẩn hóa |
| `SupportStartAt` | DateTime, ngày nghiệp vụ | Không | Bổ sung; ánh xạ `Start Date Sup` |
| `SupportEndAt` | DateTime, ngày nghiệp vụ | Không | Bổ sung; ánh xạ `End Date Sup` |
| `ProjectPODeviceKey` | Text, indexed, unique | Có | Khóa chống trùng, không cho người dùng sửa trực tiếp |
| `IsActive` | Yes/No | Có | Trạng thái sử dụng bản ghi; không biểu thị còn hạn hỗ trợ |

Giữ các field hiện hữu khác. Nếu có PO, Project của PO phải trùng `ProjectId` của liên kết. Ngày hết hạn trong quá khứ vẫn là dữ liệu lịch sử hợp lệ và không tự làm `IsActive=false`.

Tên và kiểu field phải được đối chiếu schema thực tế trong preflight. Không tự đổi kiểu field hiện có.

## 4. Nhận diện bản ghi và chống trùng

### 4.1 Có PO

Một bản ghi cho mỗi cặp ProjectPO–Device. Dùng khóa hiện có `<ProjectPOId>|<DeviceId>` để giữ tương thích và giữ nguyên Item ID.

- Cùng thiết bị ở các PO khác nhau được phép có ngày khác nhau, kể cả các PO thuộc cùng Project. Quy tắc cũ tối đa một PO active cho một Device trong Project được thay thế.
- Trong cùng file, cùng Project–PO–Device có nhiều ngày không trống khác nhau cho cùng trường: giữ nhóm liên quan để xử lý; không lấy dòng cuối thắng.
- Nhiều khoảng lịch sử tự động áp dụng cho nhóm chưa có PO như mục 4.2. PO xác định được dùng làm căn cứ cập nhật đúng liên kết theo mục 5.

### 4.2 Chưa có PO

Khóa gồm Project, Device và hai ngày đã chuẩn hóa:

`legacy|<ProjectId>|<DeviceId>|<start hoặc none>|<end hoặc none>`

- Cùng Project–Device và cùng cặp ngày: một bản ghi, gộp dòng trùng.
- Cùng Project–Device nhưng cặp ngày khác: các bản ghi hỗ trợ riêng, được phép nhập.
- Ngày có thể thiếu một hoặc cả hai đầu; dùng giá trị trống xác định trong khóa.
- Không ghép ngày bắt đầu ở dòng này với ngày kết thúc ở dòng khác để tạo một khoảng mới.
- Khoảng thiếu ngày và khoảng đủ ngày được giữ riêng nếu không có mã định danh chứng minh đó là cùng bản ghi.
- Khoảng chồng lấn được giữ nguyên; không tự hợp nhất hay coi là lỗi chặn.
- Không dùng số dòng Excel, tên file hoặc thứ tự import làm khóa.

Ngày trong khóa dùng `yyyy-MM-dd`. Ngày tương đương sau chuẩn hóa múi giờ phải sinh cùng khóa. Import lại cùng dữ liệu, kể cả đổi thứ tự dòng, không tạo trùng.

## 5. Quy tắc Excel cập nhật ngày

| Tình huống | Hành vi |
| --- | --- |
| Có PO, xác định đúng liên kết PO–Device, Excel có ngày khác | Cập nhật trường ngày đó theo Excel |
| Có PO, Excel để trống ngày | Giữ ngày đang có trên liên kết |
| Chưa có PO, cặp ngày đã tồn tại | Không tạo trùng, không sửa khoảng khác |
| Chưa có PO, cặp ngày chưa tồn tại | Tạo khoảng lịch sử riêng |
| Ngày tương đương sau chuẩn hóa | Không ghi thay đổi chỉ do cách biểu diễn |

Không có PO hoặc mã định danh bản ghi thì ngày khác không đủ chứng minh người dùng muốn sửa khoảng cũ. Import phải giữ khoảng cũ và thêm khoảng mới. Preview phải nói rõ kết quả này.

Sửa hoặc xóa một khoảng lịch sử đã nhập phải nhắm đến Item ID cụ thể bằng thao tác riêng có xác nhận; không suy diễn từ file thiếu dòng hay thay đổi ngày. Spec này không yêu cầu tạo thêm màn hình chỉnh sửa lịch sử để hoàn thành import.

## 6. Bổ sung PO sau này

PO không phải thông tin bắt buộc phải bổ sung cho dữ liệu cũ.

Nếu file sau có PO, tạo/tìm liên kết PO–Device theo khóa có PO. Không tự chuyển, xóa hay gộp các khoảng chưa có PO dựa trên ngày trùng hoặc gần giống. Preview thông báo nếu tồn tại khoảng chưa có PO cùng Project–Device để tránh hiểu rằng lịch sử đã được chuyển đổi.

Khi nghiệp vụ cần gắn một khoảng lịch sử cụ thể vào PO, thao tác phải chọn rõ bản ghi nguồn, kiểm tra liên kết đích và giữ dấu vết thay đổi. Không tự thực hiện trong import thông thường.

## 7. Validation và luồng import

1. Chuẩn hóa Project, PO, serial và ngày bằng quy tắc ngày hiện hành.
2. Kiểm tra trường cấp Project và PO theo phạm vi tương ứng.
3. Resolve Device theo serial; không gom ngày hỗ trợ thành một bộ ngày chuẩn toàn cục của serial.
4. Tạo kế hoạch liên kết có PO hoặc khoảng lịch sử theo mục 4.
5. Preview trước khi ghi, sau đó upsert với concurrency giới hạn và chống race theo khóa.
6. Ghi kết quả theo từng bản ghi; import lại sau lỗi giữa chừng phải an toàn, không nhân bản các mục đã thành công.

Không giữ nhóm chỉ vì cùng serial có ngày khác ở các Project/PO khác nhau hoặc có nhiều khoảng không PO. Không ép người dùng sửa lịch sử về một khoảng duy nhất.

Ngày không hợp lệ hoặc ngày bắt đầu lớn hơn ngày kết thúc khi cả hai có giá trị vẫn là lỗi dữ liệu. Ngày trống, ngày quá khứ, PO trống hoặc khoảng chồng lấn không tự tạo lỗi chặn. Các lỗi thực khác như Project không thống nhất, PO sai Project, thiếu định danh thiết bị hợp lệ vẫn theo validation hiện hành. Giữ nhóm vì validation không đồng nghĩa SharePoint cung cấp giao dịch rollback toàn Project.

## 8. Preview, báo cáo và màn hình Project

Hiển thị Project, PO hoặc `Không có PO — dữ liệu lịch sử`, serial, ngày PO và ngày hỗ trợ thiết bị ở các cột phân biệt rõ.

Kết quả dự kiến tối thiểu:

- Tạo liên kết PO–thiết bị.
- Cập nhật ngày hỗ trợ theo Excel.
- Thêm khoảng hỗ trợ lịch sử không có PO.
- Khoảng hỗ trợ đã tồn tại.
- Thiếu thông tin ngày hỗ trợ.
- Xung đột trong cùng PO–thiết bị hoặc lỗi dữ liệu cụ thể.

Báo cáo không đưa nhiều khoảng lịch sử hợp lệ vào `Cần xử lý`, không yêu cầu tìm lại PO. Nếu có xung đột thật, báo cáo phải hiện tất cả dòng và giá trị đối chiếu, không chỉ một phía.

Tổng hợp phân biệt số thiết bị duy nhất với số liên kết/khoảng hỗ trợ; một thiết bị có nhiều khoảng không được tính thành nhiều thiết bị mới. Màn hình Project hiển thị được toàn bộ khoảng, không tự chọn ngày sớm nhất, muộn nhất hoặc bản ghi đầu tiên đại diện cho tất cả.

Các màn hình thay đổi giữ React 17, Fluent UI v8, trạng thái loading/error/empty và kiểm tra mobile/tablet/desktop.

## 9. Nguồn chuẩn và tương thích

Sau triển khai, ngày hỗ trợ theo ngữ cảnh Project/PO lấy từ bảng liên kết. `TSS_Devices.SupportStartAt/SupportEndAt` giữ để tương thích, không còn là đích ghi ngày hỗ trợ của import mới và không tự tổng hợp từ nhiều khoảng.

Reader mới chỉ fallback về ngày Device khi chưa có dữ liệu liên kết cho ngữ cảnh đang xem; phải ghi rõ đó là dữ liệu cũ chưa phân bổ. Khi đã có liên kết nhưng ngày trống, không tự lấp bằng ngày Device.

Trước triển khai production phải rà soát các nơi đọc ngày hỗ trợ, đặc biệt kiểm tra điều kiện nhận hỗ trợ. Consumer cần ngày chính xác phải nhận ngữ cảnh Project/PO và xử lý nhiều khoảng; không được âm thầm lấy bản ghi đầu tiên. Phần chưa chuyển đổi phải được ghi nhận rõ và không được tuyên bố đã dùng nguồn chuẩn mới.

## 10. Migration và triển khai

Chuẩn bị script console với site đích hiển thị rõ, cho phép TestSite và `ho-tro-ky-thuat`, mặc định dry-run.

1. Xuất snapshot các bản ghi và cấu hình field bị tác động để đối soát/khôi phục.
2. Preflight kiểm tra schema thực tế, liên kết mồ côi, PO thuộc Project, khóa trùng và dữ liệu hiện có; báo lỗi trước khi ghi.
3. Thêm `ProjectId` và hai field ngày dưới dạng không bắt buộc; cho phép `ProjectPOId` trống.
4. Backfill Project của liên kết có PO từ đúng PO. Không thay Item ID hoặc khóa liên kết có PO đang hợp lệ.
5. Không sao chép ngày toàn cục của Device sang tất cả các liên kết; chỉ import Excel hoặc nguồn đã xác minh mới điền ngày theo ngữ cảnh.
6. Xác minh mọi liên kết có Project hợp lệ rồi mới bật required cho `ProjectId`; giữ unique/index cho khóa.
7. Triển khai writer và reader tương thích schema mới; import và đối soát trên TestSite trước production.

Script chạy lại không nhân bản dữ liệu. Truy vấn dùng phân trang giới hạn, index phù hợp và lookup một cấp; khi cần Project của PO thì đọc PO riêng rồi join, tránh nested expand đã gây lỗi 400. Lỗi sau một phần apply phải báo rõ bước hoàn tất và cách chạy tiếp.

Khôi phục phải dựa trên snapshot và nhật ký thao tác, không xóa rộng dữ liệu mới để quay về schema cũ. Không hạ về writer cũ không hiểu PO trống sau khi đã nhập khoảng lịch sử.

## 11. Tiêu chí nghiệm thu

| Ca kiểm tra | Kết quả bắt buộc |
| --- | --- |
| Một Project, hai PO khác ngày dịch vụ | Giữ riêng ngày từng PO |
| Cùng serial ở hai Project khác ngày hỗ trợ | Lưu đúng hai ngữ cảnh, không ghi đè lẫn nhau |
| Cùng Project–Device ở hai PO | Hai liên kết, ngày độc lập |
| Cùng Project–Device không PO có hai khoảng | Hai bản ghi lịch sử, không chặn nhập |
| Khoảng trùng hoặc file đổi thứ tự dòng | Không tạo bản ghi trùng |
| Import cùng file hai lần hoặc chạy lại sau lỗi | Tổng bản ghi không tăng ngoài dữ liệu mới thực sự |
| PO xác định, Excel sửa ngày | Chỉ liên kết đúng PO–Device được cập nhật |
| PO xác định, Excel trống ngày | Giữ ngày hiện có |
| Không PO, Excel thay đổi khoảng ngày | Tạo khoảng mới, giữ khoảng cũ và hiển thị rõ trong preview |
| Ngày trống, thiếu một đầu, chồng lấn, đã hết hạn | Lưu được theo đúng quy tắc, không ép thống nhất lịch sử |
| Ngày sai định dạng hoặc bắt đầu sau kết thúc | Báo lỗi có dòng và giá trị cụ thể |
| Cùng PO–Device có ngày mâu thuẫn trong một file | Không cập nhật theo thứ tự dòng |
| Bổ sung PO vào file sau | Không tự chuyển/xóa khoảng lịch sử |
| Migration chạy lại | Không mất liên kết, không đổi nhầm Project, không nhân bản |
| Reader có nhiều khoảng | Hiển thị đúng ngữ cảnh và không chọn tùy tiện một ngày toàn cục |

Đối soát file thực tế phải xác minh 3.298 dòng từng bị báo khác ngày được phân loại lại theo ngữ cảnh; không mặc định mọi dòng đều đủ điều kiện nếu vẫn còn lỗi độc lập. Ba thiết bị `TUEPCTS21010` phải được xử lý theo việc có/không có PO của dòng thực tế, không tiếp tục hứa ghi đè toàn cục trên Device.

Hoàn thành triển khai khi test nghiệp vụ/repository/UI liên quan, type-check, build và đối soát TestSite đạt; ghi rõ kết quả migration/import thực tế trước khi xác nhận production hoàn tất.

## 12. Tham chiếu

- [Spec giai đoạn 1](../../../.docs/superpowers/specs/2026-09-21-project-po-device-import-design.md).
- [Hành vi import hiện tại](../../../.docs/knowledge/features/project-data-import-behavior.md) — cần cập nhật khi triển khai spec này.
- Nguồn nghiệp vụ: các quyết định trong cuộc trao đổi ngày 21/09/2026; `Only-Project-DB 4.xlsx` và báo cáo `doi-soat-thiet-bi-20260921-135631.xlsx` đã được đối chiếu ở các lượt trước.
