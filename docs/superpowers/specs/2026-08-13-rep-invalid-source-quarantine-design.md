# REP Invalid Source Quarantine Design

> **Date:** 2026-08-13
> **Design status:** Approved
> **Execution status:** No implementation has started
> **Module:** REP — Dashboard và Báo cáo

## 1. Mục tiêu

REP phải tiếp tục hiển thị báo cáo khi chỉ có một số ít ticket chứa dữ liệu nguồn
không hợp lệ. Hệ thống loại toàn bộ ticket lỗi cùng các quan hệ của ticket đó,
tính báo cáo từ phần dữ liệu hợp lệ và thông báo rõ rằng kết quả không đầy đủ.

Cơ chế áp dụng thống nhất cho production, staging, QA và dữ liệu seed.

Hệ thống vẫn dừng báo cáo khi:

- số ticket lỗi vượt ngưỡng chất lượng đã duyệt;
- không thể xác định ticket chủ để quarantine an toàn;
- xảy ra lỗi hạ tầng, phân quyền, cấu hình, timeout hoặc lỗi chương trình không
  thuộc nhóm validation dữ liệu cấp record.

## 2. Bối cảnh và nguyên nhân

`ReportSharePointMapper.mapTicket()` hiện yêu cầu các trường nghiệp vụ như
`TicketCode`. `SharePointReportRepository.readPages()` ánh xạ một trang bằng
`page.items.map(map)`, nên một row lỗi làm Promise của cả trang bị reject.

`SharePointReportRepository` đồng thời là nguồn dữ liệu cho:

- KPI và thao tác tính lại Dashboard;
- drill-down và SLA Risk;
- Workload;
- báo cáo Khách hàng/Dự án;
- SLA Timeline;
- các luồng export liên quan.

Vì các vùng trên cùng đọc lại nguồn REP, một ticket lỗi có thể khiến nhiều vùng
UI chuyển sang lỗi độc lập. Trường hợp thực tế đã quan sát là item `953` của
`TSS_Tickets` có `TicketCode: null`, `TicketType: null` và trạng thái nghiệp vụ
không nhất quán với các mốc thời gian.

Seeder REP hiện cũng chỉ cảnh báo operation lỗi trong `$batch`, tiếp tục các bước
sau và cuối cùng có thể in thông báo hoàn tất. Điều này làm dữ liệu QA sau seed
không đáng tin cậy.

## 3. Quyết định thiết kế

### 3.1. Phương án được chọn

Áp dụng **quarantine có kiểm soát tại biên Repository**, với mapper nghiêm ngặt,
lỗi validation có kiểu rõ ràng, policy ngưỡng chất lượng và metadata chất lượng
dữ liệu truyền đến các consumer.

Không chọn các phương án sau:

- Catch mọi lỗi trong `Array.map()` rồi bỏ row, vì có thể nuốt lỗi lập trình hoặc
  tạo dữ liệu quan hệ mồ côi.
- Refactor toàn bộ REP sang một source snapshot dùng chung cho mọi widget trong
  cùng một lượt render, vì phạm vi lớn hơn mục tiêu sửa lỗi hiện tại.

### 3.2. Nguyên tắc

- Mapper tiếp tục validate nghiêm ngặt; không thay giá trị bắt buộc bằng fallback
  giả như `UNKNOWN` nếu fallback đó làm thay đổi ý nghĩa nghiệp vụ.
- Chỉ lỗi validation dữ liệu cấp record được xét để quarantine.
- Chỉ quarantine khi có thể xác định chắc chắn Ticket ID chủ.
- Khi quarantine một ticket, mọi dữ liệu REP phụ thuộc ticket đó phải bị loại.
- Lỗi không được nhận diện bằng việc so khớp chuỗi message.
- Kết quả partial phải hiển thị cảnh báo; không được âm thầm tạo cảm giác báo cáo
  đầy đủ.
- Lỗi hệ thống vẫn fail-fast.

## 4. Phân loại lỗi

### 4.1. Lỗi được phép quarantine

Một lỗi được phép quarantine khi đáp ứng cả hai điều kiện:

1. lỗi là validation dữ liệu nguồn có kiểu xác định;
2. row có Item ID hợp lệ và xác định được Ticket ID chủ.

Các nhóm lý do an toàn được ghi nhận bằng mã, không bằng nội dung tự do:

- `REQUIRED_FIELD_MISSING`;
- `INVALID_FIELD_TYPE`;
- `UNSUPPORTED_CHOICE`;
- `INVALID_DATE`;
- `INVALID_LOOKUP`;
- `DUPLICATE_RELATION`.

Ví dụ:

- ticket thiếu `TicketCode` hoặc `TicketType`;
- TicketSLA có `SlaStatus` ngoài tập Choice hỗ trợ nhưng vẫn có Ticket ID;
- Activity có JSON trạng thái hoặc DateTime sai nhưng vẫn có Ticket ID;
- một ticket có nhiều TicketSLA trong trường hợp contract yêu cầu duy nhất.

### 4.2. Lỗi bắt buộc fail-fast

Các lỗi sau không được chuyển thành quarantine:

- SharePoint HTTP `401`, `403`, `429`, `500` hoặc lỗi transport;
- request abort;
- timeout hoặc vượt work budget;
- OData query, schema hoặc internal field name sai;
- cấu hình REP không hợp lệ;
- lỗi RBAC hoặc Data Scope;
- repeated/invalid pagination continuation;
- exception không phải lỗi validation đã khai báo;
- row thiếu Item ID hoặc record quan hệ không xác định được Ticket ID chủ.

Record quan hệ không xác định được ticket chủ phải fail-closed vì hệ thống không
thể loại trọn vẹn dữ liệu liên quan và không thể bảo đảm KPI còn đúng.

## 5. Mô hình lỗi và metadata chất lượng

### 5.1. Lỗi validation có kiểu

Tạo một lỗi chuyên biệt cho dữ liệu REP, ví dụ
`ReportSourceRowValidationError`, chứa metadata kỹ thuật tối thiểu:

- list code an toàn;
- Item ID;
- Ticket ID chủ;
- field code;
- reason code.

Lỗi không chứa nguyên payload SharePoint, tên người dùng, email, nội dung ticket
hoặc dữ liệu nhạy cảm khác.

### 5.2. Metadata chất lượng

Các kết quả đọc REP có metadata `dataQuality` độc lập với lifecycle loading:

```text
status: complete | partial | notEvaluated
candidateTicketCount: number
excludedTicketCount: number
reasonCounts: map từ reason code an toàn sang số lần xuất hiện
```

`partial` là trạng thái chất lượng của một kết quả `ready`, không thay thế trạng
thái lifecycle `ready`. Cách tách này cho phép UI vừa hiển thị dữ liệu vừa cảnh
báo chất lượng mà không làm phức tạp loading/error flow hiện tại.

Danh sách Ticket ID mẫu chỉ tồn tại trong collector của lượt đọc và log quản
trị; không được lưu vào summary cache hoặc trả ra UI.

## 6. Luồng quarantine

### 6.1. Ticket nguồn

Trong mỗi lần đọc:

1. Thu thập tập Ticket ID ứng viên duy nhất trước khi tổng hợp.
2. Mapper xử lý từng row độc lập.
3. Nếu mapper phát sinh lỗi validation có Ticket ID hợp lệ, thêm Ticket ID vào
   tập quarantine và ghi reason.
4. Nếu lỗi không đủ điều kiện quarantine, rethrow để fail-fast.
5. Sau khi hoàn thành các nguồn liên quan, lọc lại dữ liệu bằng tập Ticket ID
   quarantine cuối cùng.

Một ticket có nhiều lỗi chỉ xuất hiện một lần trong `excludedTicketCount`.
`reasonCounts` vẫn có thể ghi nhận nhiều lý do để hỗ trợ chẩn đoán.

### 6.2. Dữ liệu quan hệ

Nếu TicketSLA, SLA Event, Activity, Worklog hoặc row chi tiết khác bị lỗi và có
Ticket ID chủ hợp lệ:

- thêm Ticket ID chủ vào cùng tập quarantine;
- loại ticket khỏi tập nguồn;
- loại mọi TicketSLA, SLA Event, Activity, Worklog và row chi tiết có cùng
  Ticket ID;
- không để record mồ côi tham gia policy, reconstructor, KPI, widget hoặc export.

Các repository/detail reader phải trả đủ thông tin nội bộ để service hợp nhất tập
quarantine trước khi tính toán. Threshold là business rule nên được đặt trong
policy của feature REP, không nhúng rải rác vào React component hoặc mapper.

### 6.3. Tính ngưỡng

Ngưỡng dùng số **Ticket ID duy nhất** bị quarantine:

```text
absoluteExceeded = excludedTicketCount > 50
ratioExceeded = candidateTicketCount > 0
  && excludedTicketCount / candidateTicketCount > 0.01

thresholdExceeded = absoluteExceeded || ratioExceeded
```

Ý nghĩa biên:

- đúng `50` ticket lỗi vẫn được phép chạy nếu không vượt `1%`;
- `51` ticket lỗi luôn dừng;
- đúng `1%` vẫn được phép chạy;
- `1/99` ticket lỗi dừng vì vượt `1%`;
- `1/100` ticket lỗi được phép chạy dạng partial.

`candidateTicketCount` là số Ticket ID ứng viên duy nhất trước khi quarantine,
bao gồm cả ticket hợp lệ và ticket bị loại. Có thể dừng sớm khi tập quarantine
đạt `51`, vì ngưỡng tuyệt đối chắc chắn đã bị vượt.

Khi vượt ngưỡng, phát sinh mã lỗi an toàn
`REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED`; không tạo kết quả partial.

## 7. Dashboard, widget và cache

### 7.1. Dashboard và KPI

Khi dữ liệu trong ngưỡng:

- KPI được tính từ các ticket hợp lệ;
- kết quả vẫn có lifecycle `ready`;
- `dataQuality.status` là `partial` nếu có ticket bị loại;
- Dashboard hiển thị `MessageBar` cảnh báo, có icon và nội dung bằng chữ.

Nội dung chuẩn:

> Báo cáo đang hiển thị dữ liệu một phần. Đã loại N phiếu có dữ liệu không hợp lệ.

Không hiển thị Item ID, field code hoặc stack trace cho người dùng cuối.

Khi vượt ngưỡng:

- không commit cache ở trạng thái `Ready`;
- nếu có cache thành công trước đó, Dashboard giữ kết quả cũ ở trạng thái
  `stale` và hiển thị cảnh báo phù hợp;
- nếu chưa có cache thành công, Dashboard hiển thị error và nút thử lại.

### 7.2. Phase 2

SLA Risk, Workload, Khách hàng/Dự án, SLA Timeline và drill-down dùng cùng policy
quarantine. Mỗi state `ready` mang `dataQuality` của chính lần đọc đó.

Tạo một component cảnh báo dùng chung trong `src/features/reporting/components`;
không tạo bản tương đương trong `src/core` và không sửa `src/core`. Widget hiển
thị cảnh báo compact khi dữ liệu của widget là partial và vẫn hiển thị bảng/biểu
đồ từ dữ liệu hợp lệ.

Các lượt đọc độc lập có thể quan sát dữ liệu SharePoint ở thời điểm hơi khác
nhau. Yêu cầu nhất quán ở đây là cùng policy, cùng công thức và cùng cách hiển
thị; không tuyên bố các request độc lập là một snapshot transaction.

### 7.3. Cache

`IReportResult` bổ sung `dataQuality`. `ReportSummarySerializer` đọc/ghi metadata
này và vẫn chấp nhận cache cũ không có trường tương ứng bằng giá trị
`notEvaluated`.

Cache key algorithm version tăng từ `1` lên `2` để kết quả trước quarantine
không bị dùng như kết quả đã đánh giá chất lượng. Summary envelope tiếp tục dùng
schema version hiện tại nếu trường mới được triển khai backward-compatible;
không đổi schema chỉ để thêm optional metadata.

Cache không lưu sample Ticket ID hay chi tiết row lỗi.

## 8. Export

Export dùng cùng dữ liệu đã quarantine và không được tự đọc theo một policy khác.

Khi dữ liệu partial:

- XLSX thêm ghi chú metadata về số ticket đã bị loại;
- print/PDF preview hiển thị cùng cảnh báo chất lượng;
- số liệu export phải khớp với dataset hợp lệ được hiển thị bởi consumer tương
  ứng;
- không đưa Item ID hoặc reason kỹ thuật vào file người dùng.

Nếu vượt ngưỡng hoặc xảy ra lỗi fail-fast, export không được sinh file partial.

## 9. Logging và quan sát vận hành

Mỗi lần đọc chỉ ghi một log tổng hợp, ví dụ tag
`TSS_REPORT_SOURCE_QUARANTINE`, gồm:

- timestamp;
- list/reason counts;
- candidate và excluded ticket counts;
- tối đa `20` Ticket ID mẫu;
- kết quả `partial` hoặc `thresholdExceeded`.

Không log full row payload. Không phát một stack trace cho từng row validation.
Lỗi fail-fast vẫn dùng luồng logging/error hiện tại để giữ khả năng chẩn đoán lỗi
hệ thống.

## 10. Seeder REP

`sendBatch()` phải trả kết quả thành công/thất bại có cấu trúc hoặc throw khi bất
kỳ operation nào thất bại. `runRepMasterSeeder()` phải:

- dừng trước các bước phụ thuộc khi batch Ticket có operation lỗi;
- không seed TicketSLA dựa trên một tập Ticket chưa hoàn chỉnh;
- không in `Master data seeding complete` khi có operation thất bại;
- ghi số operation thất bại và response status đủ để QA xử lý;
- giữ changeset độc lập nếu cần, nhưng kết quả toàn seeder vẫn là failed.

Cơ chế quarantine của runtime không được dùng để che lỗi seeder.

## 11. Phạm vi thay đổi dự kiến

Thay đổi chỉ nằm trong feature REP và script seed REP, chủ yếu ở:

- mapper và lỗi validation nguồn REP;
- repository đọc source và detail;
- policy ngưỡng chất lượng;
- source/result/service contracts;
- rebuild, cache serializer và cache interpreter;
- ViewModel/state của Dashboard và Phase 2;
- component cảnh báo REP và export metadata;
- `seed-rep-master.js`;
- test REP tương ứng.

Không thay đổi:

- `src/core`;
- RBAC hoặc Data Scope semantics;
- SharePoint schema;
- ngưỡng work budget và timeout hiện có;
- package dependency, build tool hoặc React/Fluent UI version.

## 12. Chiến lược kiểm thử

### 12.1. Mapper và policy

- Mapper tạo đúng validation error type, field code và reason code.
- Exception không thuộc validation không bị chuyển thành quarantine.
- Một ticket có nhiều lỗi chỉ tăng `excludedTicketCount` một lần.
- `reasonCounts` ghi đủ các lỗi đã gặp.
- Kiểm tra biên `1/99`, `1/100`, đúng `50` và `51`.
- Candidate count bằng `0` không chia cho `0`.

### 12.2. Repository và service

- Một ticket lỗi bị loại nhưng ticket hợp lệ vẫn được trả về.
- Tất cả TicketSLA, SLA Event, Activity, Worklog và row chi tiết của ticket lỗi
  bị loại.
- Related row lỗi có Ticket ID hợp lệ quarantine đúng ticket chủ.
- Related row không xác định được Ticket ID fail-fast.
- Duplicate relation có parent xác định được quarantine đúng ticket.
- Lỗi HTTP, transport, timeout, budget, abort, continuation và exception không
  xác định vẫn reject.
- Không trả partial data từ một page khi page sau gặp lỗi hệ thống.

### 12.3. Rebuild và cache

- Dưới ngưỡng: tính KPI, commit `Ready` và lưu `dataQuality.partial`.
- Không có lỗi: commit `dataQuality.complete`.
- Vượt ngưỡng: không commit `Ready`.
- Có cache cũ thành công: trả `stale`; không có cache cũ: trả error.
- Cache key dùng algorithm version `2`.
- Serializer đọc cache mới và cache cũ không có `dataQuality`.
- Cache không chứa sample Ticket ID.

### 12.4. UI và export

- Dashboard partial vẫn hiển thị KPI và một cảnh báo có icon/text.
- Mỗi widget partial vẫn hiển thị dữ liệu và cảnh báo compact.
- Trạng thái vượt ngưỡng có retry khi callback tồn tại.
- Không dùng màu làm tín hiệu duy nhất và focus của action vẫn hiển thị.
- Kiểm tra layout tại mobile `<= 768px`, tablet `769px–1024px` và desktop
  `>= 1025px`.
- XLSX và print/PDF có ghi chú partial; dữ liệu export không chứa ticket bị loại.
- Người dùng cuối không thấy ID hoặc lỗi kỹ thuật.

### 12.5. Seeder

- Một operation Ticket trả `4xx/5xx` làm seeder reject.
- Không gọi bước TicketSLA sau batch Ticket lỗi.
- Không in thông báo hoàn tất khi có lỗi.
- Toàn bộ operation thành công vẫn chạy đủ thống kê cuối.

## 13. Tiêu chí hoàn thành

Thiết kế được xem là triển khai đạt yêu cầu khi:

1. Một ticket lỗi như item `953` không làm các vùng REP ngừng hoạt động nếu tổng
   số ticket bị quarantine vẫn trong ngưỡng.
2. KPI, widget và export không chứa ticket lỗi hoặc dữ liệu quan hệ của ticket
   đó.
3. UI nói rõ kết quả đang thiếu dữ liệu và số ticket đã bị loại.
4. Đúng `1%` hoặc đúng `50` được phép chạy; vượt một trong hai ngưỡng thì dừng.
5. Lỗi hệ thống và record không xác định được ticket chủ vẫn fail-fast.
6. Cache partial có metadata chất lượng và cache cũ không làm hỏng UI.
7. Seeder không báo hoàn tất giả khi batch có operation lỗi.
8. Test REP liên quan và kiểm tra responsive ba breakpoint đều đạt.

## 14. Rủi ro còn lại

- Các widget đọc độc lập không tạo snapshot transaction; dữ liệu thay đổi giữa
  các request có thể làm số lượng quarantine khác nhau trong thời gian ngắn.
- Với tập dưới `100` ticket, chỉ một ticket lỗi đã vượt `1%` và báo cáo sẽ dừng.
  Đây là hệ quả chủ ý của ngưỡng đã duyệt.
- Quarantine giữ UI hoạt động nhưng không thay thế việc sửa dữ liệu SharePoint.
  Log quản trị vẫn phải được theo dõi và các record lỗi phải được khắc phục.
- GitNexus index được quan sát là chậm ba commit và lần cập nhật tự động không
  hoàn tất; phạm vi trên đã được đối chiếu trực tiếp với mã nguồn hiện tại, nhưng
  impact graph chỉ được xem là lower bound.
