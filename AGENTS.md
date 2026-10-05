## Code exploration policy (2026-09-23)

- GitNexus is disabled for this project by user request. Do not invoke its MCP tools, CLI, hooks, or indexer, and do not install or re-enable it unless the user explicitly requests it.
- This policy supersedes all older GitNexus requirements in project rules, workflows, skills, and historical documents. Skip those steps without treating their absence as a blocker.
- Use direct source reads, `rg`, and Git diffs to inspect callers, assess change scope, and choose targeted verification. Preserve other applicable project guidance.
- Existing GitNexus indexes and skill files are retained as inactive artifacts; their presence does not authorize using GitNexus.

# Hướng dẫn làm việc trong CTIN-TSS

## Phạm vi

File này áp dụng cho toàn bộ repository.

Khi người dùng yêu cầu triển khai hoặc sửa code/UI trong CTIN-TSS, hoặc giao task cho Antigravity/Claude Code, đọc [coding-task-runner](C:/Users/ASUS/.agents/skills/coding-task-runner/SKILL.md#execution-priorities) và áp dụng mục **Execution priorities** cùng các yêu cầu liên quan để Codex chọn công cụ/model và kiểm tra kết quả. Ưu tiên công cụ/model người dùng chỉ định. Chỉ tái sử dụng hướng dẫn đã đọc khi nội dung vẫn có trong ngữ cảnh và còn hiệu lực; không dựa vào việc nhớ cuộc chat ở phiên trước.

## Tổng quan

- Hệ thống sử dụng SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8 và Gulp/SPFx build pipeline.
- `src/core` chứa thành phần và hạ tầng dùng chung.
- `src/features` chứa mã nguồn theo từng nghiệp vụ.
- `src/webparts` là điểm khởi tạo và tích hợp SPFx.

## Kiến trúc

- Tuân theo luồng trách nhiệm `Page/Component → ViewModel → Service → Repository`.
- Tránh tạo phụ thuộc trực tiếp giữa các feature.
- Chỉ đặt mã dùng chung thực sự trong `src/core`.
- Ưu tiên tái sử dụng `src/core/ui`, hooks và helpers trước khi tạo thành phần tương đương.
- Repository chỉ phụ trách truy vấn, mapping và lưu trữ dữ liệu; tách OData query builder, mapper hoặc serializer khi các trách nhiệm này phát triển độc lập.
- Service điều phối một use case; business rule, RBAC và workflow rule thuần phải được tách thành policy khi có thể kiểm thử độc lập.
- Khi service hoặc repository đạt khoảng 250 dòng hoặc chứa nhiều nhóm trách nhiệm, phải đánh giá tách file theo trách nhiệm; đây là ngưỡng review mềm, không phải hard cap.
- Không chia file theo tên chung chung như `ServicePart1` hoặc `RepositoryPart2`, và không tạo thư mục kiến trúc rỗng khi chưa có nội dung.
- Xem hướng dẫn chi tiết tại `.docs/knowledge/architecture/feature-code-architecture.md`.

## React và giao diện

- Giữ tương thích React 17 và Fluent UI v8.
- Không đưa pattern React 18/19 hoặc UI/state library mới vào khi chưa được yêu cầu.
- Không khai báo React component bên trong một React component khác.
- Thiết kế giao diện cho mọi tính năng mới hoặc thay đổi giao diện phải responsive theo ít nhất 3 breakpoint:
  - mobile: `<= 768px`
  - tablet: `769px - 1024px`
  - desktop: `>= 1025px`
  - bắt buộc có test layout/checkpoint cho cả 3 nhóm kích thước trên (ưu tiên stack layout trên mobile khi cần).

## UI delivery rules

- Reuse the existing `src/core/ui`, hooks, and design tokens before creating a TKT-local equivalent; `src/core` is strictly read-only.
- Keep the established light operational visual language: restrained blue primary actions, white content surfaces, subtle borders, visible status text, and Fluent UI v8 icons. Do not introduce a new design system, dark theme, font, or UI library without explicit approval.
- The light Fluent theme is pinned once at the web part root (`src/webparts/tss/Tss.tsx`, `lightTheme` passed to `ThemeProvider`) so a dark SharePoint site or Teams theme loaded by the host does not recolor Fluent components; unstyled Fluent text such as `<Text>` would otherwise render white on white content surfaces. Keep all feature UI rendered inside that provider; do not remove it or mount UI outside it.
- Every data screen must provide loading, error with retry where a retry callback exists, and empty states. Forms require visible labels, local validation messages, a validation summary for multi-field failures, and disabled/loading submit feedback.
- Keep workflow and RBAC decisions outside React components. UI renders only the actions and options provided by its ViewModel or injected contract; Pages, Components, and ViewModels must not construct repositories or use SharePoint internal field names.
- Do not use color as the only status signal. Icon-only controls need an accessible name, keyboard focus must remain visible, and consequential actions must use confirmation.

## Cấu hình môi trường

- Được phép chỉnh sửa `.env` và `.env.staging` khi cấu hình tên bảng hoặc SharePoint List.
- Giữ tên biến đồng bộ giữa hai file; giá trị có thể khác theo môi trường.
- Không lưu mật khẩu, token, client secret hoặc thông tin nhạy cảm trong hai file.
- Khi đổi tên biến môi trường, cập nhật toàn bộ nơi sử dụng tương ứng.
- Không sửa trực tiếp `src/config/EnvConfig.ts`; chỉnh file môi trường rồi để Gulp sinh lại file này.

## Excel và spreadsheet

- Trước mọi tác vụ đọc, tạo hoặc chỉnh sửa Excel/CSV/TSV, đọc và tuân theo `.docs/spreadsheets/README.md`.
- Đặt toàn bộ builder, workbook trung gian, log, preview và artifact kiểm tra dưới `.docs/spreadsheets/tasks/<task-id>/`; không tạo workspace Excel tại `outputs/` hoặc `.tmp/` ở repository root.
- Nếu công cụ spreadsheet bắt buộc tạo `outputs/<thread-id>/`, chạy công cụ từ thư mục `work/` của task để đường dẫn đó vẫn nằm dưới `.docs/spreadsheets/`.
- Workbook tại đường dẫn người dùng chỉ định là bản bàn giao chính; không tự ý đổi tên hoặc di chuyển workbook đó.
- Chỉ dùng `node_modules` dạng junction tạm trong task khi cần và phải gỡ junction sau khi hoàn tất; không sao chép dependency vào `.docs/`.

## SharePoint

- Dùng `.docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json` làm tài liệu tham chiếu đầu tiên để kiểm tra tên SharePoint List/bảng, internal field name và kiểu cột trước khi đọc hoặc ghi dữ liệu.
- Xác minh internal field name thay vì suy ra từ display name.
- Xác minh payload cho lookup, person, date và choice trước khi ghi dữ liệu.
- Khi đọc cột Lookup hoặc User/Person, bắt buộc chọn thuộc tính con trong `$select` (vd: `Field/Id`, `Field/Title`) và khai báo `$expand=Field` để tránh lỗi 400 Bad Request. Khi đọc KHÔNG dùng `ensureUser`.
- Khi ghi (create/update) cột User/Person từ Email/UPN, bắt buộc gọi `ensureUser(email)` lấy Site User ID dạng số nguyên để ghi vào `FieldNameId`.
- Khi phân giải Họ và tên nhân viên HRM, luôn ưu tiên cột `Title` của `LST_Employees` (chứa tiếng Việt có dấu) trước `Account.Title` (User Profile không dấu).
- Với list lớn, tránh truy vấn không giới hạn và không dùng toán tử OData `ne`.
- Không đặt `$top >= 5000`; dùng kích thước trang nhỏ hơn và đi tiếp bằng `nextLink`.

## Quy tắc thay đổi

- Đọc file liên quan trước khi sửa; giữ cấu trúc thư mục, cách đặt tên và pattern hiện có.
- Không làm mất hoặc ghi đè thay đổi có sẵn trong worktree.
- Không refactor ngoài phạm vi yêu cầu.
- Không thêm dependency khi không cần thiết.
- Không cập nhật lockfile nếu dependency không thay đổi.
- Không thay build tool, package manager, phiên bản Node hoặc file đóng gói khi chưa có yêu cầu rõ ràng.
- Không xóa file hoặc thêm tính năng, abstraction hay fallback mang tính phỏng đoán.
- Khi bàn giao, nêu các file đã sửa và rủi ro còn lại nếu có.

## Quy tắc Git

- Không tự ý sửa `.gitignore`; chỉ được sửa file này khi người dùng yêu cầu trực tiếp trong yêu cầu hiện tại.
- Không tự động chạy `git add`, `git commit`, `git push`, tạo tag, merge, rebase hoặc tạo Pull Request.
- Chỉ thực hiện các thao tác Git làm thay đổi trạng thái repository khi người dùng yêu cầu rõ ràng trong yêu cầu hiện tại.
- Các skill, bao gồm `superpowers`, chỉ được đề xuất bước commit hoặc bàn giao; không được tự thực hiện.
- Sau khi hoàn thành công việc, giữ thay đổi trong worktree để người dùng kiểm tra.
