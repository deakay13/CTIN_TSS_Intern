Báo cáo đọc và phân tích tài liệu SRS (Excel) – SRM / Projects / PRJ v1.0
Tóm tắt điều hành
Tài liệu bạn cung cấp là SRS cấp Feature (định dạng Excel) cho module Projects của dự án SCC REPORTS MANAGEMENT (SRM), feature code PRJ – Quản lý dự án, phiên bản 1.0. Mục tiêu nêu trong tài liệu là quản lý dữ liệu dự án nội bộ “tập trung, nhất quán” để phục vụ phân công nhân sự và làm đầu vào báo cáo/thống kê, đồng thời đồng bộ từ PMS với nguyên tắc PMS là “nguồn chính”. Điểm mạnh là có cấu trúc đầy đủ theo trục FR → Business Rules → Business Flows → Data Definition → Wireframe, và đã mô tả 3 vai trò Manager / Unit Manager / Employee cùng luồng đồng bộ PMS có validate/rollback.
Tuy nhiên, tài liệu hiện có các rủi ro lớn cho Dev/QA khi triển khai: mâu thuẫn thuật ngữ & mô hình dữ liệu (Title vs Project Name; Category vs Technologies; Stage vs Milestone/Status), lệch giữa FR/Flow và Wireframe (Wireframe có “lọc nâng cao”, màn “chi tiết/lịch sử”, “tiến trình theo dõi đồng bộ”… nhưng FR chưa đặc tả tương ứng), và lỗi biên tập (mục “II.5. Delete Project” thực tế là Search; wireframe có “#VALUE!”; popup xoá ghi “Xoá danh mục”). Theo các hướng dẫn/tiêu chuẩn về requirements engineering, cần tăng tính rõ ràng, nhất quán và kiểm chứng được của yêu cầu. [1]
Nhận diện tài liệu
Loại tài liệu: Software Requirement Specification (SRS), Document Level: Feature.
File: 20260323-FL_SRS-PRJ-v1.0.xlsx (theo Cover).
Dự án / Module / Code: SRM / Projects / PRJ.
Doc ID: SRM_SRS_Feature_Projects.
Version: 1.0.
Tác giả & review: - Cover: Created: Triet LV, Reviewer: Quyet DN. - Revision: Author: TrietLV (khác cách viết), Change: “Inital version”.
Ngày: - Cover ghi Date: 2026-03-17. - Revision ghi Rev 1.0 – Date: 2026-03-23.
→ Đây là độ lệch ngày cần làm rõ: ngày tạo bản nháp vs ngày phát hành/baseline.
Audience (độc giả mục tiêu): Unknown (tài liệu không nêu trực tiếp). Với cấu trúc FR/Flow/Wireframe, có thể hướng đến BA/Dev/QA/PO và nghiệp vụ quản lý dự án (suy luận).
Mục đích: nêu trong Feature Overview: quản lý dự án nội bộ để phân công công việc và làm dữ liệu đầu vào cho báo cáo, thống kê; đảm bảo dữ liệu “tập trung, nhất quán” và liên kết với báo cáo/thống kê (mục “Purpose” có lỗi chữ “liên...t”).
Phạm vi (Scope): - In Scope: tạo/sửa/xoá/xem/tìm kiếm dự án, gán dự án cho nhân sự, đồng bộ dự án từ PMS. - Out of Scope: không quản lý chi tiết nghiệp vụ dự án (task/timeline/resource), không thay đổi dữ liệu nguồn từ PMS. - Related Features: CAT, REP, STAT (unknown ý nghĩa chi tiết trong file này). - Related Systems: PMS, HRM (nhưng đặc tả tích hợp HRM chưa thấy rõ ở Flow/FR).
Cấu trúc và luận điểm chính
Mục lục nội dung theo sheet
Sheet	Vai trò trong tài liệu	Nội dung chính cần xuất
1. Cover	Định danh tài liệu	Project/Module/Code/Doc ID/Version/Date/Created/Reviewer
2. Revision	Kiểm soát phiên bản	Rev 1.0 – 2026-03-23 – TrietLV – “Inital version”
3. Feature Overview	Tổng quan nghiệp vụ	Description, Purpose, In/Out scope, Actors, Related systems
4. Actors	Vai trò người dùng	Employee / Unit Manager / Manager + guideline Use Case
5. Functional Requirements	Yêu cầu chức năng	13 FR + FR→Task Mapping (UI/API/BL, priority)
6. Business Rules	Quy tắc nghiệp vụ	19 BR (validation, phân quyền, gán, xoá, PMS)
7. Business Flows	Luồng nghiệp vụ	10 flow + trigger/pre/main/exception/post-condition
8. Data Definition	Từ điển dữ liệu	14 trường dự án (datatype/required/unique/indexed)
9. Wireframe	Mô tả UI	7 nhóm màn hình: list/detail/create-delete-assign-filter-sync
Thesis và các khẳng định chính trong tài liệu
Thesis (luận điểm trung tâm): Xây dựng tính năng PRJ để quản lý dữ án nội bộ có phân quyền theo vai trò, hỗ trợ gán nhân sự, và đồng bộ/cập nhật từ PMS làm nguồn dữ liệu chính nhằm phục vụ báo cáo.
Các khẳng định chính (key claims) và bằng chứng nội tại: - Quản lý dự án theo CRUD + phân quyền: FR-01…06 và flow FL-01…04; BR-08…10 quy định phạm vi truy cập (Manager toàn trung tâm; Unit Manager theo phòng; Employee theo dự án được gán). - Gán dự án cho nhân sự: FR-07…09; flows FL-06…08; BR-11…12 ràng buộc phạm vi và chống gán trùng. - Tích hợp PMS (sync + update): FR-10…11; flows FL-09…10; BR-16…18 (PMS là nguồn chính; hạn chế sửa trường đồng bộ; mapping dữ liệu). - Kiểm tra hợp lệ dữ liệu & hiển thị lỗi: FR-12…13; BR-01…07, BR-19; các exception trong Create/Update/Assign/Sync.
Danh sách FR
FR ID	Mô tả (rút gọn theo đúng câu trong tài liệu)	Actor
PRJ-FR-01	Xem danh sách dự án theo phạm vi truy cập	Manager; Unit Manager; Employee
PRJ-FR-02	Tìm kiếm dự án theo từ khoá	Manager; Unit Manager; Employee
PRJ-FR-03	Manager/Unit Manager tạo mới dự án	Manager; Unit Manager
PRJ-FR-04	Manager/Unit Manager chỉnh sửa dự án	Manager; Unit Manager
PRJ-FR-05	Manager/Unit Manager xoá dự án	Manager; Unit Manager
PRJ-FR-06	Hiển thị xác nhận trước khi xoá	Manager; Unit Manager
PRJ-FR-07	Gán dự án cho nhân sự	Manager; Unit Manager
PRJ-FR-08	Cập nhật danh sách nhân sự trong dự án	Manager; Unit Manager
PRJ-FR-09	Xem danh sách nhân sự tham gia dự án	Manager; Unit Manager
PRJ-FR-10	Đồng bộ dữ liệu dự án từ PMS	Manager
PRJ-FR-11	Cập nhật dự án khi PMS thay đổi	System
PRJ-FR-12	Kiểm tra hợp lệ dữ liệu trước khi lưu	System
PRJ-FR-13	Hiển thị lỗi khi dữ liệu không hợp lệ	System
Danh sách Business Rules
Tài liệu có 19 BR, nổi bật theo nhóm: - Bắt buộc dữ liệu/validation: Title, Category, Owner, AM, Customer, Stage, Progress; validate trước khi lưu (BR-01…07, BR-19). - Phân quyền/phạm vi: Manager toàn trung tâm; Unit Manager theo phòng; Employee theo dự án được gán (BR-08…10). - Gán dự án: kiểm tra scope; chống gán trùng (BR-11…12). - Xoá & toàn vẹn: confirm, không cascade delete, đảm bảo toàn vẹn (BR-13…15). - PMS Integration: PMS là nguồn chính; hạn chế sửa trường đồng bộ; mapping đúng (BR-16…18).
Danh sách Business Flows và luồng chính
Tài liệu có 10 flow: FL-01 View List, FL-02 Create, FL-03 Update, FL-04 Delete, FL-05 Search, FL-06 Assign, FL-07 Update Assignment, FL-08 View Assigned Employees, FL-09 Sync from PMS, FL-10 Update from PMS.
flowchart TD
  A[Người dùng vào menu Dự án] --> B[Hiển thị danh sách theo scope]
  B --> C{Thao tác}
  C -->|Tìm kiếm từ khoá| S[Search trong scope hiện tại]
  C -->|Bộ lọc (wireframe)| F[Filter nâng cao: ngày/stage/status...]
  C -->|Tạo mới| CR[Create Project]
  C -->|Chỉnh sửa| UP[Update Project]
  C -->|Xoá| DL[Delete Project + Confirm]
  C -->|Gán nhân sự| AS[Assign/Update Members]
  C -->|Đồng bộ| SY[Sync Project from PMS]

  SY --> MAP[Mapping PMS → PRJ + Validate]
  MAP --> SAVE[Lưu dữ liệu + ghi trạng thái đồng bộ]
  PMS[(PMS)] -->|Thay đổi dữ liệu| AUTO[Update Project from PMS]
  AUTO --> MAP2[Map + xác định field được phép cập nhật]
  MAP2 --> SAVE2[Update + ghi trạng thái + rollback nếu cần]
Tóm tắt Wireframe theo section
Nhóm màn hình (Wireframe)	Desktop/Mobile	Thành phần UI chính thể hiện trong sheet	Điểm đáng chú ý
I. Danh sách các dự án	Có cả 2	Search, Bộ lọc, Tạo mới; bảng cột gồm mã/tên/bắt đầu/giai đoạn/tiến độ/khách hàng/BU/AM/phụ trách/thành viên/đồng bộ/hành động; mobile có “Đồng bộ”, “Sửa/Xoá”	Có dòng “#VALUE!”; dữ liệu ví dụ có lỗi chính tả “nghiên cứú”
II. Chi tiết dự án	Có cả 2	Tab Chi tiết/Lịch sử; “Đồng bộ dự án”; trạng thái đồng bộ; lịch sử thay đổi có timestamp	Breadcrumb có lỗi “Chi tiết [Tên dự án" (dấu ngoặc kép)
III. Tạo và cập nhật dự án	Có	Form gồm Project Code (auto), Project Internal Code, Project Name, Description, StartDate, Milestone/Status/Progress, Customer, BU, AM, Leader, Members, Technologies; nút Huỷ/Lưu	Trộn VN/EN; có typo “Cộng nghệ/Công nghệ”; thể hiện required bằng “V” nhưng chưa thống nhất với BR
IV. Xoá dự án	Có	Confirm dialog khi xoá	Tiêu đề/nút ghi “Xoá danh mục” trong khi nội dung hỏi xoá dự án
V. Gán và cập nhật thành viên	Có	Danh sách dự án + danh sách thành viên chọn (tên + nút X)	Có “#VALUE!”; chưa thể hiện rule scope/duplicate trực quan
VI. Tìm kiếm và lọc dự án	Có	Search theo từ khoá; popup filter có From–To date, stage/status…; chip filter áp dụng; Xoá lọc/Huỷ/Áp dụng	Filter nâng cao có trong wireframe nhưng FR/Flow chính chỉ nêu search từ khoá
VII. Đồng bộ dự án & Lịch sử	Có	“Tiến trình đồng bộ”, “Bật theo dõi/Theo dõi dự án”, timeline sự kiện; confirm dialog liên quan AM & khách hàng	Hành vi “theo dõi/confirm trùng khách hàng” chưa thấy trong Flow/FR một cách rõ ràng
Phương pháp và nguồn
Cách tài liệu được xây dựng (methodology trong phạm vi đặc tả):
Tài liệu dùng mô hình đặc tả phổ biến: FR (hệ thống cho phép…), Business Rules, Business Flows (Trigger/Pre/Main/Exception/Post), Data Definition, và Wireframe. Cấu trúc này phù hợp tinh thần tiêu chuẩn RE như ISO/IEC/IEEE 29148, vốn nhấn mạnh các “information items” và nội dung cần có của artefact yêu cầu. [2]
Nguồn tham chiếu/citations trong tài liệu:
- Không có trích dẫn nguồn ngoài (không dẫn PMS API spec, HRM org directory spec, tiêu chuẩn dữ liệu, hay guideline UI).
- Do đó, toàn bộ yêu cầu đang dựa trên tri thức nội bộ/giả định nghiệp vụ của tác giả.
Primary vs secondary (trong bối cảnh yêu cầu): - Primary “nguồn sự thật” được nêu rõ: PMS là nguồn dữ liệu chính cho dữ liệu đồng bộ (BR-16).
- Tuy nhiên tài liệu chưa cung cấp bằng chứng primary như: schema PMS, danh mục lookup chuẩn, quy tắc mapping, contract API, tần suất sync, v.v.
Khoảng trống thông tin (gaps) đáng tác động tới Dev/QA/PO: - Thiếu mapping PMS → PRJ ở mức trường dữ liệu (tài liệu chỉ nói “mapping đúng”, nhưng không có bảng mapping, quy tắc merge/dedup, idempotency). - Thiếu đặc tả tích hợp HRM dù “Related Systems” có HRM (ví dụ: nguồn danh sách nhân sự, cấu trúc phòng/BU, ai là Unit Manager). - Thiếu NFR & tiêu chí nghiệm thu (hiệu năng list/search, phân trang giới hạn, bảo mật/audit log, SLA sync/rollback). - Thiếu FR/Flow riêng cho một số UI đã vẽ: màn chi tiết/lịch sử, filter nâng cao, “theo dõi tiến trình đồng bộ”, confirm dialog “02 dự án có khách hàng Mobifone…”.
Theo các hướng dẫn viết yêu cầu, các thuộc tính như rõ ràng, nhất quán, đầy đủ, kiểm chứng được là then chốt để giảm diễn giải khác nhau giữa BA/Dev/QA. [3]
Độ tin cậy và thiên vị
Mức nhất quán nội bộ (điểm mạnh): - Phân vai và phạm vi truy cập nhìn chung nhất quán giữa Actors/BR/Flow: Manager rộng nhất, Unit Manager theo phòng, Employee theo dự án được gán. - Flows Create/Update/Delete/Assign có Exception Flow thể hiện kiểm tra bắt buộc và thông báo lỗi, có nhắc rollback ở sync/update PMS.
Vấn đề độ tin cậy (do lỗi và mâu thuẫn):
Bảng dưới đây gom các “điểm lệch” quan trọng vì chúng có thể gây implement sai hoặc test sai:
Chủ đề	Bằng chứng trong tài liệu	Rủi ro
“Title” vs “Project Name”	BR-01: “Project Title Required”; Flow Create/Update thiếu Title → lỗi; Data Definition lại dùng “Project Name”	Không thống nhất thuật ngữ → mapping dữ liệu/UI/DB lệch
“Category” vs “Technologies”	BR-02: Category bắt buộc; Flow nhập “Category”; Data Definition lại có “Technologies (Lookup) – Required Yes”	Category có thể chính là Technologies nhưng chưa khẳng định → Dev/QA không biết đúng field nào
“Stage” vs “Milestone/Status”	BR-06 yêu cầu Stage; Flow thiếu Stage → lỗi; Data Definition có Milestone/Status; Wireframe form có cả “Giai đoạn/Status/Milestone”	Nguy cơ mô hình trạng thái dự án sai; báo cáo sai dimension
Heading Flow bị gắn nhầm	Trong sheet Business Flows: “II.5. Delete Project” nhưng ngay sau là Flow ID PRJ-FL-05 “Search Project”	Review/traceability sai; QA đọc nhầm luồng
Wireframe lỗi copy/paste	Màn xoá: tiêu đề/nút “Xoá danh mục” nhưng nội dung confirm “xóa dự án”	UX & thông điệp sai; dễ gây hiểu nhầm module
Wireframe lỗi công thức	Có “#VALUE!” xuất hiện trong nhiều section	Làm giảm độ “sạch” của tài liệu; khó review
Lệch chức năng so với FR	Wireframe có Filter nâng cao, Chi tiết/Lịch sử, Theo dõi tiến trình đồng bộ/Confirm trùng khách hàng… nhưng FR/Flow không đặc tả đầy đủ	Scope & nghiệm thu không rõ; dễ phát sinh tranh cãi PO/QA
Logical fallacies / rhetorical devices:
Với SRS, các lỗi lập luận tu từ ít xuất hiện; vấn đề chính không phải ngụy biện mà là mơ hồ/không nhất quán và “thiếu artefact” (cơ sở dữ liệu/contract tích hợp).
Conflicts of interest: Unknown (không có thông tin).
Thiên vị tiềm ẩn: tài liệu mặc định PMS là nguồn chính và hạn chế sửa thủ công trường PMS—đây là hướng hợp lý cho dữ liệu master, nhưng cần đặc tả rõ cơ chế override (nếu nghiệp vụ cần) để tránh “khóa cứng” gây tắc vận hành.
Hệ quả và khuyến nghị
Hệ quả nếu triển khai theo bản v1.0 hiện tại
•	Sai mô hình dữ liệu & báo cáo: nếu Stage/Milestone/Status/Progress không được chuẩn hoá, các report STAT/REP dễ sai dimension và khó đối soát.
•	Bug phân quyền/scope: rule “phạm vi phòng” phụ thuộc HRM nhưng không có nguồn dữ liệu rõ → nguy cơ employee thấy sai dự án hoặc Unit Manager gán sai người.
•	Đồng bộ PMS dễ lỗi/nhân bản dữ liệu: thiếu mapping/bảng đối chiếu trường + idempotency/dedup → sync nhiều lần có thể trùng dự án hoặc update sai trường.
•	Nghiệm thu UI lệch: wireframe có filter nâng cao/chi tiết/lịch sử/theo dõi đồng bộ nhưng FR chưa “chốt” → PO/QA có thể kỳ vọng khác Dev.
•	Xoá dữ liệu rủi ro vận hành: BR-14 “No Cascade Delete” nhưng chưa có chính sách soft-delete/archival và xử lý dữ liệu liên quan → nguy cơ phá báo cáo hoặc để dữ liệu mồ côi.
Khuyến nghị sửa tài liệu theo hướng “thực thi được”
Các tiêu chuẩn/hướng dẫn RE nhấn mạnh yêu cầu nên rõ ràng, nhất quán, và có thể kiểm chứng. [1]
1) Chuẩn hoá thuật ngữ & mô hình trường dữ liệu (bắt buộc trước khi coding):
Tạo 1 Glossary + Data Model mini xác định dứt khoát: - Tên trường (EN) + label UI (VN) + định nghĩa nghiệp vụ + nguồn (PMS/Manual) + có được edit không. - Quan hệ giữa Stage/Milestone/Status/Progress (có phải cùng một trục hay tách biệt).
2) Bổ sung/điều chỉnh FR để khớp Wireframe và nghiệm thu: - FR cho xem chi tiết dự án, xem lịch sử/sync history, lọc nâng cao, theo dõi tiến trình đồng bộ, confirm dialog trùng khách hàng (nếu thực sự là requirement). - Mỗi FR nên có tiêu chí chấp nhận (acceptance criteria) để QA test được.
3) Hoàn thiện đặc tả tích hợp PMS (để giảm rủi ro lớn nhất): - Bảng mapping PMS→PRJ từng field. - Quy tắc “record identity”: dự án được định danh bằng Project Code hay Project Internal Code? - Quy tắc update: field nào immutable; field nào override; xử lý conflict; rollback. - Quy tắc xử lý lỗi theo record và theo batch (Flow có “dừng xử lý record”, cần rõ hơn).
4) Chốt chính sách xoá & toàn vẹn dữ liệu: - Chọn soft delete hay hard delete; luồng xử lý assignment/report data; khả năng khôi phục. - Quy định rõ “No cascade delete” nghĩa là dữ liệu liên quan sẽ giữ lại hay chuyển trạng thái (inactive), và report sẽ lọc thế nào.
5) Thêm NFR tối thiểu cho vận hành & QA: - Performance: thời gian tải list/search, phân trang. - Security: audit log ai tạo/sửa/xoá/gán; quyền theo role. - Sync reliability: SLA đồng bộ; retry; cảnh báo khi fail.
Bảng mapping FR ↔ Flow ↔ Wireframe
FR	Flow liên quan	Wireframe liên quan	Nhận xét triển khai/QA
FR-01 (View list)	FL-01	I (Danh sách); II (Chi tiết)	Wireframe có “Chi tiết/Lịch sử” nhưng FR chưa tách → nên thêm FR riêng hoặc mở rộng FR-01 có tiêu chí rõ
FR-02 (Search)	FL-05	VI (Tìm kiếm & lọc)	Wireframe có filter nâng cao nhưng FR chỉ nói từ khoá
FR-03 (Create)	FL-02	III (Tạo/cập nhật)	Exception theo BR nhưng field naming chưa thống nhất
FR-04 (Update)	FL-03	III (Tạo/cập nhật)	Có rule “không sửa PMS fields” trong flow, cần UI disable rõ
FR-05 (Delete)	FL-04	IV (Xoá)	Wireframe ghi “Xoá danh mục” → cần sửa text
FR-06 (Confirm delete)	FL-04	IV (Xoá)	Nội dung confirm OK nhưng nút sai nhãn
FR-07 (Assign)	FL-06	V (Gán/cập nhật thành viên)	Cần đặc tả nguồn danh sách nhân sự (HRM?)
FR-08 (Update assignment)	FL-07	V	Cần rule khi remove member: có lưu lịch sử không?
FR-09 (View members)	FL-08	I, V	Có hiển thị thành viên ở list; cần chốt mức chi tiết (tên/email/role)
FR-10 (Sync PMS)	FL-09	I, II, VII	Wireframe có “tiến trình/theo dõi” chưa có FR/Flow rõ
FR-11 (Update from PMS)	FL-10	VII	Cần chốt trigger: webhook hay job định kỳ
FR-12/13 (Validate & error)	Nhiều flow	(chưa thể hiện rõ UI state)	Nên thể hiện UI validation states và message chuẩn hoá
Bảng Glossary/đề xuất chuẩn hoá thuật ngữ
Khái niệm	Thuật ngữ đang dùng trong file	Đề xuất chuẩn hoá (khuyến nghị)	Ghi chú nơi cần sửa
Tên dự án	Title (Flow/BR), Project Name (Data/WF), “Tên dự án” (WF)	Project Name / UI: Tên dự án	Sửa BR-01/Exception “Thiếu Title” → “Thiếu Tên dự án” nếu chọn Project Name
Danh mục/Công nghệ	Category (BR/Flow), Technologies (Data/WF), “Công nghệ” (WF)	Technologies (Lookup multi) / UI: Công nghệ	Nếu Category ≠ Technologies thì phải định nghĩa 2 lookup riêng
Giai đoạn/Cột mốc/Trạng thái	Stage (BR/Flow), Milestone/Status (Data), “Giai đoạn/Status/Milestone” (WF)	Chốt 1 mô hình: ví dụ Milestone = Giai đoạn, Status = Trạng thái, Progress = Tiến độ	Hiện tại là điểm mâu thuẫn lớn nhất cho reporting
Mã dự án	Project Code, Project Internal Code, “Mã DA”	Chốt: Internal Code là khóa nội bộ; Project Code là mã PMS/công ty	Cần quyết định định danh để sync/dedup
Phụ trách chính	Project Owner (BR), Leader (Data), “Phụ trách” (WF)	Leader/Owner / UI: Phụ trách	Nên thống nhất nói “Owner (Leader)”
BU	Business Unit (Data/WF), “BU” (WF)	Business Unit / UI: BU	OK nếu glossary chốt
AM	Account Manager (BR/Flow), AM (Data/WF)	AM (Account Manager) + định dạng (email?)	Data nói email; WF hiển thị tên—cần chốt
Độ đọc và phong cách
Tone: mô tả kỹ thuật–nghiệp vụ, phù hợp tài liệu yêu cầu nội bộ.
Clarity: nhìn chung dễ theo dõi nhờ có ID (FR/BR/FL), nhưng độ rõ bị giảm bởi: - Lỗi chính tả/biên tập (“Inital”, “liên...t”, “nghiên cứú”, “Cộng nghệ”, breadcrumb sai dấu). - Trộn VN/EN trong cùng dòng mà không có quy ước (field label vs field name vs hiển thị UI). - Wireframe dạng chữ có “#VALUE!” làm nhiễu đọc và giảm độ tin cậy.
Target readership: (suy luận) BA/Dev/QA/PO; tuy nhiên để đúng chuẩn handoff, nên bổ sung “How to read this doc” và quy ước thuật ngữ/đặt tên.
Vấn đề dịch thuật/thuật ngữ: các cụm Stage/Milestone/Status/Progress đang gây nhập nhằng, đây là vấn đề “dịch thuật nghiệp vụ” nhiều hơn ngôn ngữ; cần glossary chuẩn.
Theo NASA/INCOSE, việc dùng thuật ngữ nhất quán và viết yêu cầu theo cấu trúc giúp giảm diễn giải sai và tăng khả năng kiểm chứng. [3]
Danh sách hành động ưu tiên
Bảng dưới đây giới hạn tối đa 12 mục, phân loại P0/P1/P2, tập trung việc “chốt” để Dev/QA triển khai và nghiệm thu không tranh cãi.
Priority	Hành động	Đầu ra cụ thể	Lý do ưu tiên
P0	Chuẩn hoá Glossary + Data Model mini (Title/Project Name; Category/Technologies; Stage/Milestone/Status/Progress; Code/Internal Code)	1 trang glossary + cập nhật BR/Flow/Data/WF đồng bộ	Giảm rủi ro implement sai mô hình dữ liệu & báo cáo
P0	Sửa lỗi biên tập “blocking”: Flow heading “II.5. Delete Project” (thực tế Search), wireframe “Xoá danh mục”, “#VALUE!”, lỗi chính tả chính	SRS v1.1 “clean”	Tăng độ tin cậy, tránh QA/Dev hiểu nhầm
P0	Bổ sung FR/Flow cho Filter nâng cao (đã có trong wireframe) và chốt tiêu chí lọc	PRJ-FR-xx + PRJ-FL-xx (Filter) + acceptance criteria	Tránh scope tranh cãi; QA có chuẩn test
P0	Bổ sung FR cho View Project Detail + History/Sync History (wireframe có tab Lịch sử)	PRJ-FR-xx + cập nhật flow/wf mapping	Hiện wireframe vượt FR → dễ “rơi” khi triển khai
P0	Hoàn thiện mapping PMS → PRJ (bảng field mapping + rule update/immutable + identity/dedup + rollback)	Tài liệu mapping + update BR/Flow	Đồng bộ là rủi ro hệ thống cao nhất
P1	Chốt chính sách xoá: soft-delete/hard-delete, ảnh hưởng assignment/report, khôi phục, audit	Section “Deletion Policy” + test cases	BR-14/15 đang chung chung; dễ phá dữ liệu báo cáo
P1	Làm rõ nguồn HRM cho: phòng/BU, quyền Unit Manager, danh sách nhân sự khi gán	Spec ngắn: dữ liệu HRM + API/contract	Gán nhân sự & scope phụ thuộc org chart
P1	Thêm NFR tối thiểu: performance list/search, phân trang, audit log, SLA sync/retry/alert	NFR appendix + chỉ tiêu đo	Tăng khả năng nghiệm thu & vận hành ổn định [4]

P1	Tạo ma trận traceability FR↔BR↔Flow↔Wireframe↔Test	1 sheet Trace Matrix	Giúp QA/PO nghiệm thu theo bằng chứng, giảm “miss”
P2	Chuẩn hoá rule tìm kiếm: trường nào search, match rule, case/diacritics, giới hạn ký tự	Spec Search + test set	Hiện “từ khoá” còn mơ hồ
P2	Chuẩn hoá message lỗi/confirm dialog (đặc biệt xoá, validate, PMS-field edit)	Catalog message + location UI	Giảm lỗi UX, tăng nhất quán
P2	Chốt bộ giá trị Lookup (Milestone/Progress/Status/Technologies) + quyền quản trị danh mục	Lookup dictionary	Nền tảng cho thống kê/report nhất quán
________________________________________
[1] [2] [4] ISO/IEC/IEEE 29148:2018 - Systems and software engineering — Life cycle ...
https://www.iso.org/standard/72089.html?utm_source=chatgpt.com
[3] Definitions - International Council on Systems Engineering
https://www.incose.org/wp-content/uploads/legacy/working-groups/requirements-wg/guidetowritingrequirements/incose_rwg_gtwr_v4_summary_sheet.pdf?utm_source=chatgpt.com
Báo cáo đọc và phân tích tài liệu SRS (Excel) – SRM / Projects / PRJ v1.0
Tóm tắt điều hành
Tài liệu bạn cung cấp là SRS cấp Feature (định dạng Excel) cho module Projects của dự án SCC REPORTS MANAGEMENT (SRM), feature code PRJ – Quản lý dự án, phiên bản 1.0. Mục tiêu nêu trong tài liệu là quản lý dữ liệu dự án nội bộ “tập trung, nhất quán” để phục vụ phân công nhân sự và làm đầu vào báo cáo/thống kê, đồng thời đồng bộ từ PMS với nguyên tắc PMS là “nguồn chính”. Điểm mạnh là có cấu trúc đầy đủ theo trục FR → Business Rules → Business Flows → Data Definition → Wireframe, và đã mô tả 3 vai trò Manager / Unit Manager / Employee cùng luồng đồng bộ PMS có validate/rollback.
Tuy nhiên, tài liệu hiện có các rủi ro lớn cho Dev/QA khi triển khai: mâu thuẫn thuật ngữ & mô hình dữ liệu (Title vs Project Name; Category vs Technologies; Stage vs Milestone/Status), lệch giữa FR/Flow và Wireframe (Wireframe có “lọc nâng cao”, màn “chi tiết/lịch sử”, “tiến trình theo dõi đồng bộ”… nhưng FR chưa đặc tả tương ứng), và lỗi biên tập (mục “II.5. Delete Project” thực tế là Search; wireframe có “#VALUE!”; popup xoá ghi “Xoá danh mục”). Theo các hướng dẫn/tiêu chuẩn về requirements engineering, cần tăng tính rõ ràng, nhất quán và kiểm chứng được của yêu cầu. [1]
Nhận diện tài liệu
Loại tài liệu: Software Requirement Specification (SRS), Document Level: Feature.
File: 20260323-FL_SRS-PRJ-v1.0.xlsx (theo Cover).
Dự án / Module / Code: SRM / Projects / PRJ.
Doc ID: SRM_SRS_Feature_Projects.
Version: 1.0.
Tác giả & review: - Cover: Created: Triet LV, Reviewer: Quyet DN. - Revision: Author: TrietLV (khác cách viết), Change: “Inital version”.
Ngày: - Cover ghi Date: 2026-03-17. - Revision ghi Rev 1.0 – Date: 2026-03-23.
→ Đây là độ lệch ngày cần làm rõ: ngày tạo bản nháp vs ngày phát hành/baseline.
Audience (độc giả mục tiêu): Unknown (tài liệu không nêu trực tiếp). Với cấu trúc FR/Flow/Wireframe, có thể hướng đến BA/Dev/QA/PO và nghiệp vụ quản lý dự án (suy luận).
Mục đích: nêu trong Feature Overview: quản lý dự án nội bộ để phân công công việc và làm dữ liệu đầu vào cho báo cáo, thống kê; đảm bảo dữ liệu “tập trung, nhất quán” và liên kết với báo cáo/thống kê (mục “Purpose” có lỗi chữ “liên...t”).
Phạm vi (Scope): - In Scope: tạo/sửa/xoá/xem/tìm kiếm dự án, gán dự án cho nhân sự, đồng bộ dự án từ PMS. - Out of Scope: không quản lý chi tiết nghiệp vụ dự án (task/timeline/resource), không thay đổi dữ liệu nguồn từ PMS. - Related Features: CAT, REP, STAT (unknown ý nghĩa chi tiết trong file này). - Related Systems: PMS, HRM (nhưng đặc tả tích hợp HRM chưa thấy rõ ở Flow/FR).
Cấu trúc và luận điểm chính
Mục lục nội dung theo sheet
Sheet	Vai trò trong tài liệu	Nội dung chính cần xuất
1. Cover	Định danh tài liệu	Project/Module/Code/Doc ID/Version/Date/Created/Reviewer
2. Revision	Kiểm soát phiên bản	Rev 1.0 – 2026-03-23 – TrietLV – “Inital version”
3. Feature Overview	Tổng quan nghiệp vụ	Description, Purpose, In/Out scope, Actors, Related systems
4. Actors	Vai trò người dùng	Employee / Unit Manager / Manager + guideline Use Case
5. Functional Requirements	Yêu cầu chức năng	13 FR + FR→Task Mapping (UI/API/BL, priority)
6. Business Rules	Quy tắc nghiệp vụ	19 BR (validation, phân quyền, gán, xoá, PMS)
7. Business Flows	Luồng nghiệp vụ	10 flow + trigger/pre/main/exception/post-condition
8. Data Definition	Từ điển dữ liệu	14 trường dự án (datatype/required/unique/indexed)
9. Wireframe	Mô tả UI	7 nhóm màn hình: list/detail/create-delete-assign-filter-sync
Thesis và các khẳng định chính trong tài liệu
Thesis (luận điểm trung tâm): Xây dựng tính năng PRJ để quản lý dữ án nội bộ có phân quyền theo vai trò, hỗ trợ gán nhân sự, và đồng bộ/cập nhật từ PMS làm nguồn dữ liệu chính nhằm phục vụ báo cáo.
Các khẳng định chính (key claims) và bằng chứng nội tại: - Quản lý dự án theo CRUD + phân quyền: FR-01…06 và flow FL-01…04; BR-08…10 quy định phạm vi truy cập (Manager toàn trung tâm; Unit Manager theo phòng; Employee theo dự án được gán). - Gán dự án cho nhân sự: FR-07…09; flows FL-06…08; BR-11…12 ràng buộc phạm vi và chống gán trùng. - Tích hợp PMS (sync + update): FR-10…11; flows FL-09…10; BR-16…18 (PMS là nguồn chính; hạn chế sửa trường đồng bộ; mapping dữ liệu). - Kiểm tra hợp lệ dữ liệu & hiển thị lỗi: FR-12…13; BR-01…07, BR-19; các exception trong Create/Update/Assign/Sync.
Danh sách FR
FR ID	Mô tả (rút gọn theo đúng câu trong tài liệu)	Actor
PRJ-FR-01	Xem danh sách dự án theo phạm vi truy cập	Manager; Unit Manager; Employee
PRJ-FR-02	Tìm kiếm dự án theo từ khoá	Manager; Unit Manager; Employee
PRJ-FR-03	Manager/Unit Manager tạo mới dự án	Manager; Unit Manager
PRJ-FR-04	Manager/Unit Manager chỉnh sửa dự án	Manager; Unit Manager
PRJ-FR-05	Manager/Unit Manager xoá dự án	Manager; Unit Manager
PRJ-FR-06	Hiển thị xác nhận trước khi xoá	Manager; Unit Manager
PRJ-FR-07	Gán dự án cho nhân sự	Manager; Unit Manager
PRJ-FR-08	Cập nhật danh sách nhân sự trong dự án	Manager; Unit Manager
PRJ-FR-09	Xem danh sách nhân sự tham gia dự án	Manager; Unit Manager
PRJ-FR-10	Đồng bộ dữ liệu dự án từ PMS	Manager
PRJ-FR-11	Cập nhật dự án khi PMS thay đổi	System
PRJ-FR-12	Kiểm tra hợp lệ dữ liệu trước khi lưu	System
PRJ-FR-13	Hiển thị lỗi khi dữ liệu không hợp lệ	System
Danh sách Business Rules
Tài liệu có 19 BR, nổi bật theo nhóm: - Bắt buộc dữ liệu/validation: Title, Category, Owner, AM, Customer, Stage, Progress; validate trước khi lưu (BR-01…07, BR-19). - Phân quyền/phạm vi: Manager toàn trung tâm; Unit Manager theo phòng; Employee theo dự án được gán (BR-08…10). - Gán dự án: kiểm tra scope; chống gán trùng (BR-11…12). - Xoá & toàn vẹn: confirm, không cascade delete, đảm bảo toàn vẹn (BR-13…15). - PMS Integration: PMS là nguồn chính; hạn chế sửa trường đồng bộ; mapping đúng (BR-16…18).
Danh sách Business Flows và luồng chính
Tài liệu có 10 flow: FL-01 View List, FL-02 Create, FL-03 Update, FL-04 Delete, FL-05 Search, FL-06 Assign, FL-07 Update Assignment, FL-08 View Assigned Employees, FL-09 Sync from PMS, FL-10 Update from PMS.
flowchart TD
  A[Người dùng vào menu Dự án] --> B[Hiển thị danh sách theo scope]
  B --> C{Thao tác}
  C -->|Tìm kiếm từ khoá| S[Search trong scope hiện tại]
  C -->|Bộ lọc (wireframe)| F[Filter nâng cao: ngày/stage/status...]
  C -->|Tạo mới| CR[Create Project]
  C -->|Chỉnh sửa| UP[Update Project]
  C -->|Xoá| DL[Delete Project + Confirm]
  C -->|Gán nhân sự| AS[Assign/Update Members]
  C -->|Đồng bộ| SY[Sync Project from PMS]

  SY --> MAP[Mapping PMS → PRJ + Validate]
  MAP --> SAVE[Lưu dữ liệu + ghi trạng thái đồng bộ]
  PMS[(PMS)] -->|Thay đổi dữ liệu| AUTO[Update Project from PMS]
  AUTO --> MAP2[Map + xác định field được phép cập nhật]
  MAP2 --> SAVE2[Update + ghi trạng thái + rollback nếu cần]
Tóm tắt Wireframe theo section
Nhóm màn hình (Wireframe)	Desktop/Mobile	Thành phần UI chính thể hiện trong sheet	Điểm đáng chú ý
I. Danh sách các dự án	Có cả 2	Search, Bộ lọc, Tạo mới; bảng cột gồm mã/tên/bắt đầu/giai đoạn/tiến độ/khách hàng/BU/AM/phụ trách/thành viên/đồng bộ/hành động; mobile có “Đồng bộ”, “Sửa/Xoá”	Có dòng “#VALUE!”; dữ liệu ví dụ có lỗi chính tả “nghiên cứú”
II. Chi tiết dự án	Có cả 2	Tab Chi tiết/Lịch sử; “Đồng bộ dự án”; trạng thái đồng bộ; lịch sử thay đổi có timestamp	Breadcrumb có lỗi “Chi tiết [Tên dự án" (dấu ngoặc kép)
III. Tạo và cập nhật dự án	Có	Form gồm Project Code (auto), Project Internal Code, Project Name, Description, StartDate, Milestone/Status/Progress, Customer, BU, AM, Leader, Members, Technologies; nút Huỷ/Lưu	Trộn VN/EN; có typo “Cộng nghệ/Công nghệ”; thể hiện required bằng “V” nhưng chưa thống nhất với BR
IV. Xoá dự án	Có	Confirm dialog khi xoá	Tiêu đề/nút ghi “Xoá danh mục” trong khi nội dung hỏi xoá dự án
V. Gán và cập nhật thành viên	Có	Danh sách dự án + danh sách thành viên chọn (tên + nút X)	Có “#VALUE!”; chưa thể hiện rule scope/duplicate trực quan
VI. Tìm kiếm và lọc dự án	Có	Search theo từ khoá; popup filter có From–To date, stage/status…; chip filter áp dụng; Xoá lọc/Huỷ/Áp dụng	Filter nâng cao có trong wireframe nhưng FR/Flow chính chỉ nêu search từ khoá
VII. Đồng bộ dự án & Lịch sử	Có	“Tiến trình đồng bộ”, “Bật theo dõi/Theo dõi dự án”, timeline sự kiện; confirm dialog liên quan AM & khách hàng	Hành vi “theo dõi/confirm trùng khách hàng” chưa thấy trong Flow/FR một cách rõ ràng
Phương pháp và nguồn
Cách tài liệu được xây dựng (methodology trong phạm vi đặc tả):
Tài liệu dùng mô hình đặc tả phổ biến: FR (hệ thống cho phép…), Business Rules, Business Flows (Trigger/Pre/Main/Exception/Post), Data Definition, và Wireframe. Cấu trúc này phù hợp tinh thần tiêu chuẩn RE như ISO/IEC/IEEE 29148, vốn nhấn mạnh các “information items” và nội dung cần có của artefact yêu cầu. [2]
Nguồn tham chiếu/citations trong tài liệu:
- Không có trích dẫn nguồn ngoài (không dẫn PMS API spec, HRM org directory spec, tiêu chuẩn dữ liệu, hay guideline UI).
- Do đó, toàn bộ yêu cầu đang dựa trên tri thức nội bộ/giả định nghiệp vụ của tác giả.
Primary vs secondary (trong bối cảnh yêu cầu): - Primary “nguồn sự thật” được nêu rõ: PMS là nguồn dữ liệu chính cho dữ liệu đồng bộ (BR-16).
- Tuy nhiên tài liệu chưa cung cấp bằng chứng primary như: schema PMS, danh mục lookup chuẩn, quy tắc mapping, contract API, tần suất sync, v.v.
Khoảng trống thông tin (gaps) đáng tác động tới Dev/QA/PO: - Thiếu mapping PMS → PRJ ở mức trường dữ liệu (tài liệu chỉ nói “mapping đúng”, nhưng không có bảng mapping, quy tắc merge/dedup, idempotency). - Thiếu đặc tả tích hợp HRM dù “Related Systems” có HRM (ví dụ: nguồn danh sách nhân sự, cấu trúc phòng/BU, ai là Unit Manager). - Thiếu NFR & tiêu chí nghiệm thu (hiệu năng list/search, phân trang giới hạn, bảo mật/audit log, SLA sync/rollback). - Thiếu FR/Flow riêng cho một số UI đã vẽ: màn chi tiết/lịch sử, filter nâng cao, “theo dõi tiến trình đồng bộ”, confirm dialog “02 dự án có khách hàng Mobifone…”.
Theo các hướng dẫn viết yêu cầu, các thuộc tính như rõ ràng, nhất quán, đầy đủ, kiểm chứng được là then chốt để giảm diễn giải khác nhau giữa BA/Dev/QA. [3]
Độ tin cậy và thiên vị
Mức nhất quán nội bộ (điểm mạnh): - Phân vai và phạm vi truy cập nhìn chung nhất quán giữa Actors/BR/Flow: Manager rộng nhất, Unit Manager theo phòng, Employee theo dự án được gán. - Flows Create/Update/Delete/Assign có Exception Flow thể hiện kiểm tra bắt buộc và thông báo lỗi, có nhắc rollback ở sync/update PMS.
Vấn đề độ tin cậy (do lỗi và mâu thuẫn):
Bảng dưới đây gom các “điểm lệch” quan trọng vì chúng có thể gây implement sai hoặc test sai:
Chủ đề	Bằng chứng trong tài liệu	Rủi ro
“Title” vs “Project Name”	BR-01: “Project Title Required”; Flow Create/Update thiếu Title → lỗi; Data Definition lại dùng “Project Name”	Không thống nhất thuật ngữ → mapping dữ liệu/UI/DB lệch
“Category” vs “Technologies”	BR-02: Category bắt buộc; Flow nhập “Category”; Data Definition lại có “Technologies (Lookup) – Required Yes”	Category có thể chính là Technologies nhưng chưa khẳng định → Dev/QA không biết đúng field nào
“Stage” vs “Milestone/Status”	BR-06 yêu cầu Stage; Flow thiếu Stage → lỗi; Data Definition có Milestone/Status; Wireframe form có cả “Giai đoạn/Status/Milestone”	Nguy cơ mô hình trạng thái dự án sai; báo cáo sai dimension
Heading Flow bị gắn nhầm	Trong sheet Business Flows: “II.5. Delete Project” nhưng ngay sau là Flow ID PRJ-FL-05 “Search Project”	Review/traceability sai; QA đọc nhầm luồng
Wireframe lỗi copy/paste	Màn xoá: tiêu đề/nút “Xoá danh mục” nhưng nội dung confirm “xóa dự án”	UX & thông điệp sai; dễ gây hiểu nhầm module
Wireframe lỗi công thức	Có “#VALUE!” xuất hiện trong nhiều section	Làm giảm độ “sạch” của tài liệu; khó review
Lệch chức năng so với FR	Wireframe có Filter nâng cao, Chi tiết/Lịch sử, Theo dõi tiến trình đồng bộ/Confirm trùng khách hàng… nhưng FR/Flow không đặc tả đầy đủ	Scope & nghiệm thu không rõ; dễ phát sinh tranh cãi PO/QA
Logical fallacies / rhetorical devices:
Với SRS, các lỗi lập luận tu từ ít xuất hiện; vấn đề chính không phải ngụy biện mà là mơ hồ/không nhất quán và “thiếu artefact” (cơ sở dữ liệu/contract tích hợp).
Conflicts of interest: Unknown (không có thông tin).
Thiên vị tiềm ẩn: tài liệu mặc định PMS là nguồn chính và hạn chế sửa thủ công trường PMS—đây là hướng hợp lý cho dữ liệu master, nhưng cần đặc tả rõ cơ chế override (nếu nghiệp vụ cần) để tránh “khóa cứng” gây tắc vận hành.
Hệ quả và khuyến nghị
Hệ quả nếu triển khai theo bản v1.0 hiện tại
•	Sai mô hình dữ liệu & báo cáo: nếu Stage/Milestone/Status/Progress không được chuẩn hoá, các report STAT/REP dễ sai dimension và khó đối soát.
•	Bug phân quyền/scope: rule “phạm vi phòng” phụ thuộc HRM nhưng không có nguồn dữ liệu rõ → nguy cơ employee thấy sai dự án hoặc Unit Manager gán sai người.
•	Đồng bộ PMS dễ lỗi/nhân bản dữ liệu: thiếu mapping/bảng đối chiếu trường + idempotency/dedup → sync nhiều lần có thể trùng dự án hoặc update sai trường.
•	Nghiệm thu UI lệch: wireframe có filter nâng cao/chi tiết/lịch sử/theo dõi đồng bộ nhưng FR chưa “chốt” → PO/QA có thể kỳ vọng khác Dev.
•	Xoá dữ liệu rủi ro vận hành: BR-14 “No Cascade Delete” nhưng chưa có chính sách soft-delete/archival và xử lý dữ liệu liên quan → nguy cơ phá báo cáo hoặc để dữ liệu mồ côi.
Khuyến nghị sửa tài liệu theo hướng “thực thi được”
Các tiêu chuẩn/hướng dẫn RE nhấn mạnh yêu cầu nên rõ ràng, nhất quán, và có thể kiểm chứng. [1]
1) Chuẩn hoá thuật ngữ & mô hình trường dữ liệu (bắt buộc trước khi coding):
Tạo 1 Glossary + Data Model mini xác định dứt khoát: - Tên trường (EN) + label UI (VN) + định nghĩa nghiệp vụ + nguồn (PMS/Manual) + có được edit không. - Quan hệ giữa Stage/Milestone/Status/Progress (có phải cùng một trục hay tách biệt).
2) Bổ sung/điều chỉnh FR để khớp Wireframe và nghiệm thu: - FR cho xem chi tiết dự án, xem lịch sử/sync history, lọc nâng cao, theo dõi tiến trình đồng bộ, confirm dialog trùng khách hàng (nếu thực sự là requirement). - Mỗi FR nên có tiêu chí chấp nhận (acceptance criteria) để QA test được.
3) Hoàn thiện đặc tả tích hợp PMS (để giảm rủi ro lớn nhất): - Bảng mapping PMS→PRJ từng field. - Quy tắc “record identity”: dự án được định danh bằng Project Code hay Project Internal Code? - Quy tắc update: field nào immutable; field nào override; xử lý conflict; rollback. - Quy tắc xử lý lỗi theo record và theo batch (Flow có “dừng xử lý record”, cần rõ hơn).
4) Chốt chính sách xoá & toàn vẹn dữ liệu: - Chọn soft delete hay hard delete; luồng xử lý assignment/report data; khả năng khôi phục. - Quy định rõ “No cascade delete” nghĩa là dữ liệu liên quan sẽ giữ lại hay chuyển trạng thái (inactive), và report sẽ lọc thế nào.
5) Thêm NFR tối thiểu cho vận hành & QA: - Performance: thời gian tải list/search, phân trang. - Security: audit log ai tạo/sửa/xoá/gán; quyền theo role. - Sync reliability: SLA đồng bộ; retry; cảnh báo khi fail.
Bảng mapping FR ↔ Flow ↔ Wireframe
FR	Flow liên quan	Wireframe liên quan	Nhận xét triển khai/QA
FR-01 (View list)	FL-01	I (Danh sách); II (Chi tiết)	Wireframe có “Chi tiết/Lịch sử” nhưng FR chưa tách → nên thêm FR riêng hoặc mở rộng FR-01 có tiêu chí rõ
FR-02 (Search)	FL-05	VI (Tìm kiếm & lọc)	Wireframe có filter nâng cao nhưng FR chỉ nói từ khoá
FR-03 (Create)	FL-02	III (Tạo/cập nhật)	Exception theo BR nhưng field naming chưa thống nhất
FR-04 (Update)	FL-03	III (Tạo/cập nhật)	Có rule “không sửa PMS fields” trong flow, cần UI disable rõ
FR-05 (Delete)	FL-04	IV (Xoá)	Wireframe ghi “Xoá danh mục” → cần sửa text
FR-06 (Confirm delete)	FL-04	IV (Xoá)	Nội dung confirm OK nhưng nút sai nhãn
FR-07 (Assign)	FL-06	V (Gán/cập nhật thành viên)	Cần đặc tả nguồn danh sách nhân sự (HRM?)
FR-08 (Update assignment)	FL-07	V	Cần rule khi remove member: có lưu lịch sử không?
FR-09 (View members)	FL-08	I, V	Có hiển thị thành viên ở list; cần chốt mức chi tiết (tên/email/role)
FR-10 (Sync PMS)	FL-09	I, II, VII	Wireframe có “tiến trình/theo dõi” chưa có FR/Flow rõ
FR-11 (Update from PMS)	FL-10	VII	Cần chốt trigger: webhook hay job định kỳ
FR-12/13 (Validate & error)	Nhiều flow	(chưa thể hiện rõ UI state)	Nên thể hiện UI validation states và message chuẩn hoá
Bảng Glossary/đề xuất chuẩn hoá thuật ngữ
Khái niệm	Thuật ngữ đang dùng trong file	Đề xuất chuẩn hoá (khuyến nghị)	Ghi chú nơi cần sửa
Tên dự án	Title (Flow/BR), Project Name (Data/WF), “Tên dự án” (WF)	Project Name / UI: Tên dự án	Sửa BR-01/Exception “Thiếu Title” → “Thiếu Tên dự án” nếu chọn Project Name
Danh mục/Công nghệ	Category (BR/Flow), Technologies (Data/WF), “Công nghệ” (WF)	Technologies (Lookup multi) / UI: Công nghệ	Nếu Category ≠ Technologies thì phải định nghĩa 2 lookup riêng
Giai đoạn/Cột mốc/Trạng thái	Stage (BR/Flow), Milestone/Status (Data), “Giai đoạn/Status/Milestone” (WF)	Chốt 1 mô hình: ví dụ Milestone = Giai đoạn, Status = Trạng thái, Progress = Tiến độ	Hiện tại là điểm mâu thuẫn lớn nhất cho reporting
Mã dự án	Project Code, Project Internal Code, “Mã DA”	Chốt: Internal Code là khóa nội bộ; Project Code là mã PMS/công ty	Cần quyết định định danh để sync/dedup
Phụ trách chính	Project Owner (BR), Leader (Data), “Phụ trách” (WF)	Leader/Owner / UI: Phụ trách	Nên thống nhất nói “Owner (Leader)”
BU	Business Unit (Data/WF), “BU” (WF)	Business Unit / UI: BU	OK nếu glossary chốt
AM	Account Manager (BR/Flow), AM (Data/WF)	AM (Account Manager) + định dạng (email?)	Data nói email; WF hiển thị tên—cần chốt
Độ đọc và phong cách
Tone: mô tả kỹ thuật–nghiệp vụ, phù hợp tài liệu yêu cầu nội bộ.
Clarity: nhìn chung dễ theo dõi nhờ có ID (FR/BR/FL), nhưng độ rõ bị giảm bởi: - Lỗi chính tả/biên tập (“Inital”, “liên...t”, “nghiên cứú”, “Cộng nghệ”, breadcrumb sai dấu). - Trộn VN/EN trong cùng dòng mà không có quy ước (field label vs field name vs hiển thị UI). - Wireframe dạng chữ có “#VALUE!” làm nhiễu đọc và giảm độ tin cậy.
Target readership: (suy luận) BA/Dev/QA/PO; tuy nhiên để đúng chuẩn handoff, nên bổ sung “How to read this doc” và quy ước thuật ngữ/đặt tên.
Vấn đề dịch thuật/thuật ngữ: các cụm Stage/Milestone/Status/Progress đang gây nhập nhằng, đây là vấn đề “dịch thuật nghiệp vụ” nhiều hơn ngôn ngữ; cần glossary chuẩn.
Theo NASA/INCOSE, việc dùng thuật ngữ nhất quán và viết yêu cầu theo cấu trúc giúp giảm diễn giải sai và tăng khả năng kiểm chứng. [3]
Danh sách hành động ưu tiên
Bảng dưới đây giới hạn tối đa 12 mục, phân loại P0/P1/P2, tập trung việc “chốt” để Dev/QA triển khai và nghiệm thu không tranh cãi.
Priority	Hành động	Đầu ra cụ thể	Lý do ưu tiên
P0	Chuẩn hoá Glossary + Data Model mini (Title/Project Name; Category/Technologies; Stage/Milestone/Status/Progress; Code/Internal Code)	1 trang glossary + cập nhật BR/Flow/Data/WF đồng bộ	Giảm rủi ro implement sai mô hình dữ liệu & báo cáo
P0	Sửa lỗi biên tập “blocking”: Flow heading “II.5. Delete Project” (thực tế Search), wireframe “Xoá danh mục”, “#VALUE!”, lỗi chính tả chính	SRS v1.1 “clean”	Tăng độ tin cậy, tránh QA/Dev hiểu nhầm
P0	Bổ sung FR/Flow cho Filter nâng cao (đã có trong wireframe) và chốt tiêu chí lọc	PRJ-FR-xx + PRJ-FL-xx (Filter) + acceptance criteria	Tránh scope tranh cãi; QA có chuẩn test
P0	Bổ sung FR cho View Project Detail + History/Sync History (wireframe có tab Lịch sử)	PRJ-FR-xx + cập nhật flow/wf mapping	Hiện wireframe vượt FR → dễ “rơi” khi triển khai
P0	Hoàn thiện mapping PMS → PRJ (bảng field mapping + rule update/immutable + identity/dedup + rollback)	Tài liệu mapping + update BR/Flow	Đồng bộ là rủi ro hệ thống cao nhất
P1	Chốt chính sách xoá: soft-delete/hard-delete, ảnh hưởng assignment/report, khôi phục, audit	Section “Deletion Policy” + test cases	BR-14/15 đang chung chung; dễ phá dữ liệu báo cáo
P1	Làm rõ nguồn HRM cho: phòng/BU, quyền Unit Manager, danh sách nhân sự khi gán	Spec ngắn: dữ liệu HRM + API/contract	Gán nhân sự & scope phụ thuộc org chart
P1	Thêm NFR tối thiểu: performance list/search, phân trang, audit log, SLA sync/retry/alert	NFR appendix + chỉ tiêu đo	Tăng khả năng nghiệm thu & vận hành ổn định [4]

P1	Tạo ma trận traceability FR↔BR↔Flow↔Wireframe↔Test	1 sheet Trace Matrix	Giúp QA/PO nghiệm thu theo bằng chứng, giảm “miss”
P2	Chuẩn hoá rule tìm kiếm: trường nào search, match rule, case/diacritics, giới hạn ký tự	Spec Search + test set	Hiện “từ khoá” còn mơ hồ
P2	Chuẩn hoá message lỗi/confirm dialog (đặc biệt xoá, validate, PMS-field edit)	Catalog message + location UI	Giảm lỗi UX, tăng nhất quán
P2	Chốt bộ giá trị Lookup (Milestone/Progress/Status/Technologies) + quyền quản trị danh mục	Lookup dictionary	Nền tảng cho thống kê/report nhất quán
________________________________________
[1] [2] [4] ISO/IEC/IEEE 29148:2018 - Systems and software engineering — Life cycle ...
https://www.iso.org/standard/72089.html?utm_source=chatgpt.com
[3] Definitions - International Council on Systems Engineering
https://www.incose.org/wp-content/uploads/legacy/working-groups/requirements-wg/guidetowritingrequirements/incose_rwg_gtwr_v4_summary_sheet.pdf?utm_source=chatgpt.com
