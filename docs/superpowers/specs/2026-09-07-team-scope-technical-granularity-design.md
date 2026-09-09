# Quy tắc phạm vi kỹ thuật theo Lĩnh vực, Chuyên môn và Công nghệ

Ngày: 2026-09-07. Người dùng đã duyệt triển khai trong task hiện tại bằng Claude Code.
Codex thiết kế, kiểm tra tác động và xác minh; một phiên Claude Code Sonnet thực hiện code. Không dùng sub-agent.

## Hành vi được duyệt

Trong form thêm/sửa quy tắc phạm vi của nhóm, gộp các lựa chọn kỹ thuật thành
"Theo Lĩnh vực / Chuyên môn / Công nghệ". Form này có Lĩnh vực bắt buộc,
Chuyên môn tùy chọn và Công nghệ tùy chọn. Công nghệ chỉ được chọn sau Chuyên môn.
Các loại Dự án, Khách hàng, Khu vực, SLA, Mức độ và Mặc định giữ cách nhập hiện có.

Một lần lưu tạo/cập nhật đúng một bản ghi ở mức chi tiết nhất:
- Chỉ Lĩnh vực: quy tắc ưu tiên cấp Lĩnh vực.
- Lĩnh vực + Chuyên môn: quy tắc Chuyên môn.
- Đủ ba trường: quy tắc Công nghệ.

Chuyên môn phải thuộc Lĩnh vực và Công nghệ phải thuộc Chuyên môn trong danh mục đang hoạt động.
Đổi Lĩnh vực xóa hai lựa chọn con; đổi/xóa Chuyên môn xóa Công nghệ. Hai trường tùy chọn
có lựa chọn "Không giới hạn". Trong quy tắc định tuyến, để trống là phạm vi rộng hơn,
không phải năng lực chưa khai báo của một nhân viên. Gợi ý ngắn trên form giải thích
quy tắc chỉ ưu tiên các nhóm có nhân sự đủ năng lực.

Sửa quy tắc Chuyên môn/Công nghệ cũ phải khôi phục được đầy đủ cha từ danh mục.
Không tự hạ cấp quy tắc khi danh mục mất/ngừng hoạt động hoặc đang tải; hiển thị lỗi,
giữ dữ liệu để người dùng sửa lựa chọn. Không ghi khi dữ liệu còn tải, lỗi hoặc không hợp lệ.
Có loading, lỗi và thử lại, trạng thái danh mục trống, nhãn rõ ràng, lỗi tại trường,
tóm tắt lỗi khi nhiều trường sai và khóa thao tác trong khi lưu. Lỗi lưu giữ form và lựa chọn.
Thay đội/phạm vi đang sửa trong khi request cũ còn chạy không được nhận kết quả cũ.

## Dữ liệu cũ và SharePoint

Tiếp tục dùng TSS_TeamScopes.ScopeType (Choice), ScopeValueKey (Text), Priority (Number),
IsActive (Boolean) và TeamId (Lookup). Không thêm cột. Schema đầu tiên cần đối chiếu:
.docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json.

Dùng giá trị ScopeType mới **DomainRouting** cho quy tắc Lĩnh vực mới, nhãn người dùng là
"Lĩnh vực". Giá trị **Domain** cũ là hồ sơ nhóm lịch sử, vẫn bị bỏ qua khi xếp hạng,
không chuyển đổi hay kích hoạt tự động. Cách phân biệt này triển khai yêu cầu bảo vệ
dữ liệu cũ và không phụ thuộc thứ tự triển khai app/migration.
Specialization và Technology tiếp tục dùng mã canonical hiện có.

Repository kiểm tra metadata Choice trước khi ghi DomainRouting/Specialization;
nếu lựa chọn chưa được cấu hình, trả lỗi tiếng Việt dễ hiểu và không ghi item.
Không truy vấn cột mới, không chặn đọc/quy tắc loại khác. Metadata thiếu hoặc lỗi
không được cache vĩnh viễn: lần lưu sau phải đọc lại để khôi phục sau cập nhật cấu hình.
Nếu chỉ cập nhật trạng thái/độ ưu tiên một quy tắc không đổi loại, không làm hỏng payload.

Chuẩn bị JS chạy trình duyệt cho cả hai site:
https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat
https://ctinhn.sharepoint.com/sites/TestSite
Mặc định dry-run, preflight cả hai trước mọi write, chỉ bổ sung Specialization và
DomainRouting vào Choices nếu thiếu, giữ toàn bộ choice khác, không sửa item hoặc
IsActive/Priority của dữ liệu cũ. Apply cần confirm chính xác.
Có báo cáo từng site, trạng thái hoàn tất/xác minh, hỗ trợ download JSON.
Script lặp lại sau thành công phải không có thao tác mới.
Task này chỉ tạo và kiểm thử script; không chạy ghi lên SharePoint.

## Định tuyến

Năng lực hiệu lực của thành viên vẫn là điều kiện lọc đầu tiên.
DomainRouting không biến nhóm/nhân viên thiếu Chuyên môn thành đủ điều kiện cho ticket
đã chọn Chuyên môn. Không thay TeamMemberRoutingPolicy, EmployeeCapabilityPolicy,
TeamRoutingProfilePolicy hoặc cách phân bổ của TKT.

Priority nhỏ hơn thắng trước. Mặc định gợi ý: Technology=30, Specialization=40,
DomainRouting=45. Giữ Priority tùy chỉnh và Priority đang sửa, không tự ghi đè khi đổi
lựa chọn. Khi Priority bằng nhau: Technology trước Specialization trước DomainRouting
trước Region. Project/Customer vẫn trước các mức kỹ thuật khi cùng Priority.
Cùng Priority và cùng mức giữa nhiều nhóm => định tuyến cần chọn thủ công.
Hai nhóm có cùng quy tắc kỹ thuật nhưng Priority khác nhau được phép lưu.
Trùng loại+giá trị đang hoạt động trong cùng nhóm bị chặn. Khác nhóm cùng loại+giá trị+
Priority bị chặn khi thêm/sửa; dữ liệu trùng tồn tại vẫn xử lý bằng conflict/manual.
Quy tắc Dự án/Khách hàng/... giữ cơ chế kiểm tra xung đột hiện có.

Lĩnh vực kỹ thuật được cấp cho TKT qua taxonomy gateway hiện có. Không để DomainRouting
lọt thành loại lựa chọn legacy trong listActiveRoutingScopes. Chỉ sửa adapter mapping
tối thiểu, không đổi form tạo/phân bổ ticket.

## Ràng buộc

SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8. Node >=18.17.1 <19.
Không dependency, không đổi toolchain/lockfile/env/config/packaging.
src/core/** chỉ đọc; giữ mọi thay đổi có sẵn. Không Git mutation/commit/deploy/live write.
Business rule thuần ở policy, trạng thái ở hook/ViewModel, React chỉ render/gọi contract.
Không component lồng component, không thêm thư viện/UI system.
Thực sự kiểm tra form ở 375px, 900px, 1440px bằng production components;
chỉ mock boundary danh mục/lưu. Kiểm tra bổ sung mobile landscape và reduced motion.

## Xác minh

Các ca có ý nghĩa: Domain-only lưu được một record; phục hồi edit cả ba mức;
sai/thiếu lineage bị chặn; đổi cha xóa con; tải lỗi/thử lại; danh mục trống/stale;
submit pending chống lặp; error giữ dữ liệu; đổi scope giữa hai request không nhận dữ liệu cũ.
Routing test: default và custom Priority, specificity tie, old Domain bỏ qua,
nhóm thiếu năng lực không được đề xuất dù DomainRouting có Priority cao.
Repository test: Choice thiếu/sai/lỗi không write, cập nhật metadata rồi retry thành công,
payload một bản ghi lookup đúng; migration dry-run/conflict/apply/idempotent/download.
Giữ các regression về thành viên/capability và adapter TKT.

