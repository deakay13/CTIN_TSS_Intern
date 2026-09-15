# Thiết kế lưu bằng chứng kiểm toán cho nhập dữ liệu dự án

## Mục tiêu

Mọi lần nhập dữ liệu dự án phải lưu được đầy đủ bằng chứng kiểm toán gồm tập tin nguồn nguyên bản, dữ liệu đã chuẩn hóa và kế hoạch nhập, cùng kết quả thực tế theo từng dòng. Trước khi bất kỳ dữ liệu nghiệp vụ nào được ghi vào Customer, Vendor, PO, Device hoặc Project, hệ thống phải lưu và xác nhận thành công phần bằng chứng chuẩn bị.

Phase 1 chỉ sử dụng SPFx và SharePoint Online. Không bổ sung Azure Function, Power Automate hoặc dịch vụ máy chủ mới. Thiết kế chấp nhận giới hạn đã được người dùng phê duyệt: sau khi import đã bắt đầu, lỗi trình duyệt hoặc mất kết nối có thể để lại dữ liệu nghiệp vụ đã ghi nhưng chưa có kết quả audit cuối cùng. Phần nguồn và kế hoạch của batch vẫn phải tồn tại để phục vụ điều tra và đối soát.

## Quyết định đã chốt

- Nếu không lưu được bằng chứng chuẩn bị, import dừng trước mọi lệnh ghi dữ liệu nghiệp vụ.
- Bằng chứng của một batch gồm đủ ba nhóm: tập tin Excel/CSV nguyên bản; snapshot dữ liệu chuẩn hóa và kế hoạch nhập; kết quả thực tế theo từng dòng, gồm thành công, bỏ qua, lỗi và xung đột.
- Artifact audit không được ghi đè. Người nhập không có thao tác sửa hoặc xóa qua ứng dụng; nhóm kiểm toán có quyền đọc.
- Dùng Document Library riêng thay cho việc tiếp tục lưu snapshot lớn trong attachment của `TSS_ImportBatches`.
- Dùng upload theo chunk tuần tự cho artifact lớn hơn 10 MB, có retry giới hạn. Microsoft khuyến nghị chunk upload cho file trên 10 MB trong SharePoint Online và không upload các chunk song song.
- Azure Function là phương án tăng cường về sau, không thuộc Phase 1.
- Import hiện tại không trở thành transaction all-or-nothing xuyên nhiều SharePoint list. Các dòng đã ghi không tự rollback khi một dòng khác hoặc bước finalize audit bị lỗi.
- Batch chỉ được mang trạng thái `Completed` hoặc `PartiallyFailed` sau khi result artifacts và result manifest đã lưu thành công. Batch thiếu kết quả audit cuối cùng luôn là `Running` hoặc `Interrupted`, không được coi là batch kiểm toán hoàn tất.

## Phạm vi

### Trong phạm vi

- Thêm Document Library dành riêng cho artifact audit của tính năng nhập dự án.
- Mở rộng metadata và trạng thái của `TSS_ImportBatches` để liên kết batch với thư mục artifact.
- Chuẩn bị audit trước khi gọi luồng ghi dữ liệu hiện tại.
- Lưu kết quả import và manifest hoàn tất sau khi xử lý.
- Đọc và hiển thị trạng thái đầy đủ/chưa hoàn tất của lịch sử mới, đồng thời giữ tương thích lịch sử cũ.
- Thêm retry có giới hạn, checksum, tên batch chống trùng và thông báo lỗi phân biệt lỗi import với lỗi audit.
- Bổ sung cấu hình tên library đồng bộ giữa `.env` và `.env.staging`; không sửa trực tiếp `src/config/EnvConfig.ts`.
- Bổ sung kiểm thử unit/component cho workflow, repository, serializer và ba breakpoint UI hiện hành.

### Ngoài phạm vi

- Azure Function, Power Automate, hàng đợi hoặc worker chạy nền.
- Transaction tuyệt đối xuyên `TSS_Customers`, `TSS_Vendor`, `TSS_ProjectPOs`, `TSS_Devices`, `TSS_Projects`, batch list và document library.
- Tự động rollback dữ liệu nghiệp vụ đã ghi.
- Tự tạo hoặc tự cấu hình Microsoft Purview retention policy bằng SPFx.
- Di chuyển các attachment lịch sử cũ sang document library.
- Refactor tổng quát framework import hoặc thay đổi luồng nghiệp vụ đồng bộ Customer/Vendor/PO/Device/Project.

## SharePoint storage

### Document Library

Tạo Document Library `TSS_ImportAuditArtifacts` ở site đích của từng môi trường. Library bật versioning, không cho anonymous/external sharing và dùng quyền ở cấp library thay vì tạo unique permission cho từng folder. Tên library được cấu hình qua biến `TSS_IMPORT_AUDIT_LIBRARY_TITLE` và biến này phải có mặt trong cả `.env` lẫn `.env.staging`.

Mỗi batch có một folder riêng theo batch code không trùng:

```text
TSS_ImportAuditArtifacts/
  <batch-code>/
    source/
      <original-file-name>
    prepared/
      plan-v1.json
      prepared-manifest-v1.json
    result/
      result-v1.json
      issues.csv                  # chỉ có khi tồn tại lỗi hoặc xung đột
      result-manifest-v1.json
```

Mọi thao tác tạo file dùng `overwrite=false`. Tên file nguồn được làm sạch ký tự không hợp lệ nhưng tên gốc vẫn được ghi trong manifest. Folder và file đã tạo không được đổi tên hoặc thay nội dung bởi ứng dụng.

### `TSS_ImportBatches`

Giữ các cột hiện có để phục vụ danh sách lịch sử: `Title`, `FileName`, `ImportedAt`, thông tin người nhập, các bộ đếm, `Status` và `ErrorSummary`.

Bổ sung các cột optional để không phá dữ liệu cũ:

- `AuditVersion` kiểu Number, giá trị `2` cho storage mới; lịch sử attachment hiện tại được hiểu là version 1.
- `AuditFolderUrl` kiểu Text, lưu server-relative URL của folder batch.
- `PreparedManifestHash` kiểu Text, lưu SHA-256 của `prepared-manifest-v1.json`.
- `ResultManifestHash` kiểu Text, lưu SHA-256 của `result-manifest-v1.json` khi finalize thành công.

Mở rộng choice `Status` từ `Completed`, `PartiallyFailed`, `Failed` thêm `Preparing`, `Ready`, `Running` và `Interrupted`.

`Title` dùng batch code dạng `IMP-yyyyMMdd-HHmmss-<short-guid>`. Phần GUID loại bỏ khả năng va chạm của mã chỉ chính xác đến giây trong implementation hiện tại.

### Quyền và bất biến

- Nhóm thực thi import có quyền cần thiết để tạo batch, folder và upload file, nhưng ứng dụng không cung cấp chức năng duyệt, sửa, ghi đè hoặc xóa artifact.
- Capability mới `mdm.import.audit.read` điều khiển việc xem tab lịch sử chi tiết và link tải artifact. Nhóm kiểm toán được gán capability này cùng quyền đọc `TSS_ImportBatches` và `TSS_ImportAuditArtifacts`.
- Quyền xóa được loại khỏi permission level nghiệp vụ khi cấu hình SharePoint cho phép.
- Bất biến ở mức quản trị viên hoặc yêu cầu lưu giữ pháp lý phải được thực thi bằng Microsoft Purview retention label/policy do quản trị Microsoft 365 cấu hình. `overwrite=false` và ẩn thao tác UI không thay thế retention policy.

Phase 1 không thể bảo đảm tuyệt đối rằng người nhập không đọc được artifact bằng URL trực tiếp. SPFx gọi SharePoint bằng quyền của người dùng hiện tại, trong khi quyền SharePoint `Add Items` phụ thuộc vào `View Items`; người có quyền upload vì vậy cũng có quyền đọc ở tầng SharePoint. UI vẫn không hiển thị lịch sử chi tiết nếu thiếu `mdm.import.audit.read`, nhưng đây không phải ranh giới bảo mật đủ mạnh trước REST trực tiếp. Muốn tách tuyệt đối “người nhập chỉ ghi, kiểm toán viên mới đọc” cần app-only/backend identity hoặc automation đổi quyền sau upload, đều nằm ngoài Phase 1. Người dùng đã chấp nhận giới hạn này cho Phase 1 ngày 2026-09-14 vì hiện chưa có dịch vụ máy chủ riêng.

Nguồn quyền SharePoint chính thức: https://learn.microsoft.com/sharepoint/understanding-permission-levels#permissions-and-dependent-permissions

## Nội dung artifact

### File nguồn

Lưu nguyên byte của file người dùng chọn trước khi parser hoặc mapper thay đổi dữ liệu. Manifest ghi tên gốc, MIME type, dung lượng byte và SHA-256 của nội dung.

### `plan-v1.json`

Snapshot chuẩn bị có cấu trúc versioned và chứa:

- batch code, tên file, thời điểm chuẩn bị và danh tính người nhập;
- schema/version của parser;
- column mapping;
- toàn bộ record đã chuẩn hóa cùng `sourceRow`;
- lỗi validation và kết quả đối soát;
- các dòng đủ điều kiện nhập và dòng bị tạm giữ cùng lý do;
- số lượng tổng, đủ điều kiện và tạm giữ.

Snapshot không chứa token, cookie, access token hoặc thông tin xác thực. Dữ liệu được serialize theo thứ tự field ổn định để checksum và test có tính xác định.

### `prepared-manifest-v1.json`

Manifest chuẩn bị liệt kê đường dẫn, loại artifact, số byte và SHA-256 của file nguồn cùng `plan-v1.json`. File này là bằng chứng rằng input và kế hoạch đã được lưu trước khi ghi dữ liệu nghiệp vụ.

### `result-v1.json`

Kết quả chứa một outcome cho từng dòng đủ điều kiện: `sourceRow`, trạng thái thành công/bỏ qua/thất bại, lỗi và xung đột. Kết quả cũng chứa tổng số dòng, số dòng đã nhập, bỏ qua, lỗi, xung đột, thời điểm bắt đầu/kết thúc và trạng thái chung.

### `issues.csv`

Giữ báo cáo CSV lỗi/xung đột hiện có để người dùng và kiểm toán viên tải nhanh. JSON là nguồn dữ liệu chuẩn; CSV chỉ là định dạng tiện dụng.

### `result-manifest-v1.json`

Manifest kết quả liệt kê checksum của `result-v1.json`, `issues.csv` nếu có, đồng thời tham chiếu SHA-256 của prepared manifest. Manifest được tạo cuối cùng và không ghi đè.

## Kiến trúc code

Luồng trách nhiệm tiếp tục tuân theo `Page/Component → ViewModel → Service → Repository`.

### `ProjectImportExecutionService`

Thêm service điều phối use case hoàn chỉnh để ViewModel không tự quyết định thứ tự audit và ghi nghiệp vụ. Service nhận dữ liệu đã preview, audit service và `ProjectDataImportService`, sau đó thực hiện:

1. chuẩn bị audit;
2. chỉ khi chuẩn bị thành công mới chuyển batch sang `Running` và gọi import service;
3. finalize audit bằng kết quả thực tế;
4. trả về kết quả nghiệp vụ và trạng thái audit cho ViewModel.

`ProjectDataImportService` tiếp tục chỉ xử lý các record đủ điều kiện và không biết chi tiết SharePoint document library.

Contract `IProjectDataImportResult` được mở rộng bằng danh sách outcome bắt buộc theo từng `sourceRow`, thay vì chỉ có các bộ đếm tổng. Mỗi outcome có trạng thái `imported`, `skipped` hoặc `failed` và tham chiếu các lỗi/xung đột tương ứng. Các trường tổng hiện có vẫn được giữ để tương thích UI và lịch sử. GitNexus đánh giá interface này có phạm vi ảnh hưởng mức medium vì được import trực tiếp bởi ViewModel, snapshot, dependency contract, composition và nhiều test fixture; kế hoạch triển khai phải cập nhật toàn bộ consumer trực tiếp thay vì thêm fallback optional làm suy yếu bằng chứng audit.

### `ProjectImportAuditService`

Service này xây dựng artifact versioned, checksum và state transition của batch. Nó không xây URL REST hoặc payload SharePoint. Hai operation công khai chính:

- `prepare(input)`: tạo batch code, snapshot/manifest, gọi repository lưu đủ source và prepared artifacts, rồi trả audit handle ở trạng thái `Ready`.
- `finalize(handle, result)`: tạo result artifacts, lưu chúng và chuyển batch sang trạng thái kết thúc.

State transition hợp lệ:

```text
Preparing -> Ready -> Running -> Completed
                              -> PartiallyFailed
                              -> Interrupted
Preparing -> Failed
Ready     -> Failed
```

Không cho chuyển từ trạng thái kết thúc quay lại `Running` và không ghi đè artifact đã tồn tại.

### `SharePointProjectImportAuditRepository`

Repository mới là persistence boundary cho document library và batch metadata. Repository chịu trách nhiệm:

- tạo folder batch;
- upload file thường hoặc upload chunk tuần tự;
- escape list/library/folder/file names;
- kiểm tra mọi HTTP response và chuẩn hóa lỗi có ngữ cảnh;
- tạo/cập nhật `TSS_ImportBatches` bằng đúng internal field name;
- đọc metadata artifact cho trang lịch sử.

Không đưa repository mới vào `src/core`; hiện chỉ `supportImport` có semantics này. Không sửa `src/core`.

### Serializer và hashing

Tách serializer/validator versioned khỏi repository. SHA-256 dùng Web Crypto API có sẵn trong trình duyệt; không thêm dependency. Hash được tính trên đúng byte sẽ upload, không tính trên object trước serialize.

### Composition root và ViewModel

Composition root khởi tạo repository/service mới bằng `SPHttpClient`, site URL và tên library từ cấu hình. `useProjectDataImportVM` gọi execution service, chỉ quản lý progress, kết quả và thông báo. React component không chứa URL, internal field name hoặc state-transition rule.

## Luồng xử lý

### Chuẩn bị

1. Người dùng chọn file và hoàn tất parser, validation, đối soát, lập kế hoạch như hiện tại.
2. Khi xác nhận nhập, execution service tạo batch code và batch item `Preparing`.
3. Tính SHA-256 file nguồn, serialize `plan-v1.json`, tạo prepared manifest.
4. Tạo folder batch và upload file nguồn, plan, prepared manifest với `overwrite=false`.
5. Kiểm tra response và metadata dung lượng của các file đã upload.
6. Ghi URL folder, version và prepared manifest hash vào batch; chuyển trạng thái `Ready`.
7. Chỉ sau bước 6 mới được gọi `ProjectDataImportService.importData()`.

Nếu bất kỳ bước 2–6 lỗi, service cố ghi `Failed` và `ErrorSummary`, sau đó trả lỗi chặn. Không có repository nghiệp vụ nào được gọi.

### Thực thi và hoàn tất

1. Chuyển batch từ `Ready` sang `Running`.
2. Thực thi import hiện tại và thu thập kết quả theo dòng.
3. Serialize/upload result JSON, CSV lỗi nếu có và result manifest.
4. Ghi result manifest hash cùng các bộ đếm vào batch.
5. Chuyển trạng thái cuối sang `Completed` hoặc `PartiallyFailed`.

Nếu import ném lỗi cấp batch, service vẫn cố lưu result/error đã biết và chuyển `Interrupted`. Nếu finalize audit thất bại sau khi import đã bắt đầu, service dừng, không bắt đầu batch mới trong cùng thao tác, hiển thị rõ rằng dữ liệu nghiệp vụ có thể đã được ghi và giữ batch ở `Running` hoặc `Interrupted` tùy thao tác metadata còn thực hiện được. Đây là rủi ro Phase 1 đã được chấp nhận; prepared artifacts không bị xóa.

## Upload file lớn và retry

- Artifact không quá 10 MB dùng một request upload vào document library.
- Artifact lớn hơn 10 MB dùng `StartUpload`, `ContinueUpload`, `FinishUpload` theo thứ tự, chunk mục tiêu 10 MB.
- Các chunk không upload song song.
- Mỗi request retry tối đa hai lần cho timeout, lỗi mạng và HTTP 429/503; tôn trọng `Retry-After` khi có.
- Không retry lỗi 400/401/403/404 hoặc lỗi tên/path không hợp lệ.
- Một upload dùng upload ID ổn định trong toàn bộ retry của file đó.
- Khi retry không thành công, operation dừng và giữ lỗi có batch code, artifact name và phase.

Nguồn tham chiếu chính thức:

- Microsoft, “Upload large files sample SharePoint Add-in”: https://learn.microsoft.com/sharepoint/dev/solution-guidance/upload-large-files-sample-app-for-sharepoint
- Microsoft, “SharePoint limits”: https://learn.microsoft.com/office365/servicedescriptions/sharepoint-online-service-description/sharepoint-online-limits#service-limits-for-all-plans

## UI và thông báo

Trước khi ghi dữ liệu nghiệp vụ, progress modal thêm bước “Lưu bằng chứng kiểm toán”. Nút xác nhận bị khóa khi prepare đang chạy.

Thông báo chính:

- Prepare thất bại: “Không thể lưu bằng chứng kiểm toán nên chưa có dữ liệu nào được nhập. Mã lần nhập: …”
- Import hoàn tất và audit đầy đủ: hiển thị kết quả hiện tại, không có warning.
- Import hoặc finalize bị gián đoạn: “Lần nhập bị gián đoạn. Một phần dữ liệu có thể đã được ghi; bằng chứng nguồn và kế hoạch đã được lưu. Mã lần nhập: …”

Tab lịch sử hiển thị trạng thái mới bằng text và icon, không chỉ bằng màu. Entry version 2 có link xem/tải artifact khi người dùng có quyền audit. Entry cũ tiếp tục hiển thị theo attachment hiện có. Copy “lần nhập cũ chỉ lưu thống kê” được đổi thành mô tả trung tính vì entry thiếu artifact có thể phát sinh ở nhiều thời điểm.

UI giữ loading, error với retry và empty state; các thay đổi được kiểm tra ở mobile `<= 768px`, tablet `769–1024px` và desktop `>= 1025px`.

## Tương thích và migration

- `AuditVersion` trống: lịch sử legacy; tiếp tục tìm `du-lieu-nhap-v1.json` trong attachment của list item.
- `AuditVersion = 2`: đọc artifact từ `AuditFolderUrl`; không fallback âm thầm sang attachment.
- Không di chuyển hoặc sửa artifact cũ.
- Các status cũ vẫn giữ nguyên ý nghĩa.
- Reader phải xử lý entry version 2 đang `Preparing`, `Ready`, `Running` hoặc `Interrupted` mà không giả định có result manifest.

## Bảo mật và quyền riêng tư

- Không log nội dung record, file hoặc manifest vào console; log kỹ thuật chỉ chứa batch code, phase và lỗi đã làm sạch.
- Không lưu credential, token hoặc SharePoint digest trong artifact.
- Kiểm tra quyền `mdm.import.execute` như hiện tại trước preview và trước execution.
- Link tải artifact chỉ hiển thị khi người dùng có quyền đọc audit; UI không tự quyết định quyền mà nhận capability từ ViewModel/composition contract.
- Việc ẩn link theo capability chỉ là kiểm soát UI; quyền đọc thực tế luôn do SharePoint library permission quyết định.
- Tên file/path được sanitize và URL được xây bằng server-relative path đã xác thực để tránh ghi ra ngoài library cấu hình.
- Hash dùng để phát hiện thay đổi nội dung, không thay thế chữ ký số hoặc retention policy.

## Kiểm thử

### Unit test

- Serializer tạo JSON ổn định, giữ đủ source rows, held rows, validation/comparison và result.
- Validator từ chối version, checksum, path hoặc cấu trúc không hợp lệ.
- Hash được tính trên byte UTF-8/binary thực tế.
- State policy từ chối transition không hợp lệ hoặc ghi đè batch kết thúc.
- Execution service không gọi import service khi bất kỳ bước prepare nào lỗi.
- Execution service gọi đúng thứ tự prepare → import → finalize.
- Finalize thất bại sau import trả kết quả/warning đúng và không tuyên bố rollback.

### Repository test

- Upload nhỏ dùng một request và `overwrite=false`.
- Upload lớn gọi start/continue/finish tuần tự với offset đúng.
- Retry chỉ áp dụng cho lỗi tạm thời, giữ upload ID và dừng sau giới hạn.
- Không gọi repository nghiệp vụ khi batch/folder/source/plan/manifest chưa sẵn sàng.
- Payload batch dùng đúng internal field name và status choice đã provision.
- Không chấp nhận next link hoặc folder URL ra ngoài site/library cấu hình.

### Component/ViewModel test

- Progress hiển thị bước audit prepare trước import.
- Prepare thất bại hiển thị “chưa có dữ liệu nào được nhập”.
- Finalize thất bại không dùng thông điệp “chưa nhập gì”.
- Lịch sử hiển thị legacy, complete và interrupted đúng text/icon/quyền thao tác.
- Checkpoint responsive tại 390, 900 và 1280 px.

### Verification

- Chạy targeted Jest suites cho `supportImport` bằng `--runInBand`.
- Chạy TypeScript check và `git diff --check` cho file thay đổi.
- Không chạy thử ghi trên site production. Kiểm thử tích hợp SharePoint phải dùng staging và dữ liệu batch riêng có thể nhận diện.

## Triển khai và vận hành

Thứ tự triển khai bắt buộc:

1. Provision document library và quyền ở staging.
2. Bổ sung cột/choice của `TSS_ImportBatches` ở staging.
3. Cập nhật biến môi trường staging và build generated config bằng pipeline hiện có.
4. Deploy/test Phase 1 trên staging, gồm một artifact lớn hơn 10 MB và một lỗi upload cưỡng bức.
5. Provision cấu hình tương đương ở production.
6. Cấu hình và xác minh retention label/policy cùng quyền audit ở production trước khi mở tính năng cho người dùng.
7. Deploy package SPFx sau khi schema, library, quyền và retention production đã sẵn sàng.

Nếu schema hoặc library chưa tồn tại, composition phải tạo dependency lỗi rõ ràng và trang phải chặn import; không fallback về snapshot attachment 10 MB cho batch version 2.

## Rủi ro còn lại

- Trình duyệt đóng, mất mạng hoặc token hết hạn sau khi import bắt đầu có thể để lại batch `Running` và dữ liệu nghiệp vụ đã ghi một phần. Prepared artifacts vẫn cho phép điều tra; tự động resume/finalize cần server-side worker ở phase sau.
- SharePoint không cung cấp transaction xuyên nhiều list và document library; không hứa all-or-nothing.
- `overwrite=false` và quyền UI không tạo bất biến pháp lý trước tài khoản quản trị; cần Purview retention.
- Do dependency `Add Items -> View Items` của SharePoint, Phase 1 không thực thi được write-only tuyệt đối cho người nhập; tách quyền đọc tuyệt đối cần backend/app-only identity.
- Serialize snapshot lớn và tính hash tiêu thụ bộ nhớ trình duyệt; input hiện giới hạn 50 MB nhưng JSON chuẩn hóa có thể lớn hơn file XLSX nén.
- Chunk upload làm tăng số request và thời gian xác nhận; progress phải phản ánh riêng pha audit để người dùng không đóng tab.

## Tiêu chí chấp nhận

- Khi upload bất kỳ prepared artifact nào thất bại, không có lệnh ghi Customer/Vendor/PO/Device/Project được thực hiện.
- Khi prepare thành công, source file, plan và prepared manifest tồn tại dưới batch folder với checksum được ghi nhận.
- Khi import/finalize thành công, result JSON và result manifest tồn tại, batch có trạng thái kết thúc và đủ bộ đếm.
- Artifact không bị ghi đè bởi lần chạy lại hoặc batch khác.
- Entry lịch sử legacy vẫn đọc được; entry version 2 hiển thị đúng trạng thái và quyền truy cập.
- Thông báo không nhầm lỗi audit với lỗi nhập dữ liệu và không tuyên bố rollback khi không có rollback.
- Không thêm dependency, không sửa `src/core`, không lưu secret và không ghi dữ liệu thật trong test tự động.
