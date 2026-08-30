Báo cáo anh/chị, hiện hệ thống được đề xuất bổ sung chức năng RMA để theo dõi quá trình CTIN xử lý thiết bị lỗi với vendor, bao gồm mở yêu cầu, gửi vendor, chờ xử lý, sửa chữa hoặc thay thế thiết bị và hoàn tất RMA. Mỗi RMA sẽ được liên kết với Ticket kỹ thuật, thiết bị gặp lỗi, vendor, người phụ trách và mã case do vendor cung cấp. Đây hiện là phương án dự thảo để bên nghiệp vụ xác nhận, chưa phải yêu cầu đã phê duyệt và chưa triển khai code hoặc thay đổi SharePoint.

Hướng thực hiện đề xuất là xây dựng RMA ở mức quản lý nội bộ, không thay thế hệ thống RMA của vendor và không cho vendor đăng nhập TSS trong phạm vi MVP. Khi kỹ thuật xác định thiết bị cần vendor xử lý, người dùng mở RMA từ một Ticket hiện hữu và chọn thiết bị lỗi thuộc đúng Project của Ticket. Hệ thống theo dõi các trạng thái chính gồm: đang tạo, đã gửi vendor, vendor đang xử lý, đã nhận thiết bị, đã lắp đặt và kiểm tra, hoàn tất, vendor từ chối hoặc CTIN hủy RMA. Đề xuất mỗi thiết bị chỉ có một RMA chưa kết thúc tại cùng thời điểm; một Ticket có thể có nhiều RMA nếu liên quan đến nhiều thiết bị.

Trong quá trình xử lý, phản hồi của vendor trước hết được cập nhật vào RMA và ghi lại trong lịch sử Ticket. Nếu vendor chỉ xác nhận đã tiếp nhận và CTIN chưa thể tiếp tục công việc, Ticket vẫn ở trạng thái Waiting với lý do Vendor. Nếu vendor yêu cầu bổ sung thông tin, Ticket được chuyển về InProgress khi kỹ thuật cần thực hiện công việc; sau khi gửi đủ thông tin và tiếp tục chờ vendor, Ticket có thể chuyển lại Waiting bằng một lần xử lý mới. Hệ thống không tự động chuyển Ticket chỉ vì nhận được email hoặc phản hồi từ vendor; người dùng nội bộ có trách nhiệm xác nhận nội dung và cập nhật trạng thái phù hợp.

Nếu vendor sửa và trả lại đúng thiết bị cũ, hệ thống giữ nguyên thiết bị và serial, không tạo thiết bị mới và không ghi lịch sử thay serial. Nếu vendor đồng ý thay thiết bị, việc vendor xác nhận sẽ thay chưa làm thay đổi dữ liệu thiết bị. Chỉ khi CTIN thực nhận thiết bị, serial mới mới được ghi nhận và kiểm tra trùng. Sau khi thiết bị mới được lắp đặt và kiểm tra hoạt động đạt, hệ thống mới tạo hoặc hoàn tất thông tin thiết bị mới, chuyển thiết bị cũ sang trạng thái Replaced và lưu đúng một quan hệ giữa serial cũ, serial mới, Ticket và RMA. Ticket luôn giữ thông tin thiết bị và serial lỗi ban đầu; thiết bị thay thế được hiển thị riêng để bảo đảm tra cứu đầy đủ lịch sử.

Trường hợp vendor từ chối, RMA phải lưu lý do, thời điểm phản hồi và bằng chứng nếu có; Ticket được chuyển về InProgress để CTIN chọn phương án xử lý khác. Trường hợp CTIN hủy RMA, người có quyền phải nhập lý do. Vendor từ chối, hủy RMA hoặc hoàn tất RMA đều không tự động resolve, close hoặc cancel Ticket. Mặc định không resolve hoặc close Ticket khi RMA còn đang xử lý; nếu có ngoại lệ thì phải xác định rõ người có quyền và bắt buộc nhập lý do.

Về SLA, việc mở RMA hoặc vendor xác nhận tiếp nhận không tự động tạm dừng SLA. Khi Ticket thực sự phải chờ vendor, Ticket chuyển sang Waiting với WaitingReason = Vendor. SLA chỉ được pause khi chính sách cho phép và được người có thẩm quyền phê duyệt nếu quy trình yêu cầu. Nếu yêu cầu pause không được duyệt, SLA vẫn tiếp tục chạy dù Ticket đang Waiting. Khi CTIN có thể tiếp tục xử lý và Ticket được chuyển lại InProgress, SLA đang pause sẽ được resume và deadline được cộng bù theo lịch làm việc của chính sách SLA. Thời gian vendor xử lý RMA được theo dõi riêng, không tính chung hoặc thay thế SLA Ticket.

Các quyền đề xuất gồm: Support Engineer mở và cập nhật RMA; Team Lead đóng, hủy, duyệt pause SLA và xử lý ngoại lệ; Điều phối HTKT theo dõi và điều chỉnh người phụ trách; SLA Admin kiểm tra hoặc duyệt pause theo quyền; quản trị MDM/Device xử lý serial trùng, thiết bị mới và lịch sử thay thế. Mọi thay đổi quan trọng phải lưu người thực hiện và thời điểm. Nếu một thao tác bị lỗi giữa chừng, hệ thống phải cho phép thử lại mà không tạo trùng RMA, thiết bị, lịch sử Ticket, sự kiện SLA, lịch sử thay thiết bị hoặc thông báo; chỉ báo thành công khi các bước bắt buộc đã hoàn tất.

Đề xuất chia triển khai thành các bước: chốt quy trình, trạng thái, quyền và dữ liệu RMA; xây chức năng tạo và cập nhật RMA; hiển thị RMA trên Ticket và thiết bị; tích hợp Waiting/pause/resume SLA; xử lý sửa chữa và thay serial; cuối cùng bổ sung thông báo, lịch sử và cơ chế thử lại an toàn. Mỗi phần cần được triển khai và nghiệm thu độc lập, không tự động pause SLA hoặc thay đổi thiết bị trước khi quy tắc tương ứng được phê duyệt.

Trước khi ước lượng và bắt đầu phát triển, cần nghiệp vụ xác nhận các nội dung sau: RMA có bắt buộc gắn với cả Ticket và thiết bị không; một thiết bị có bị giới hạn một RMA đang xử lý không; danh sách trạng thái và các kết quả sửa chữa, thay thế, từ chối, hủy có phù hợp không; ai được mở, cập nhật, đóng, hủy và xử lý ngoại lệ; pause SLA có cần phê duyệt không và áp dụng cho những SLA target nào; thời điểm Ticket được chuyển lại InProgress; có chặn resolve/close Ticket khi RMA chưa hoàn tất không; thiết bị mới được kế thừa những thông tin nào; mã case vendor có cần duy nhất trong phạm vi từng vendor không; và các màn hình, thông báo nào thuộc MVP. Sau khi các nội dung này được chốt, đội phát triển mới tách thành các task cụ thể để triển khai và nghiệm thu.

## Phụ lục quyết định đã chốt — Ticket theo số sê-ri và SLA Out of scope

Phụ lục này ghi nhận quyết định nghiệp vụ đã chốt cho luồng tạo Ticket theo số sê-ri. Nội dung này độc lập với các câu hỏi Gate 0 của RMA còn đang chờ xác nhận.

### 1. Kết quả tra cứu số sê-ri

- Số sê-ri là thông tin bắt buộc khi tạo Ticket.
- Hệ thống tra cứu số sê-ri trên danh mục thiết bị sau khi chuẩn hóa giá trị nhập.
- Nếu tìm thấy số sê-ri hợp lệ, Ticket được xác định là `InScope`; hệ thống tự điền Thiết bị, Khách hàng và Dự án, sau đó áp dụng SLA theo Dự án và mức độ xử lý.
- Nếu một số sê-ri có nhiều quan hệ Dự án hợp lệ, hệ thống yêu cầu người dùng chọn Dự án trước khi hoàn tất xác định phạm vi.
- Nếu truy vấn hoàn tất thành công nhưng không tìm thấy số sê-ri, Ticket được xác định là `OutOfScope`.
- Lỗi kết nối, lỗi SharePoint hoặc truy vấn chưa hoàn tất không được coi là không tìm thấy và không được tự động chuyển Ticket sang `OutOfScope`; hệ thống phải giữ dữ liệu đã nhập và cho phép thử lại.

### 2. Khách hàng, Dự án và Thiết bị khi Out of scope

- Khi số sê-ri không tồn tại trong danh mục, hệ thống không cho phép nhập Khách hàng hoặc Dự án trong bước tạo Ticket.
- Hệ thống phải xóa mọi giá trị Khách hàng, Dự án và Thiết bị đã chọn trước đó khi kết quả cuối cùng của số sê-ri là không tồn tại.
- Các trường Khách hàng và Dự án vẫn được hiển thị nhưng ở trạng thái khóa, kèm thông báo rằng Ticket đang ngoài phạm vi và có thể được bổ sung phạm vi sau khi tạo.
- Không tạo Customer, Project hoặc Device giả và không ghi giá trị `N/A` vào cột Lookup.
- Ticket Out of scope chỉ lưu số sê-ri người dùng đã nhập và các dữ liệu tạo Ticket còn lại được nghiệp vụ cho phép.

### 3. SLA Out of scope

- Ticket có số sê-ri không tồn tại trong danh mục phải áp dụng SLA Out of scope đã được cấu hình trong module SLA.
- SLA Out of scope là một SLA thực được cấu hình và quản lý bởi module SLA; không dùng trạng thái `NotApplicable` và không tạo SLA giả trong TKT.
- TKT phải phân giải SLA Out of scope qua contract/gateway SLA bằng mã hoặc định danh cấu hình đã được phê duyệt; không hard-code SharePoint Item ID trong UI, ViewModel hoặc service.
- Khi cấu hình SLA Out of scope không tồn tại, không published, không hiệu lực hoặc không thể phân giải, hệ thống phải báo lỗi cấu hình cụ thể và không được âm thầm tạo Ticket không có SLA.
- Ticket Out of scope vẫn tạo snapshot SLA và dữ liệu vận hành SLA theo cùng nguyên tắc lịch sử/version của Ticket In scope.

### 4. Bổ sung phạm vi sau khi tạo

- Khách hàng, Dự án và Thiết bị có thể được bổ sung sau bằng chức năng hiệu chỉnh phạm vi trên Ticket Detail.
- Thao tác hiệu chỉnh phải có permission riêng, lý do thay đổi, kiểm tra ETag và Ticket Activity chứa giá trị trước/sau.
- Khi bổ sung Dự án, hệ thống phải xác thực lại quan hệ Khách hàng — Dự án — Thiết bị và đánh giá lại routing/Data Scope.
- Việc bổ sung phạm vi không được tự động ghi đè SLA Out of scope đã áp dụng. Cách chuyển sang SLA theo Dự án, thời điểm bắt đầu SLA mới và quy tắc bảo toàn lịch sử/deadline phải được chốt riêng trước khi bật recalculation.

### 5. State machine phạm vi được áp dụng

- `InScope`: số sê-ri và phạm vi hỗ trợ đã được xác định; SLA lấy theo Dự án.
- `OutOfScope`: tra cứu thành công nhưng số sê-ri không tồn tại; Khách hàng/Dự án/Thiết bị để trống và SLA lấy từ cấu hình Out of scope.
- `NeedsReview`: chỉ dùng khi kết quả có nhiều quan hệ cần chọn hoặc dữ liệu cần người có trách nhiệm xác minh; không dùng thay cho lỗi kết nối và không dùng cho trường hợp đã xác định chắc chắn không tìm thấy số sê-ri.

### 6. Phần còn phải xác nhận trước khi triển khai recalculation

- Mã hoặc khóa nghiệp vụ chính xác của SLA Out of scope trong module SLA.
- Severity có tham gia chọn biến thể SLA Out of scope hay SLA này dùng chung cho mọi Severity.
- Khi Ticket từ `OutOfScope` chuyển thành `InScope`, SLA theo Dự án bắt đầu từ thời điểm tạo Ticket hay thời điểm xác nhận phạm vi.
- Các milestone đã phát sinh dưới SLA Out of scope được giữ nguyên, chuyển tiếp hay tạo một SLA relation/version mới.
- Routing/team mặc định cho Ticket Out of scope.
