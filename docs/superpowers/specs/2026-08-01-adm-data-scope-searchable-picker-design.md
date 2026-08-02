# ADM Data Scope Searchable Picker Design

**Ngày:** 2026-08-01  
**Module:** ADM (`supportAccess`, composition tại `AdmHubPage`)  
**Trạng thái:** Approved  
**Quyết định:** Thay ô nhập mã tự do phân cách bằng dấu phẩy bằng control chọn nhiều giá trị có tìm kiếm và kiểm tra theo danh mục chuẩn.

**Tài liệu liên quan:**

- [Data Scope và ADM-FR-08](../../../.docs/documents/tss-srs-v2-ai-context.md#43-data-scope)
- [ADM Data Scope — Ready for TKT Integration](2026-08-01-adm-data-scope-ready-for-tkt-integration-design.md)
- [ADM SharePoint Lists](../../../.docs/documents/tss-adm-sharepoint-lists-srs-v2.md)
- [MDM SharePoint Lists](../../../.docs/documents/tss-mdm-sharepoint-lists-srs-v2.md)

## 1. Bối cảnh và mục tiêu

`CreateAssignmentDialog` hiện dùng một `TextField` để người quản trị nhập các mã `Region`, `Team`, `Project` hoặc `Customer`, phân cách bằng dấu phẩy. Cách này buộc người dùng nhớ business key, không ngăn được mã không tồn tại và không phù hợp khi danh mục có nhiều bản ghi.

Thiết kế mới phải:

- cho phép tìm theo tên hoặc mã mà không tải toàn bộ danh mục;
- chỉ lưu business key chuẩn từ nguồn dữ liệu;
- hỗ trợ chọn nhiều giá trị và xóa từng giá trị đã chọn;
- không thay đổi JSON contract của Data Scope;
- giữ tương thích React 17, TypeScript 4.7 và Fluent UI v8;
- dùng nhãn giao diện thuần Việt;
- hoạt động tốt trên mobile, tablet và desktop.

Spec này thay thế riêng quyết định dùng free-text Dynamic Key Input trong design UI cũ. Các quyết định còn lại về tám loại Data Scope, validator typed và JSON nâng cao vẫn giữ nguyên nếu không mâu thuẫn với tài liệu này.

## 2. Quyết định trải nghiệm người dùng

### 2.1. Control theo loại phạm vi

| Loại phạm vi | Control | Nguồn lựa chọn |
| --- | --- | --- |
| `All` | Không hiển thị picker | Không áp dụng |
| `Region` | Multi-select danh sách cố định | Constant vùng hỗ trợ chuẩn |
| `Team` | Searchable multi-select picker | `TSS_SupportTeams` |
| `Project` | Searchable multi-select picker | `TSS_Projects` |
| `Customer` | Searchable multi-select picker | `TSS_Customers` |
| `Own` | Không hiển thị picker | Phạm vi động |
| `Assigned` | Không hiển thị picker | Phạm vi động |
| `Participating` | Không hiển thị picker | Phạm vi động |

### 2.2. Nhãn và hướng dẫn

Nhãn phải thay đổi theo loại phạm vi và dùng tiếng Việt đơn ngữ:

| Loại | Nhãn | Hướng dẫn |
| --- | --- | --- |
| `Region` | `Chọn khu vực` | `Chọn một hoặc nhiều khu vực.` |
| `Team` | `Chọn Đội HTKT` | `Nhập ít nhất 2 ký tự để tìm theo tên hoặc mã đội.` |
| `Project` | `Chọn dự án` | `Nhập ít nhất 2 ký tự để tìm theo tên hoặc mã dự án.` |
| `Customer` | `Chọn khách hàng` | `Nhập ít nhất 2 ký tự để tìm theo tên hoặc mã khách hàng.` |

Không hiển thị các nhãn kỹ thuật như `Danh sách Mã / Key đối tượng áp dụng`, `Region`, `Project` hoặc `Customer` cho người dùng phổ thông.

### 2.3. Kết quả tìm kiếm và giá trị đã chọn

- Mỗi kết quả hiển thị tên trước, business key sau, ví dụ `Dự án TSS miền Bắc — PRJ_TSS_01`.
- Có thể hiển thị thêm metadata ngắn để phân biệt bản ghi trùng tên, như khách hàng hoặc khu vực.
- Giá trị đã chọn xuất hiện thành token có nút xóa và hỗ trợ bàn phím.
- Token lựa chọn dùng style trung tính hoặc viền xanh rõ ràng; không dùng màu trạng thái khiến người dùng hiểu nhầm là badge active/inactive.
- Không cho phép freeform. Text đang gõ không trở thành giá trị hợp lệ nếu người dùng chưa chọn một kết quả.
- Khi đổi sang loại phạm vi khác, xóa lựa chọn của loại cũ để không mang nhầm mã giữa các catalog.

### 2.4. Trạng thái giao diện

| Trạng thái | Hành vi |
| --- | --- |
| Chưa nhập đủ 2 ký tự | Hiển thị hướng dẫn, chưa gọi SharePoint |
| Đang tìm | Hiển thị spinner trong vùng gợi ý; giữ nguyên các token đã chọn |
| Có kết quả | Hiển thị tối đa một trang và action `Tải thêm` khi có continuation token |
| Không có kết quả | Hiển thị `Không tìm thấy dữ liệu phù hợp.` |
| Lỗi tải | Hiển thị lỗi tại control và action `Thử lại`; không xóa lựa chọn hiện tại |
| Danh mục rỗng | Khóa lưu đối với keyed scope và giải thích lý do |
| Không có lựa chọn | Hiển thị validation tại field khi blur hoặc khi lưu |

Action `Tải thêm` và `Thử lại` phải có affordance nút rõ ràng theo project rule, không trình bày giống status badge.

## 3. Nguồn dữ liệu và business key

| Scope | Nguồn chuẩn | Điều kiện | Key lưu | Trường hiển thị |
| --- | --- | --- | --- | --- |
| `Region` | `SUPPORT_REGIONS` | Chỉ giá trị chuẩn | `North`, `Central`, `South` | Miền Bắc, Miền Trung, Miền Nam |
| `Team` | `TSS_SupportTeams` | `IsActive = true` | `TeamCode` | `TeamName`, `TeamCode`, `Region` |
| `Project` | `TSS_Projects` | `Status = Active` | `ProjectCode` | `ProjectName`, `ProjectCode`, Customer |
| `Customer` | `TSS_Customers` | `IsActive = true` | `CustomerCode` | `CustomerName`, `CustomerCode`, Region |

`All` là một `scopeType` riêng. Không dùng một Region key `All` hoặc `Toàn quốc` để mô phỏng quyền toàn hệ thống.

Trước khi triển khai query SharePoint, phải xác minh internal field name thực tế. SRS dùng `ProjectCode`/`ProjectName`, trong khi `supportCatalogSharePointSchema.ts` hiện còn mapping `Code` và các field legacy khác; implementation không được suy ra field name từ display name.

## 4. Contract UI và provider

`supportAccess` chỉ biết contract tìm kiếm chung, không import trực tiếp repository của `supportOrganization` hoặc `supportCatalog`.

```typescript
export type KeyedDataScopeType = "Region" | "Team" | "Project" | "Customer";

export interface IDataScopeCatalogOption {
  key: string;
  label: string;
  description?: string;
}

export interface IDataScopeCatalogPage {
  items: IDataScopeCatalogOption[];
  continuationToken?: string;
}

export interface IDataScopeResolveResult {
  items: IDataScopeCatalogOption[];
  unavailableKeys: string[];
}

export interface IDataScopeCatalogSearchProvider {
  search(
    scopeType: KeyedDataScopeType,
    keyword: string,
    continuationToken?: string,
    signal?: AbortSignal
  ): Promise<IDataScopeCatalogPage>;

  resolveKeys(
    scopeType: KeyedDataScopeType,
    keys: readonly string[],
    signal?: AbortSignal
  ): Promise<IDataScopeResolveResult>;
}
```

`continuationToken` là opaque đối với UI. Live provider có thể mã hóa hoặc giữ ánh xạ tới SharePoint `nextLink`; component không phân tích hoặc tự gọi URL SharePoint.

Composition root `AdmHubPage` tạo provider live hoặc mock và truyền xuống `CreateAssignmentDialog`. Provider điều phối các adapter theo scope:

- Region adapter đọc constant cục bộ;
- Team adapter đọc `TSS_SupportTeams`;
- Project adapter đọc `TSS_Projects`;
- Customer adapter đọc `TSS_Customers`.

Cách tổ chức này giữ luồng `Page/Component → ViewModel/Service → Repository` và tránh phụ thuộc trực tiếp giữa các feature.

## 5. Tìm kiếm và phân trang

### 5.1. Quy tắc truy vấn

- Debounce 300 ms sau khi người dùng ngừng gõ.
- Chỉ gọi tìm kiếm server-side khi keyword đã trim có ít nhất 2 ký tự.
- Mỗi trang lấy tối đa 30–50 bản ghi.
- Chỉ `$select` các field cần cho key, label và description.
- Filter active bằng `eq`; không dùng OData `ne`.
- Escape dấu nháy đơn và serialize OData trong query builder/repository, không nối trực tiếp input người dùng ở component.
- Repository đi tiếp bằng SharePoint `nextLink` và provider trả opaque continuation token; không đặt `$top >= 5000` và không gọi `getAllItems()` cho searchable catalog.
- Hủy request cũ hoặc áp dụng latest-request-wins khi keyword thay đổi để tránh kết quả cũ ghi đè kết quả mới.

### 5.2. Tìm theo mã và tên

Repository tìm theo business key và tên hiển thị. Cú pháp OData cụ thể chỉ được chốt sau khi xác minh SharePoint hỗ trợ và internal field name đúng trên môi trường mục tiêu. Nếu một field không được index hoặc không hỗ trợ search hiệu quả, provider phải dùng chiến lược prefix search có giới hạn thay vì tải toàn list về client.

## 6. Đồng bộ JSON và validation

JSON lưu trong `TSS_PermissionAssignments.DataScopeJson` không thay đổi:

```json
{
  "scopeType": "Project",
  "keys": ["PRJ_TSS_01", "PRJ_TSS_02"]
}
```

Quy tắc:

- Picker lưu business key canonical nhận từ provider, không lưu label hoặc SharePoint item ID.
- Key được trim và loại trùng không phân biệt hoa thường.
- `Region`, `Team`, `Project`, `Customer` phải có ít nhất một key.
- `All`, `Own`, `Assigned`, `Participating` không nhận `keys`.
- Trước khi lưu, service gọi `resolveKeys` để xác nhận mọi key còn tồn tại và active; `unavailableKeys` phải rỗng mới được lưu.
- Nếu catalog thay đổi sau khi picker đã tải, validation tại save là nguồn quyết định cuối cùng.
- JSON editor nâng cao tiếp tục thu gọn. Khi quản trị viên sửa JSON trực tiếp, UI phải parse, resolve toàn bộ key và chặn lưu nếu có key không hợp lệ.
- Assignment lỗi phải fail-closed; không tự động mở rộng quyền.

## 7. Quan hệ với authorization và TKT

Picker chỉ tạo `DataScopeJson` hợp lệ. Nó không thay đổi luồng authorization:

1. Principal context resolve User, M365 Group và Support Team của người dùng.
2. Authorization lấy các assignment active tương ứng.
3. Permission Set xác định action được phép.
4. `DataScopeEvaluator` hợp các scope theo union.
5. TKT áp effective scope tại query boundary, get-by-id và workflow action.

TKT không truy cập picker provider. TKT chỉ tiêu thụ business key đã lưu trong assignment và contract `EffectiveDataScopeExpression`.

## 8. Responsive và accessibility

- Mobile `<= 768px`: picker rộng 100%, token tự wrap, danh sách gợi ý không tràn viewport và footer action xếp dọc.
- Tablet `769px–1024px`: picker rộng toàn hàng, callout không tràn modal.
- Desktop `>= 1025px`: callout có chiều cao giới hạn và hỗ trợ tải thêm.
- Checkpoint bắt buộc tại 375px, 900px và 1440px.
- Có label hiển thị, helper text và lỗi đặt gần field; không dùng placeholder làm label duy nhất.
- Hỗ trợ Tab, mũi tên lên/xuống, Enter để chọn, Escape để đóng và Backspace/Delete để xóa token.
- Focus ring phải rõ; action icon-only phải có `aria-label` tiếng Việt.
- Không đưa pattern React 18/19 hoặc dependency UI mới vào dự án.

## 9. Error handling và an toàn dữ liệu

- Lỗi tìm kiếm không đóng dialog và không làm mất token đã chọn.
- `Thử lại` chỉ chạy lại request gần nhất.
- Khi một key vừa bị deactivate, lưu thất bại với thông báo chỉ rõ bản ghi không còn khả dụng.
- Không fallback dữ liệu mock khi đang chạy SharePoint live.
- Chỉ hiển thị catalog mà người quản trị hiện tại được phép đọc; lỗi quyền SharePoint phải được báo rõ và chặn lưu.
- Việc chọn trên UI không thay thế validation tại service/repository.

## 10. Kiểm thử

### 10.1. Unit test

- Không search khi keyword dưới 2 ký tự.
- Debounce và latest-request-wins hoạt động đúng.
- Search theo mã/tên và map đúng key/label.
- Pagination dùng continuation token, repository đi tiếp bằng `nextLink` và không tạo bản ghi trùng.
- Scope switch xóa lựa chọn cũ.
- JSON sinh đúng cho cả bốn keyed scope.
- Freeform text không trở thành key.
- Key không tồn tại/inactive bị chặn khi lưu.
- Advanced JSON resolve key và fail-closed khi lỗi.

### 10.2. Repository test

- Query chỉ select field cần thiết, filter active bằng `eq`, escape literal và dùng page size giới hạn.
- Lookup Customer của Project dùng đúng `$select` thuộc tính con và `$expand` sau khi xác minh schema.
- Không gọi `getAllItems()` cho danh mục lớn.

### 10.3. UI và accessibility test

- Tìm, chọn nhiều, xóa token và tải thêm bằng chuột và bàn phím.
- Hiển thị đúng loading, empty, error và retry.
- Label/placeholder/title thuần Việt.
- Layout checkpoint tại 375px, 900px và 1440px.

## 11. Phạm vi triển khai

### Trong phạm vi

- Searchable multi-select picker cho `Team`, `Project`, `Customer`.
- Multi-select cố định cho `Region`.
- Provider contract, live/mock adapters và validation key tại save.
- Đồng bộ JSON hai chiều và test liên quan.

### Ngoài phạm vi

- Tạo list `TSS_Regions` mới.
- Thay đổi schema JSON Data Scope.
- Migration assignment cũ.
- Tích hợp authorization production vào TKT.
- Thêm dependency UI/state mới.
- Refactor ngoài các thành phần trực tiếp phục vụ picker.

## 12. Acceptance criteria

1. Người dùng không cần nhớ hoặc nhập thủ công mã catalog.
2. Chỉ business key tồn tại và active được lưu.
3. Danh mục lớn được tìm kiếm server-side, phân trang và không tải toàn bộ list.
4. JSON lưu giữ nguyên contract `{ scopeType, keys }`.
5. UI dùng nhãn thuần Việt và hỗ trợ bàn phím.
6. Region, Team, Project và Customer có đúng nguồn dữ liệu, key và filter đã nêu.
7. Validation tại save chặn key stale, inactive hoặc không tồn tại.
8. Không tạo phụ thuộc trực tiếp từ `supportAccess` tới repository của feature khác.
9. Test responsive đạt tại mobile, tablet và desktop.
10. Không thay đổi hoặc tuyên bố hoàn tất TKT production integration.
