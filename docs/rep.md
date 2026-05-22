Báo cáo đọc và phân tích toàn bộ tài liệu SRS Excel – SRM / Reports / REP v1.0
Executive Summary
Tài liệu bạn cung cấp là SRS cấp Feature (Excel) cho dự án SCC REPORTS MANAGEMENT (SRM), module Reports, feature REP – “Quản lý báo cáo”, phiên bản 1.0 (Cover/Revision cùng ngày 25/03/2026, tác giả Triet LV/TrietLV, reviewer Quyet DN). Nội dung thực tế đặc tả chủ yếu xoay quanh Worklog (nhật ký công việc) theo tuần và cơ chế hệ thống tổng hợp Worklog thành “báo cáo tuần” để quản lý theo phạm vi Own/Department/Center (theo Feature Overview). Điểm mạnh là có cấu trúc artefact khá đầy đủ: FR → BR → Flow → Data Definition → Wireframe, đồng thời bổ sung FR-to-Task Mapping giúp dễ phân rã UI/API/Business Logic.
Rủi ro lớn nhất nằm ở không nhất quán thuật ngữ và phạm vi: tài liệu gọi “Reports” nhưng hầu hết FR/Flow/Actors nói “worklog”; wireframe lại dùng “Nhiệm vụ theo dự án”; một số bước/exception bị copy-paste sai. Đặc biệt, phần Week vừa “ISO week hoặc tuần hệ thống” (Data Definition) vừa có ví dụ W19: 17/03/26 không khớp chuẩn ISO tuần; nếu không chốt quy ước tuần sẽ gây sai thống kê và xuất báo cáo. Theo các hướng dẫn/tiêu chuẩn RE, cần nâng tính nhất quán, rõ ràng và kiểm chứng được của yêu cầu. [1]
Nhận diện tài liệu
Loại tài liệu: Software Requirement Specification (SRS), Document Level: Feature.
Định danh trên Cover - Project: SCC REPORTS MANAGEMENT (SRM) - Module: Reports - Feature Code: REP - Document Type: SRS - Doc ID: SRM_SRS_Feature_Reports - Version: 1.0 - Date: 2026-03-25 - Created: Triet LV - Reviewer: Quyet DN
Revision - Rev 1.0 - Date 2026-03-25 - Author: TrietLV - Change: “Inital version” (lỗi chính tả “Initial”)
Audience (độc giả mục tiêu): unknown (không nêu rõ trong file).
Mục đích: ghi trong Feature Overview: đảm bảo việc tạo/lưu trữ/khai thác báo cáo tập trung, nhất quán và có thể tổng hợp theo nhiều chiều (dự án/khách hàng/nhân sự).
Giả định đang phải làm rõ: Tài liệu đặt tên feature là “Quản lý báo cáo”, nhưng nhiều nội dung đặc tả thực tế là Worklog theo tuần + báo cáo tuần; cần chốt định nghĩa “báo cáo” trong SRM (worklog entry hay weekly report).
Tổng quan các sheet (mục lục thực tế của file) | Sheet | Vai trò | Nhận xét nhanh | |---|---|---| | 1. Cover | Định danh | Đầy đủ metadata file | | 2. Revision | Kiểm soát phiên bản | 1 dòng revision | | 3. Feature Overview | Mô tả, scope, actors | In-scope có “tìm kiếm & lọc”, nhưng FR/Task chưa bao phủ đầy đủ phần “lọc” | | 4. Actors | Vai trò | Nhiều dòng mô tả “worklog” (không phải “report”) | | 5. Functional Requirements | FR + FR-to-Task Mapping | FR thực tế mô tả worklog/plan/weekly report, không có FR riêng cho “download/export” | | 6. Business Rules | BR | Rõ các rule bắt buộc, effort range, scope theo role | | 7. Business Flows | Flow | Flow đầy đủ CRUD/search + Generate/View weekly report, nhưng có lỗi nội dung (message/đối tượng xoá) | | 8. Data Definition | Data dictionary | Có WorkLog + Plan + Reports; Week “ISO week hoặc tuần hệ thống” (mơ hồ) | | 9. Wireframe | UI mock | Có danh sách worklog + danh sách báo cáo + filter + download + form (ảnh) | | SCC- Monthly report template | Template xuất báo cáo | Template có công thức tham chiếu “Phụ lục 01” không tồn tại trong file (phụ thuộc thiếu) |
Cấu trúc và luận điểm chính
Thesis (luận điểm trung tâm suy ra từ Feature Overview + FR/Flow):
Xây dựng REP để nhân sự ghi nhận worklog theo tuần; hệ thống dùng worklog để tổng hợp báo cáo tuần theo nhân viên và cho phép xem theo phạm vi Own/Department/Center, phục vụ theo dõi tiến độ và hỗ trợ ra quyết định.
Trục lập luận và bằng chứng nội tại theo artefact - Feature Overview khẳng định mục tiêu và scope: CRUD/xem/tìm kiếm & lọc; xem theo phạm vi; dữ liệu tham chiếu chỉ đọc; liên quan HRM/PMS. - FR (21 mục) mô tả hành vi hệ thống: xem worklog theo tuần/scope, CRUD worklog, chọn loại hoạt động (Project/Học tập/Hội thảo/Khác), xử lý Plan cho loại không phải Project, validate, và system aggregate thành weekly report. - BR (18 mục) ràng buộc bắt buộc (week/activity type/description), logic type=project vs non-project, effort 0.5–7, phân quyền, dữ liệu tham chiếu chỉ đọc. - Flow (7 luồng) mô tả chi tiết CRUD/search + generate/view weekly report. - Data Definition định nghĩa ba entity: WorkLog, Plan, Reports (báo cáo tuần). - Wireframe mô tả màn danh sách worklog (theo tab loại hoạt động), danh sách báo cáo, bộ lọc, tải xuống, và form tạo/cập nhật (dạng ảnh UI).
Xuất nội dung chính bắt buộc
Cover & Revision (tóm tắt) - Cover thể hiện: SRM / Reports / REP / SRS Feature / v1.0 / Date 25/03/2026 / Created Triet LV / Reviewer Quyet DN. - Revision: Rev 1.0 – 25/03/2026 – TrietLV – “Inital version”.
Danh sách FR (REP-FR-01…21) | FR ID | Mô tả (nguyên nghĩa) | Actor | |---|---|---| | REP-FR-01 | Xem danh sách worklog theo tuần và phạm vi truy cập | Employee; Unit Manager; Manager | | REP-FR-02 | Tìm kiếm worklog theo từ khoá | Employee; Unit Manager; Manager | | REP-FR-03 | Tạo mới worklog | Employee | | REP-FR-04 | Chỉnh sửa worklog của bản thân | Employee | | REP-FR-05 | Xoá worklog của bản thân | Employee | | REP-FR-06 | Xác nhận trước khi xoá worklog | Employee | | REP-FR-07 | Chọn tuần cho worklog | Employee | | REP-FR-08 | Chọn loại hoạt động (Project / Học tập / Hội thảo / Khác) | Employee | | REP-FR-09 | Hiển thị form tương ứng theo loại hoạt động | System | | REP-FR-10 | Chọn Project khi Activity Type = Project | Employee | | REP-FR-11 | Tự động lấy danh mục công nghệ, giai đoạn, trạng thái từ Project | System | | REP-FR-12 | Chọn hoặc tạo Plan khi Activity Type ≠ Project | Employee | | REP-FR-13 | Nhập thông tin Plan (Tiêu đề, Nội dung, Danh mục công nghệ, Giai đoạn, Trạng thái, Ngày kết thúc) | Employee | | REP-FR-14 | Nhập thời gian thực hiện (effort) | Employee | | REP-FR-15 | Nhập mô tả công việc đã thực hiện | Employee | | REP-FR-16 | Nhập thông tin bổ sung (kế hoạch tiếp theo, rủi ro, đề xuất) | Employee | | REP-FR-17 | Validate dữ liệu worklog trước khi lưu | System | | REP-FR-18 | Hiển thị thông báo lỗi khi dữ liệu không hợp lệ | System | | REP-FR-19 | Hiển thị worklog theo phạm vi (Own / Department / Center) | System | | REP-FR-20 | Tổng hợp worklog thành báo cáo tuần theo nhân viên | System | | REP-FR-21 | Cho phép người dùng xem báo cáo tuần | Unit Manager; Manager |
Danh sách BR (REP-BR-01…18) - Nhóm bắt buộc/validation: Week required, activity type required, project required cho type=project, plan required cho non-project, effort range 0.5–7, description required… - Nhóm phân quyền/scope: Employee chỉ CRUD own, Unit Manager xem phòng, Manager xem trung tâm. - Nhóm dữ liệu tham chiếu: Project/Customer/Category chỉ đọc và phải tồn tại. - Nhóm tổng hợp: weekly report được tổng hợp tự động từ worklog.
Danh sách Flow (REP-FL-01…07) | Flow ID | Tên luồng | Actor | Mục tiêu | |---|---|---|---| | REP-FL-01 | View Worklog List | Employee; Unit Manager; Manager | Xem danh sách theo scope | | REP-FL-02 | Create Worklog | Employee | Tạo worklog theo tuần/type | | REP-FL-03 | Update Worklog | Employee | Sửa worklog own | | REP-FL-04 | Delete Worklog | Employee | Xoá worklog own + confirm | | REP-FL-05 | Search Worklog | Employee; Unit Manager; Manager | Search theo từ khoá trong scope | | REP-FL-06 | Generate Weekly Report | System | Tổng hợp worklog → báo cáo tuần | | REP-FL-07 | View Weekly Report | Unit Manager; Manager (nhưng flow detail lại có Employee) | Xem báo cáo tuần + chi tiết |
Data Definition (tóm tắt) - WorkLog: Id, Employee, Week, Activity Type, Project, Plan, Category, Phase, Status, Effort, Scope, Description, Next Plan, Risk, Recommendation, Created At, Updated At. - Plan: Id, Title, Content, Activity Type (non-project), Category, Phase, Status, End Date, Created By/At, Updated At. - Reports (báo cáo tuần): Id, Week, Employee, Department, Project Count, Learning-Count, Seminar-Count, Other-Count, Total Worklog, Updated At.
Wireframe summary (tóm tắt theo phần) - Danh sách worklog/nhiệm vụ theo dự án: có tab loại hoạt động, cột Phase/Status/Scope/Duration/Description; có chỉ dấu “worklog có rủi ro”. - Danh sách báo cáo: tổng hợp số lượng & thời lượng theo loại hoạt động. - Bộ lọc: lọc theo phòng, nhân viên, loại hoạt động, dự án, giai đoạn, trạng thái, phạm vi. - Tải xuống báo cáo: chọn tuần, tham chiếu template “SCC- Monthly report template”.
Wireframe (Mobile) – Form tạo “báo cáo/worklog” theo tuần

Phương pháp và nguồn
“Phương pháp” thể hiện qua cách đặc tả yêu cầu Tài liệu dùng cấu trúc artefact phổ biến trong requirements engineering: FR, BR, Flow, Data Definition, Wireframe và thêm FR-to-Task Mapping. Cách tổ chức này phù hợp định hướng tiêu chuẩn ISO/IEC/IEEE 29148 về việc xác định “information items” và nội dung artefact cần có trong quy trình yêu cầu. [2]
Nguồn dữ liệu & trích dẫn trong tài liệu - Tài liệu không trích dẫn nguồn ngoài (không có link/quy chuẩn HRM/PMS, quy tắc phân quyền tổ chức, danh mục lookup chuẩn, hay đặc tả xuất báo cáo). - “Nguồn” thực tế là tri thức nội bộ được chuyển thành BR/Flow/Data Definition.
Primary vs secondary (theo nghĩa “nguồn sự thật nghiệp vụ”) - Dữ liệu tham chiếu Project/Customer/Category được xác định là read-only và “phải tồn tại trong SRM” (BR-14/15) ⇒ SRM (hoặc module liên quan) đang là primary cho các lookup khi REP sử dụng. - Tuy nhiên Feature Overview nêu Related Systems: HRM, PMS ⇒ có khả năng SRM lại nhận master từ HRM/PMS (primary thực sự nằm ngoài), nhưng file REP không mô tả cơ chế sync/cập nhật/khóa dữ liệu ⇒ primary/secondary hiện mơ hồ.
Khoảng trống (gaps) quan trọng cần chốt để Dev/QA triển khai đúng 1) Định nghĩa Week mơ hồ và ví dụ không khớp ISO
Data Definition ghi “Week (ISO week hoặc tuần hệ thống)” nhưng wireframe có “W19: 17/03/26” (trong khi theo logic ISO week, ngày 17/03/2026 không tương ứng tuần 19). Nếu chọn ISO week, cần thống nhất quy tắc tuần (tuần bắt đầu thứ Hai, week 1 chứa Thursday đầu năm…). [3]
2) Thiếu FR/Flow cho “lọc” và “tải xuống” dù wireframe và in-scope có
In Scope nêu “tìm kiếm và lọc”, wireframe có bộ lọc chi tiết và màn tải xuống; nhưng FR list không có FR riêng cho Filter/Export, và FR-to-Task Mapping cũng không có task tương ứng ⇒ có rủi ro “lọc/tải xuống” bị coi là ngoài scope khi build/acceptance.
3) Thiếu định nghĩa danh mục lookup
Category/Phase/Status/Scope đều là Lookup (Categories) nhưng không có danh sách giá trị, nguồn master, rule mapping từ Project/Plan, và cơ chế thay đổi.
4) Template báo cáo tháng phụ thuộc sheet không tồn tại
Sheet “SCC- Monthly report template” có công thức tham chiếu “[1]Phụ lục 01” nhưng file không có sheet này ⇒ template không tự chạy nếu không có phụ lục/nguồn dữ liệu; cần chốt cách sinh “Phụ lục 01” hoặc nhúng dữ liệu vào template khi export.
5) Thiếu NFR & tiêu chí nghiệm thu
Không có yêu cầu về hiệu năng (phân trang, tải theo tuần, tải theo scope), audit log (ai sửa/xoá), bảo mật, retention, và tiêu chí accept cho báo cáo tuần/báo cáo tải xuống. ISO/IEC/IEEE 29148 nhấn mạnh nội dung artefact yêu cầu và tính đầy đủ để hỗ trợ vòng đời. [2]
Độ tin cậy và thiên vị
Kiểm tra tính chính xác & nhất quán nội bộ (các lỗi “đinh” ảnh hưởng triển khai) Bảng dưới đây đối chiếu các điểm mâu thuẫn/lỗi có nguy cơ tạo bug hoặc tranh cãi nghiệm thu:
Chủ đề	Bằng chứng trong tài liệu	Rủi ro thực thi
“Reports” vs “Worklog” vs “Nhiệm vụ theo dự án”	Feature name “Quản lý báo cáo”, nhưng FR/Flow/Actors dùng “worklog”; wireframe sidebar ghi “Nhiệm vụ theo dự án”	Team hiểu sai đối tượng dữ liệu: “report record” hay “worklog entry”
Own vs Assigned	Feature Overview/FR-19 dùng Own; Flow View list step lại ghi “Assigned / Department / Center”	Sai logic scope; lỗi phân quyền và lọc dữ liệu
Quyền xem báo cáo tuần	FR-21 actor: Unit Manager; Manager. Flow overview: Unit Manager; Manager. Nhưng Flow detail REP-FL-07 lại ghi actor gồm cả Employee	Có/không cho Employee xem báo cáo tuần sẽ ảnh hưởng UI và API phạm vi
Delete Worklog bị “lọt” từ ngữ “Báo cáo”	REP-FL-04 step ghi “Xoá Báo cáo khỏi hệ thống”, exception ghi “Lỗi khi xoá Báo cáo”	Copy/paste làm mơ hồ đối tượng xoá; QA có thể viết test case sai
Message lỗi sai ngữ nghĩa	REP-FL-02 exception: thiếu Plan (BR-08) nhưng message lại “Thời gian không hợp lệ”	UX sai và QA khó xác định expected message
“Week” và ví dụ tuần	Data Definition nói ISO week; wireframe có W19 cho 17/03/26	Sai số tuần ⇒ sai báo cáo, sai export, sai tổng hợp
Template tham chiếu “Phụ lục 01” không có	Monthly template có công thức COUNTIF/COUNTIFS trỏ “[1]Phụ lục 01”	Export không chạy nếu không sinh phụ lục tương ứng
Đánh giá theo tiêu chí “yêu cầu tốt” Các hướng dẫn như NASA (Appendix C) và INCOSE GtWR nhấn mạnh yêu cầu cần nhất quán thuật ngữ, rõ ràng, và có thể kiểm chứng. Ở tài liệu REP, nhiều nội dung vẫn “đọc được” nhưng chưa đủ verifiable/consistent do mâu thuẫn naming, thiếu FR cho filter/export, và week definition mơ hồ. [4]
Logical fallacies / rhetorical devices Vì đây là SRS, ngụy biện tu từ không phải vấn đề chính; rủi ro trọng tâm là mơ hồ, thiếu nhất quán, thiếu tiêu chí kiểm thử và thiếu artefact phụ trợ (mapping/lookup/template input).
Conflicts of interest - Không có thông tin về xung đột lợi ích trong file ⇒ unknown.
Thiên vị tiềm ẩn (bias) - Thiết kế nhấn mạnh theo dõi worklog theo tuần và tổng hợp báo cáo theo nhân viên để quản trị. Điều này có thể tạo “bias quản trị” (ưu tiên khả năng quan sát của quản lý hơn trải nghiệm ghi nhận của nhân viên) nếu không bổ sung yêu cầu về minh bạch, quyền riêng tư, và mục đích sử dụng dữ liệu (nội dung này hiện chưa có trong tài liệu).
Hệ quả và khuyến nghị
Hệ quả nếu triển khai theo bản v1.0 hiện tại - Sai báo cáo do Week không thống nhất: nếu hệ thống hiểu ISO week nhưng UI/logic nhập liệu dùng tuần “tự đặt”, kết quả tổng hợp theo tuần sẽ lệch, export theo tuần/tháng sẽ sai. - Rủi ro sai phân quyền: mismatch Own/Assigned và actor của View Weekly Report có thể dẫn tới lỗi lộ dữ liệu hoặc thiếu dữ liệu. - Scope creep/đứt gãy nghiệm thu: wireframe có Filter/Download nhưng FR/Tasks không có; Dev có thể không làm, PO/QA lại kỳ vọng có. - Template export không chạy: tham chiếu sheet “Phụ lục 01” không tồn tại làm template phụ thuộc thiếu.
Khuyến nghị sửa đổi tài liệu theo hướng “thực thi được” 1) Chốt từ điển thuật ngữ (Glossary) + “khái niệm dữ liệu” (Conceptual Model) - Định nghĩa chuẩn: Worklog là gì? Weekly Report là gì? “Báo cáo” trong menu là Worklog list hay Weekly report list? - Chuẩn hóa các nhãn UI: “Nhật ký công việc” / “Nhiệm vụ theo dự án” / “Danh sách báo cáo” để không mâu thuẫn. - Theo NASA, dùng thuật ngữ nhất quán trong yêu cầu giúp giảm hiểu sai. [5]
2) Chốt quy tắc Week và cập nhật đồng bộ trong Data/Flow/Wireframe - Quyết định rõ: dùng ISO 8601 week hay “tuần hệ thống”. - Nếu chọn ISO week: mô tả tuần bắt đầu thứ Hai, quy tắc week 1; cập nhật ví dụ wireframe. [3]
3) Bổ sung FR/Flow/Task cho Filter & Download/Export - Tách rõ: Filter worklog (theo nhân viên/phòng/type/project/phase/status/scope/risk) và Export báo cáo (theo tuần/tháng, format). - Đưa vào FR-to-Task Mapping để Dev/QA có “contract” nghiệm thu.
4) Hoàn thiện template export và dữ liệu đầu vào - Nếu “Monthly report template” là output mục tiêu: cần mô tả cách sinh dữ liệu “Phụ lục 01” (hoặc nhúng bảng phụ lục ngay trong file xuất). - Chốt mapping: worklog/weekly report aggregate → các trường trong template (đếm theo trạng thái, BU, nhóm…).
5) Bổ sung NFR tối thiểu ISO/IEC/IEEE 29148 nhấn mạnh nội dung artefact yêu cầu; với REP nên bổ sung tối thiểu: performance list/search/filter, audit log CRUD, retention dữ liệu, bảo mật theo vai trò, và tiêu chí verifiable cho aggregate tuần. [2]
Bảng mapping FR ↔ Flow ↔ Wireframe
FR	Flow liên quan	Wireframe liên quan	Ghi chú kiểm thử/thiếu
FR-01 (view list theo tuần & scope)	FL-01	I (Danh sách worklog)	Wireframe có tab theo type + cột scope/phase/status; cần tiêu chí phân trang/thứ tự
FR-02 (search)	FL-05	I (Tìm kiếm) / II (Tìm kiếm báo cáo)	Search cho worklog vs search cho báo cáo tuần: hiện tài liệu chưa tách rõ
FR-03 (create worklog)	FL-02	III (form – ảnh)	Có UI mobile tạo “Lưu báo cáo”
FR-04 (update worklog)	FL-03	III (form – ảnh)	Có UI mobile “Cập nhật báo cáo”
FR-05 (delete)	FL-04	I (hành động xoá)	Flow dùng từ “Báo cáo” → cần sửa
FR-06 (confirm delete)	FL-04	I (popup xác nhận)	Cần chốt text/message
FR-07 (chọn tuần)	FL-02/FL-03	III	Week chưa chốt ISO hay custom
FR-08 (chọn activity type)	FL-02/FL-03	I (tabs) + III	UI có “Dự án/Học tập/Hội thảo/Khác”
FR-09 (render form theo type)	FL-02/FL-03	III	Chưa thấy đặc tả form non-project (plan) trong wireframe text; có thể nằm trong ảnh khác nhưng chưa mô tả
FR-10 (chọn project khi type=project)	FL-02/FL-03	III	Có dropdown dự án trong ảnh
FR-11 (auto-fill từ project)	FL-02/FL-03	(không thể hiện rõ)	Cần chỉ rõ field nào auto-fill, UI khóa/cho sửa?
FR-12 (chọn/tạo plan)	FL-02/FL-03	(chưa thấy rõ)	FR-to-task mapping có “Create Plan UI/API”, nhưng wireframe phần plan chưa “đọc được” bằng text
FR-13 (nhập plan fields)	FL-02/FL-03	(chưa thấy rõ)	Cần mock/field list cho plan UI
FR-14 (effort)	FL-02/FL-03	I/II (duration) + III	Unit effort là giờ/ngày? (mơ hồ)
FR-15 (description)	FL-02/FL-03	I (mô tả) + III	OK
FR-16 (next plan/risk/recommendation)	FL-02/FL-03	III + I (risk indicator)	Wireframe có logic “worklog có rủi ro”, cần rule hiển thị
FR-17/18 (validate & show error)	FL-02/FL-03	(chưa mô tả UI error state)	Cần catalog lỗi, nơi hiển thị
FR-19 (apply scope)	FL-01/FL-07	I/II	Mismatch “Own vs Assigned” cần chốt
FR-20 (aggregate weekly report)	FL-06	II (Danh sách báo cáo)	Step 6 flow “Lưu hoặc dữ liệu…” thiếu
FR-21 (view weekly report)	FL-07	II	Actor mismatch: FR vs Flow detail
Glossary và đề xuất chuẩn hoá thuật ngữ
Thuật ngữ hiện có	Đang xuất hiện ở đâu	Vấn đề	Đề xuất chuẩn hoá
“Report/Quản lý báo cáo”	Cover/Overview	Mơ hồ vì phần lớn mô tả “worklog”	Chốt: REP quản lý Worklog và sinh Weekly Report (2 entity)
“Worklog/Nhật ký công việc”	FR/Flow	Phù hợp CRUD nội dung	Dùng “Worklog” là bản ghi đầu vào
“Nhiệm vụ theo dự án”	Wireframe sidebar	Khác tên menu trong flow (“Nhật ký công việc”)	Chuẩn hoá 1 tên menu duy nhất trên toàn tài liệu
Own vs Assigned	Overview/FR vs Flow	Sai logic phạm vi	Quyết định: Own = worklog của chính mình; Assigned chỉ dùng nếu có cơ chế giao việc (hiện chưa có)
Week (ISO week hoặc tuần hệ thống)	Data Definition	Mơ hồ; ví dụ UI không khớp	Chốt ISO 8601 week hoặc mô tả rõ “tuần hệ thống”
Category/Phase/Status/Scope	Data Definition/Wireframe	Chưa có bộ giá trị	Bổ sung danh mục values + nguồn master + mapping từ Project/Plan
“Báo cáo tuần” vs “Báo cáo tháng (template)”	Flow/Data vs Template sheet	2 cấp báo cáo khác nhau, chưa nối	Bổ sung requirement export: weekly → monthly template (nếu có) hoặc tách template sang module khác
Mermaid flowchart luồng chính (CRUD + tổng hợp + tải xuống)
flowchart TD
  U[Employee] --> L[View Worklog List theo tuần & scope]
  U --> C[Create Worklog]
  U --> E[Edit Worklog]
  U --> D[Delete Worklog + Confirm]

  L --> S[Search trong scope]
  L --> F[Filter nâng cao (wireframe)]
  C --> V[Validate theo BR]
  E --> V
  V -->|OK| SAVE[Lưu Worklog]
  V -->|Error| ERR[Hiển thị lỗi]

  SAVE --> G[System Generate Weekly Report]
  G --> R[Weekly Report Data]

  M[Unit Manager/Manager] --> VR[View Weekly Report theo scope]
  VR --> R

  VR --> EX[Download/Export (wireframe)]
  EX --> TPL[SCC Monthly report template]
Độ đọc và phong cách
Tone: tài liệu định hướng triển khai (BA/Dev/QA-friendly), dùng mẫu câu ngắn trong FR/BR, flow có step rõ.
Clarity (độ rõ): mức trung bình; dễ đọc theo cấu trúc, nhưng giảm mạnh bởi: - Mâu thuẫn thuật ngữ “report vs worklog vs nhiệm vụ theo dự án”. - Nhiều lỗi copy/paste trong Flow (đối tượng “báo cáo” trong delete worklog; message sai ngữ nghĩa). - Lỗi hiển thị “#VALUE!” trong wireframe text. - Lỗi chính tả: “Inital”, “Learnig-Count”, “Updated At\t”.
Target readership: chưa ghi rõ (unknown), nhưng cấu trúc cho thấy nhắm đến BA/Dev/QA/PO. Theo NASA và INCOSE, yêu cầu viết tốt cần nhất quán thuật ngữ và kiểm chứng được; để phục vụ QA/PO tốt hơn, nên bổ sung acceptance criteria và catalog lỗi. [6]
Vấn đề dịch thuật: trộn VN/EN là chấp nhận được trong SRS, nhưng cần quy ước:
- EN cho field name (Data Definition/API),
- VN cho label UI/Wireframe,
- và map 1–1 trong glossary để tránh hiểu sai.
Danh sách hành động ưu tiên
Giới hạn 12 mục, phân loại P0/P1/P2, ưu tiên theo rủi ro “lệch hiểu → lệch build → lệch nghiệm thu”.
Priority	Hành động	Đầu ra mong muốn	Lý do
P0	Chốt định nghĩa REP: Worklog là bản ghi; Weekly Report là dữ liệu tổng hợp; thống nhất tên menu	1 trang Glossary + cập nhật Overview/FR/Flow/Wireframe	Tránh hiểu sai “report vs worklog” (lỗi nền)
P0	Chốt quy tắc Week (ISO 8601 hay tuần hệ thống) và sửa toàn bộ ví dụ/UI/logic	Spec Week + sửa Data Definition + sửa wireframe mẫu	Tránh sai thống kê/báo cáo theo tuần [3]

P0	Sửa lỗi Flow “blocking”: own/assigned, actor view report, message thiếu plan bị ghi sai, delete worklog dùng từ “báo cáo”…	Flow v1.1 sạch + expected messages chuẩn	Giảm bug & giảm tranh cãi nghiệm thu
P0	Bổ sung FR/Flow/Task cho Filter và Download/Export (đang có trong wireframe + in-scope)	REP-FR-xx (Filter/Export) + task mapping UI/API/BL	Đóng scope, QA test được
P0	Hoàn thiện template export: làm rõ “Phụ lục 01” là gì, sinh từ đâu, mapping dữ liệu	Spec Export + phụ lục dataset + template chạy được	Tránh export không dùng được
P1	Chuẩn hoá bộ giá trị Lookup (Category/Phase/Status/Scope) + rule mapping từ Project/Plan + quyền quản trị	Lookup dictionary + rule update	Nền tảng cho báo cáo đúng và nhất quán
P1	Xác định rõ nguồn dữ liệu HRM/PMS cho Department/Employee/Project và rule “phạm vi phòng/trung tâm”	Access matrix + data source contract	Tránh lỗi phân quyền/lộ dữ liệu
P1	Bổ sung NFR tối thiểu: performance list/search/filter, phân trang, audit log CRUD, retention	NFR appendix + chỉ tiêu đo	Tăng khả năng vận hành & nghiệm thu [7]

P1	Chuẩn hoá quy tắc Effort (đơn vị giờ/ngày? 0.5–7 là gì) và tổng hợp thời lượng	Spec Effort + test cases	Tránh sai tổng hợp báo cáo
P2	Chuẩn hoá catalog lỗi & UI states (hiển thị lỗi ở đâu, text nào)	Error/message catalog	QA dễ viết test, UX nhất quán
P2	Rà soát & sửa lỗi chính tả/format: “#VALUE!”, “Learnig-Count”, “Updated At\t”, “Inital”…	SRS v1.1 “clean”	Tăng độ tin cậy tài liệu
P2	Tách rõ “báo cáo tuần” và “báo cáo tháng” (nếu cả hai đều cần) hoặc đưa template tháng sang module khác	Decision log + cập nhật scope	Giảm chồng chéo phạm vi, tránh scope creep
________________________________________
[1] [2] [7] ISO/IEC/IEEE 29148:2018 - Systems and software engineering — Life cycle ...
https://www.iso.org/standard/72089.html?utm_source=chatgpt.com
[3] What Is ISO 8601? - timeanddate.com
https://www.timeanddate.com/calendar/what-is-iso-8601.html?utm_source=chatgpt.com
[4] [5] [6] Appendix C: How to Write a Good Requirement - NASA
https://www.nasa.gov/reference/appendix-c-how-to-write-a-good-requirement/?utm_source=chatgpt.com
