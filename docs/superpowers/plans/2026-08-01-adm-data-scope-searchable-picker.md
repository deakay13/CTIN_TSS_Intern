# ADM Data Scope Searchable Picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thay ô nhập key Data Scope tự do bằng picker chọn nhiều giá trị có tìm kiếm, phân trang và validation theo catalog live, đồng thời giữ nguyên JSON `{ scopeType, keys }` trong Permission Assignment.

**Architecture:** `supportAccess` sở hữu contract picker và SharePoint read-model chuyên biệt; component không biết OData hay SharePoint field. `CreateAssignmentDialog` và `DataScopeFormDialog` dùng chung picker; `AdmHubPage` chỉ chọn provider live/mock và truyền dependency. Provider truy vấn từng trang bằng `getItems`/`getItemsByUrl`, còn JSON và authorization contract hiện có không đổi.

**Tech Stack:** SPFx 1.20, React 17.0.1, TypeScript 4.7, Fluent UI v8.106.4 (`TagPicker`), Jest 29, SharePoint REST/OData.

## Global Constraints

- Giữ React 17, TypeScript 4.7, Fluent UI v8 và không thêm dependency.
- Giữ luồng `Page/Component → ViewModel → Service → Repository`; component không dựng OData query.
- Không tạo dependency source trực tiếp từ `supportAccess` sang `supportCatalog` hoặc `supportOrganization`; provider đọc read-model qua core repository và config environment.
- Không thay đổi JSON Data Scope, Permission Assignment schema, Permission Set, AuthorizationService hoặc TKT production integration.
- `Region` dùng canonical key `North`, `Central`, `South`; quyền toàn hệ thống luôn dùng `scopeType: "All"`, không dùng key `All`.
- Team chỉ chọn `TSS_SupportTeams.IsActive = true`; Customer chỉ chọn `TSS_Customers.IsActive = true`; Project chỉ chọn `TSS_Projects.Status = "Active"`.
- Query danh mục phải có `$select` tối thiểu, filter active bằng `eq`, escape literal, page size 30–50, tiếp tục bằng `nextLink`; không dùng `ne`, `$top >= 5000` hoặc `getAllItems()`.
- Lookup Project → Customer phải có thuộc tính con trong `$select` và field tương ứng trong `$expand`.
- Tất cả label, placeholder, title, aria-label hiển thị phải là tiếng Việt; không thêm tiếng Anh trong ngoặc.
- Token đã chọn là control tương tác, không trình bày như status badge; nút `Tải thêm` và `Thử lại` có affordance rõ ràng.
- Responsive checkpoint bắt buộc: mobile 375px, tablet 900px, desktop 1440px.
- Bảo toàn worktree: `CreateAssignmentDialog.tsx` đang có thay đổi chưa commit. Focused test hiện đỏ do test còn kỳ vọng `ComboBox` và lưới preset cũ; không reset hoặc ghi đè các thay đổi đó.
- Không tự chạy `git add`, `git commit`, `git push`, merge hoặc rebase. Git checkpoint trong plan chỉ thực hiện khi người dùng yêu cầu.

---

## File structure

| File | Trách nhiệm |
| --- | --- |
| `src/features/supportAccess/services/IDataScopeCatalogSearchProvider.ts` | Contract option/page/resolve và provider độc lập UI. |
| `src/features/supportAccess/services/MockDataScopeCatalogSearchProvider.ts` | Catalog giả có phân trang cho runtime mock và test UI. |
| `src/features/supportAccess/config/dataScopeCatalogSharePointSchema.ts` | Internal field names đã xác minh cho read-model Team/Project/Customer. |
| `src/features/supportAccess/repositories/SharePointDataScopeCatalogSearchProvider.ts` | Query SharePoint theo trang, mapping option và resolve business key active. |
| `src/features/supportAccess/ui/components/DataScopeCatalogPicker.tsx` | TagPicker reusable: tìm kiếm, debounce, tải thêm, token, loading/error và keyboard. |
| `src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx` | Tích hợp picker, label thuần Việt và validate key trước save. |
| `src/features/supportAccess/ui/components/DataScopeFormDialog.tsx` | Dùng picker chung để không còn luồng free-text thứ hai. |
| `src/features/supportOrganization/pages/AdmHubPage.tsx` | Composition root chọn provider SharePoint hoặc mock và truyền vào dialog. |
| `test/features/supportAccess/**` | Contract, repository và component tests. |

## Task 1: Xác minh schema SharePoint và dựng catalog contract/mock

**Files:**

- Create: `src/features/supportAccess/services/IDataScopeCatalogSearchProvider.ts`
- Create: `src/features/supportAccess/services/MockDataScopeCatalogSearchProvider.ts`
- Modify: `src/features/supportAccess/services/index.ts`
- Test: `test/features/supportAccess/services/MockDataScopeCatalogSearchProvider.test.ts`
- Read only: SharePoint metadata của `TSS_SupportTeams`, `TSS_Projects`, `TSS_Customers`

**Consumes:** `SUPPORT_REGIONS` từ `@features/supportCore`.

**Produces:** `KeyedDataScopeType`, `IDataScopeCatalogOption`, `IDataScopeCatalogPage`, `IDataScopeResolveResult` và `IDataScopeCatalogSearchProvider` cho repository/UI task sau.

- [ ] **Step 1: Xác minh internal field name trên SharePoint live trước khi code query**

  Dùng cùng `WebPartContext.spHttpClient` của môi trường SharePoint để đọc metadata:

  ```text
  /_api/web/lists/getByTitle('TSS_SupportTeams')/fields?$select=Title,InternalName,TypeAsString
  /_api/web/lists/getByTitle('TSS_Projects')/fields?$select=Title,InternalName,TypeAsString
  /_api/web/lists/getByTitle('TSS_Customers')/fields?$select=Title,InternalName,TypeAsString
  ```

  Kết quả được chấp nhận để tiếp tục là:

  ```text
  TSS_SupportTeams: TeamCode, TeamName, Region, IsActive
  TSS_Projects: ProjectCode, ProjectName, CustomerId, Status
  TSS_Customers: CustomerCode, CustomerName, Region, IsActive
  ```

  Nếu bất kỳ internal name hoặc kiểu Lookup của `CustomerId` khác kết quả trên, dừng trước Task 2, ghi nhận metadata thực tế và xin xác nhận mapping. Không thay field bằng display name hoặc đoán tên field.

- [ ] **Step 2: Viết test thất bại cho mock provider**

  Tạo `test/features/supportAccess/services/MockDataScopeCatalogSearchProvider.test.ts` với các assertion chính:

  ```ts
  import { MockDataScopeCatalogSearchProvider } from
    '../../../../src/features/supportAccess/services/MockDataScopeCatalogSearchProvider';

  describe('MockDataScopeCatalogSearchProvider', () => {
    const provider = new MockDataScopeCatalogSearchProvider({
      Team: [
        { key: 'TEAM_NORTH_L1', label: 'Đội L1 miền Bắc', description: 'Miền Bắc' },
        { key: 'TEAM_SOUTH_L1', label: 'Đội L1 miền Nam', description: 'Miền Nam' },
      ],
      Project: [
        { key: 'PRJ_TSS_01', label: 'Dự án TSS 01' },
        { key: 'PRJ_TSS_02', label: 'Dự án TSS 02' },
      ],
      Customer: [{ key: 'CTIN', label: 'CTIN' }],
    }, 1);

    it('searches by normalized key or label and returns a continuation token', async () => {
      await expect(provider.search('Team', 'north')).resolves.toEqual({
        items: [{ key: 'TEAM_NORTH_L1', label: 'Đội L1 miền Bắc', description: 'Miền Bắc' }],
      });
      await expect(provider.search('Project', 'tss')).resolves.toEqual({
        items: [{ key: 'PRJ_TSS_01', label: 'Dự án TSS 01' }],
        continuationToken: '1',
      });
    });

    it('returns canonical regions and reports unavailable keys on resolve', async () => {
      await expect(provider.resolveKeys('Region', [' north ', 'MISSING'])).resolves.toEqual({
        items: [{ key: 'North', label: 'Miền Bắc' }],
        unavailableKeys: ['MISSING'],
      });
    });
  });
  ```

- [ ] **Step 3: Chạy test để xác nhận fail**

  Run:

  ```powershell
  npx jest --config jest.config.js --runInBand test/features/supportAccess/services/MockDataScopeCatalogSearchProvider.test.ts
  ```

  Expected: FAIL vì module/provider chưa tồn tại.

- [ ] **Step 4: Tạo contract và mock provider tối thiểu**

  Tạo `IDataScopeCatalogSearchProvider.ts`:

  ```ts
  export type KeyedDataScopeType = 'Region' | 'Team' | 'Project' | 'Customer';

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
      signal?: AbortSignal,
    ): Promise<IDataScopeCatalogPage>;

    resolveKeys(
      scopeType: KeyedDataScopeType,
      keys: readonly string[],
      signal?: AbortSignal,
    ): Promise<IDataScopeResolveResult>;
  }
  ```

  Tạo mock provider có constructor `(seed?: Partial<Record<KeyedDataScopeType, IDataScopeCatalogOption[]>>, pageSize = 30)`. Region luôn lấy từ `SUPPORT_REGIONS`, map thành nhãn `Miền Bắc`, `Miền Trung`, `Miền Nam`; các scope khác dùng seed. `search` match không phân biệt hoa thường vào `key`, `label`, `description`, page bằng offset token số; `resolveKeys` trim, loại trùng theo lowercase, trả key canonical và các key không có trong catalog.

  Export cả hai module từ `services/index.ts`.

- [ ] **Step 5: Chạy test để xác nhận pass**

  Run:

  ```powershell
  npx jest --config jest.config.js --runInBand test/features/supportAccess/services/MockDataScopeCatalogSearchProvider.test.ts
  ```

  Expected: PASS, gồm search theo key/tên, phân trang và unavailable key.

- [ ] **Step 6: Git checkpoint chỉ khi người dùng yêu cầu**

  ```powershell
  git add src/features/supportAccess/services/IDataScopeCatalogSearchProvider.ts src/features/supportAccess/services/MockDataScopeCatalogSearchProvider.ts src/features/supportAccess/services/index.ts test/features/supportAccess/services/MockDataScopeCatalogSearchProvider.test.ts
  git commit -m "feat(adm): add data scope catalog provider contract"
  ```

## Task 2: SharePoint catalog provider có paging và resolve active key

**Files:**

- Create: `src/features/supportAccess/config/dataScopeCatalogSharePointSchema.ts`
- Create: `src/features/supportAccess/repositories/SharePointDataScopeCatalogSearchProvider.ts`
- Modify: `src/features/supportAccess/repositories/index.ts`
- Modify: `test/__mocks__/core/repositories/ListRepository.ts`
- Test: `test/features/supportAccess/repositories/SharePointDataScopeCatalogSearchProvider.test.ts`

**Consumes:** Contract Task 1, `ListRepository.getItems`, `ListRepository.getItemsByUrl`, env list title và metadata đã xác minh ở Task 1.

**Produces:** `SharePointDataScopeCatalogSearchProvider` thực thi `IDataScopeCatalogSearchProvider` cho runtime SharePoint.

- [ ] **Step 1: Viết failing test cho query Team, Project, Customer, paging và resolve**

  Tạo test spy trên methods kế thừa:

  ```ts
  const repository = new SharePointDataScopeCatalogSearchProvider({} as never);
  const getItems = jest.spyOn(repository, 'getItems').mockResolvedValue({
    items: [{ TeamCode: 'TEAM_NORTH_L1', TeamName: 'Đội L1 miền Bắc', Region: 'North' }],
    nextLink: 'https://site/_api/next-page',
  });

  await expect(repository.search('Team', 'north')).resolves.toEqual({
    items: [{
      key: 'TEAM_NORTH_L1',
      label: 'Đội L1 miền Bắc',
      description: 'Khu vực: Miền Bắc',
    }],
    continuationToken: 'https://site/_api/next-page',
  });

  expect(getItems).toHaveBeenCalledWith('TSS_SupportTeams', {
    select: ['TeamCode', 'TeamName', 'Region', 'IsActive'],
    filter: "IsActive eq true and (startswith(TeamCode,'north') or startswith(TeamName,'north'))",
    top: 30,
  }, undefined);
  ```

  Thêm các test bắt buộc:

  - Project query select `ProjectCode`, `ProjectName`, `CustomerId/CustomerName`, `Status`; expand `CustomerId`; filter `Status eq 'Active'`.
  - Customer query filter `IsActive eq true`.
  - keyword `O'Hara` phải query literal `O''Hara`.
  - continuation token gọi `getItemsByUrl(token)`, không dựng query đầu trang.
  - `resolveKeys('Team', [' team_a ', 'TEAM_A', 'MISSING'])` trả một item canonical và `unavailableKeys: ['MISSING']`.
  - Không có test nào spy hoặc kỳ vọng `getAllItems`.

- [ ] **Step 2: Chạy test để xác nhận fail**

  Run:

  ```powershell
  npx jest --config jest.config.js --runInBand test/features/supportAccess/repositories/SharePointDataScopeCatalogSearchProvider.test.ts
  ```

  Expected: FAIL vì schema/provider chưa tồn tại.

- [ ] **Step 3: Thêm schema read-model đã xác minh**

  Tạo `dataScopeCatalogSharePointSchema.ts` với đúng internal name từ Task 1:

  ```ts
  export const DATA_SCOPE_CATALOG_FIELDS = {
    team: { code: 'TeamCode', name: 'TeamName', region: 'Region', isActive: 'IsActive' },
    project: {
      code: 'ProjectCode',
      name: 'ProjectName',
      customer: 'CustomerId',
      customerName: 'CustomerId/CustomerName',
      status: 'Status',
    },
    customer: { code: 'CustomerCode', name: 'CustomerName', region: 'Region', isActive: 'IsActive' },
  } as const;

  export const DATA_SCOPE_CATALOG_PAGE_SIZE = 30;
  export const DATA_SCOPE_CATALOG_RESOLVE_CHUNK_SIZE = 20;
  ```

- [ ] **Step 4: Implement SharePoint provider tối thiểu**

  Class kế thừa `ListRepository`, nhận `WebPartContext` và `ENV_TSS_TARGET_SITE_URL`. Implement các helper `escapeODataLiteral`, `buildStartsWithFilter`, `normalizeKeys`, `toRegionLabel`, `mapTeam`, `mapProject`, `mapCustomer`.

  Cấu trúc `search`:

  ```ts
  public async search(
    scopeType: KeyedDataScopeType,
    keyword: string,
    continuationToken?: string,
    signal?: AbortSignal,
  ): Promise<IDataScopeCatalogPage> {
    if (scopeType === 'Region') return this.searchRegions(keyword);

    const result = continuationToken
      ? await this.getItemsByUrl<ISharePointCatalogItem>(continuationToken, signal)
      : await this.getItems<ISharePointCatalogItem>(
          this.getListTitle(scopeType),
          this.getQuery(scopeType, keyword),
          signal,
        );

    return {
      items: result.items.map((item) => this.mapOption(scopeType, item)),
      continuationToken: result.nextLink,
    };
  }
  ```

  `resolveKeys` query từng chunk tối đa 20 key bằng chuỗi `Field eq 'KEY_A' or Field eq 'KEY_B'` kèm active filter; map returned key theo lowercase rồi đưa key không found vào `unavailableKeys`. Nếu `Project.CustomerId` là Lookup, luôn dùng `select: ['CustomerId/CustomerName']` và `expand: ['CustomerId']`.

  Thêm `getItemsByUrl` vào mock `ListRepository`:

  ```ts
  public async getItemsByUrl<T = any>(): Promise<{ items: T[]; nextLink?: string }> {
    return { items: [] };
  }
  ```

  Export provider từ `repositories/index.ts`.

- [ ] **Step 5: Chạy repository tests để xác nhận pass**

  Run:

  ```powershell
  npx jest --config jest.config.js --runInBand test/features/supportAccess/repositories/SharePointDataScopeCatalogSearchProvider.test.ts
  ```

  Expected: PASS; assertions chứng minh paging, escaping, filter active và expand lookup đúng.

- [ ] **Step 6: Git checkpoint chỉ khi người dùng yêu cầu**

  ```powershell
  git add src/features/supportAccess/config/dataScopeCatalogSharePointSchema.ts src/features/supportAccess/repositories/SharePointDataScopeCatalogSearchProvider.ts src/features/supportAccess/repositories/index.ts test/__mocks__/core/repositories/ListRepository.ts test/features/supportAccess/repositories/SharePointDataScopeCatalogSearchProvider.test.ts
  git commit -m "feat(adm): query data scope catalogs from SharePoint"
  ```

## Task 3: Reusable Fluent UI v8 multi-select picker

**Files:**

- Create: `src/features/supportAccess/ui/components/DataScopeCatalogPicker.tsx`
- Modify: `src/features/supportAccess/ui/components/index.ts`
- Test: `test/features/supportAccess/ui/DataScopeCatalogPicker.test.ts`

**Consumes:** `IDataScopeCatalogSearchProvider` and option types from Task 1; `TagPicker` from Fluent UI v8.

**Produces:** Controlled picker nhận `scopeType`, `selectedOptions`, provider, callback `onSelectedOptionsChange` và báo lỗi cho parent.

- [ ] **Step 1: Viết failing component tests**

  Mock `TagPicker` cùng các Fluent controls và thêm các test:

  ```ts
  it('does not search until the term contains two trimmed characters', async () => {
    const provider = { search: jest.fn(), resolveKeys: jest.fn() };
    const renderer = renderPicker(provider);

    await act(async () => {
      await renderer.root.findByType(TagPicker).props.onResolveSuggestions(' n ', []);
    });

    expect(provider.search).not.toHaveBeenCalled();
    expect(renderer.root.findByProps({ role: 'note' }).children)
      .toContain('Nhập ít nhất 2 ký tự để tìm theo tên hoặc mã đội.');
  });

  it('uses provider results, removes selected values, and requests the next page', async () => {
    provider.search
      .mockResolvedValueOnce({ items: [{ key: 'TEAM_A', label: 'Đội A' }], continuationToken: 'next' })
      .mockResolvedValueOnce({ items: [{ key: 'TEAM_B', label: 'Đội B' }] });

    const picker = renderer.root.findByType(TagPicker);
    await expect(picker.props.onResolveSuggestions('đội', [])).resolves.toEqual([
      { key: 'TEAM_A', name: 'Đội A' },
    ]);
    await expect(picker.props.onGetMoreResults('đội', [])).resolves.toEqual([
      { key: 'TEAM_B', name: 'Đội B' },
    ]);
  });
  ```

  Thêm test error retry giữ token đã chọn, `onChange` deduplicate theo key lowercase, và label/aria-label chỉ có tiếng Việt.

- [ ] **Step 2: Chạy test để xác nhận fail**

  Run:

  ```powershell
  npx jest --config jest.config.js --runInBand test/features/supportAccess/ui/DataScopeCatalogPicker.test.ts
  ```

  Expected: FAIL vì component chưa tồn tại.

- [ ] **Step 3: Implement picker bằng TagPicker**

  Component props:

  ```ts
  export interface IDataScopeCatalogPickerProps {
    scopeType: KeyedDataScopeType;
    label: string;
    helperText: string;
    selectedOptions: IDataScopeCatalogOption[];
    provider: IDataScopeCatalogSearchProvider;
    disabled?: boolean;
    onSelectedOptionsChange: (options: IDataScopeCatalogOption[]) => void;
  }
  ```

  Implement:

  - Map option thành `ITag` với `key` và `name`; render suggestion gồm label và description.
  - `resolveDelay={300}`; `onResolveSuggestions` trim keyword, return `[]` khi dưới 2 ký tự, tạo request id + `AbortController`, chỉ nhận response mới nhất.
  - `onGetMoreResults` truyền continuation token hiện tại tới provider, append page mới và giữ `continuationToken` mới.
  - `pickerSuggestionsProps` dùng `suggestionsHeaderText: 'Kết quả tìm kiếm'`, `noResultsFoundText: 'Không tìm thấy dữ liệu phù hợp.'`, `loadingText: 'Đang tìm dữ liệu...'`, `searchForMoreText: 'Tải thêm'`, `moreSuggestionsAvailable: Boolean(continuationToken)`.
  - `onItemSelected` return `null` nếu key đã chọn; không cung cấp `createGenericItem`, nhờ đó text freeform không thành token.
  - `onChange` nhận `ITag[] | undefined`, map ngược sang option cache, loại trùng lowercase rồi callback parent.
  - Error inline có `MessageBar` và `ActionButton` nhãn `Thử lại`; token đã chọn không thay đổi.
  - Thêm class hooks `adm-data-scope-catalog-picker` và `adm-data-scope-catalog-picker__tokens` để kiểm thử responsive/visual.

- [ ] **Step 4: Chạy picker tests để xác nhận pass**

  Run:

  ```powershell
  npx jest --config jest.config.js --runInBand test/features/supportAccess/ui/DataScopeCatalogPicker.test.ts
  ```

  Expected: PASS; picker không freeform, có keyboard-capable Fluent control và phân trang qua provider.

- [ ] **Step 5: Git checkpoint chỉ khi người dùng yêu cầu**

  ```powershell
  git add src/features/supportAccess/ui/components/DataScopeCatalogPicker.tsx src/features/supportAccess/ui/components/index.ts test/features/supportAccess/ui/DataScopeCatalogPicker.test.ts
  git commit -m "feat(adm): add searchable data scope picker"
  ```

## Task 4: Tích hợp picker vào CreateAssignmentDialog và validate trước save

**Files:**

- Modify: `src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx`
- Modify: `src/features/supportOrganization/pages/AdmHubPage.tsx`
- Modify: `test/features/supportAccess/ui/CreateAssignmentDialog.test.ts`

**Consumes:** Picker Task 3; mock/live provider Task 1–2; `DataScopeConfigValidator` hiện có.

**Produces:** Dialog tạo Permission Assignment chỉ lưu key đã resolve active, label UI thuần Việt và JSON không đổi.

- [ ] **Step 1: Viết failing integration tests cho dialog**

  Cập nhật mock Fluent UI trong `CreateAssignmentDialog.test.ts` để export `TagPicker` và `Dropdown`; bỏ expectation cũ bắt buộc `ComboBox` hoặc `adm-data-scope-presets`.

  Thêm tests:

  ```ts
  it('serializes selected project keys instead of accepting free text', async () => {
    const provider = createProvider({
      resolveKeys: jest.fn().mockResolvedValue({
        items: [{ key: 'PRJ_TSS_01', label: 'Dự án TSS 01' }],
        unavailableKeys: [],
      }),
    });
    const onSave = jest.fn().mockResolvedValue({ success: true });
    const renderer = renderDialog(onSave, { dataScopeCatalogProvider: provider });

    selectScope(renderer, 'Project');
    selectCatalogItems(renderer, [{ key: 'PRJ_TSS_01', label: 'Dự án TSS 01' }]);
    await save(renderer);

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      dataScopeJson: '{"scopeType":"Project","keys":["PRJ_TSS_01"]}',
    }));
  });

  it('blocks save and names unavailable catalog keys', async () => {
    provider.resolveKeys.mockResolvedValue({
      items: [],
      unavailableKeys: ['PRJ_ARCHIVED'],
    });
    // choose PRJ_ARCHIVED then save
    expect(onSave).not.toHaveBeenCalled();
    expect(renderer.toJSON()).toContain('PRJ_ARCHIVED không còn khả dụng.');
  });
  ```

  Giữ test JSON invalid nhưng thay test Team principal cũ bằng expectation thực tế của control đã tồn tại trong worktree (`Dropdown` nếu thay đổi đó còn nguyên).

- [ ] **Step 2: Chạy test để xác nhận fail**

  Run:

  ```powershell
  npx jest --config jest.config.js --runInBand test/features/supportAccess/ui/CreateAssignmentDialog.test.ts
  ```

  Expected: FAIL vì dialog chưa nhận provider/picker và baseline test hiện còn assertion stale.

- [ ] **Step 3: Tích hợp state picker và save validation**

  Thêm prop bắt buộc:

  ```ts
  dataScopeCatalogProvider: IDataScopeCatalogSearchProvider;
  ```

  Thay `keysInputValue` bằng `selectedScopeOptions: IDataScopeCatalogOption[]`. Khi scope đổi:

  ```ts
  const handleScopeTypeChange = (newType: DataScopeType): void => {
    setSelectedScopeType(newType);
    setSelectedScopeOptions([]);
    setDataScopeJson(JSON.stringify({ scopeType: newType }));
  };
  ```

  Khi picker thay đổi, sinh JSON từ canonical keys:

  ```ts
  const handleCatalogSelectionChange = (options: IDataScopeCatalogOption[]): void => {
    setSelectedScopeOptions(options);
    setDataScopeJson(JSON.stringify({
      scopeType: selectedScopeType,
      keys: options.map((option) => option.key),
    }));
  };
  ```

  Chỉ render `DataScopeCatalogPicker` cho `Region`, `Team`, `Project`, `Customer`. Dùng label `Chọn khu vực`, `Chọn Đội HTKT`, `Chọn dự án`, `Chọn khách hàng`; bỏ text `Danh sách Mã / Key đối tượng áp dụng` và suffix tiếng Anh trong nhãn dropdown.

  Trong `handleSave`, sau `DataScopeConfigValidator.parse`, nếu keyed scope:

  ```ts
  const resolution = await dataScopeCatalogProvider.resolveKeys(
    validation.config.scopeType as KeyedDataScopeType,
    validation.config.keys || [],
  );
  if (resolution.unavailableKeys.length > 0) {
    setValidationError(`${resolution.unavailableKeys.join(', ')} không còn khả dụng.`);
    return;
  }
  const formattedScopeJson = JSON.stringify({
    scopeType: validation.config.scopeType,
    keys: resolution.items.map((item) => item.key),
  });
  ```

  Với non-keyed scope, tiếp tục dùng `JSON.stringify(validation.config)`. Khi sửa JSON nâng cao hợp lệ, gọi `resolveKeys` bất đồng bộ trước save; UI chỉ map selected token từ result hợp lệ. Không auto-resolve freeform trong khi đang gõ JSON.

  Ở `AdmHubPage`, tạo provider bằng `useMemo`:

  ```ts
  const dataScopeCatalogProvider = React.useMemo(
    () => isSharePointLive && context
      ? new SharePointDataScopeCatalogSearchProvider(context)
      : new MockDataScopeCatalogSearchProvider(),
    [context, isSharePointLive],
  );
  ```

  Sau đó truyền `dataScopeCatalogProvider={dataScopeCatalogProvider}` vào `CreateAssignmentDialog`.

- [ ] **Step 4: Chạy dialog test để xác nhận pass**

  Run:

  ```powershell
  npx jest --config jest.config.js --runInBand test/features/supportAccess/ui/CreateAssignmentDialog.test.ts
  ```

  Expected: PASS; test mới xác nhận picker serialize canonical key, stale key bị chặn, JSON invalid không save và test principal Team phản ánh đúng worktree hiện hành.

- [ ] **Step 5: Git checkpoint chỉ khi người dùng yêu cầu**

  ```powershell
  git add src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx src/features/supportOrganization/pages/AdmHubPage.tsx test/features/supportAccess/ui/CreateAssignmentDialog.test.ts
  git commit -m "feat(adm): validate searchable data scopes before assignment save"
  ```

## Task 5: Đồng bộ DataScopeFormDialog với picker chung

**Files:**

- Modify: `src/features/supportAccess/ui/components/DataScopeFormDialog.tsx`
- Create: `test/features/supportAccess/ui/DataScopeFormDialog.test.ts`

**Consumes:** Picker Task 3 và provider contract Task 1.

**Produces:** Dialog export nhưng chưa mount không còn luồng CSV/free-text khác với CreateAssignmentDialog.

- [ ] **Step 1: Viết failing test cho dialog phụ**

  Test cần render `DataScopeFormDialog` với provider mock và xác nhận:

  ```ts
  it('uses the shared picker for keyed scopes and saves canonical customer keys', () => {
    const onSave = jest.fn();
    const renderer = renderFormDialog({
      initialJson: '{"scopeType":"Customer","keys":["CTIN"]}',
      dataScopeCatalogProvider: provider,
      onSave,
    });

    expect(renderer.root.findByType(DataScopeCatalogPicker).props.selectedOptions)
      .toEqual([{ key: 'CTIN', label: 'CTIN' }]);
  });
  ```

  Thêm case scope `Assigned` không render picker và case resolve trả `unavailableKeys` chặn save.

- [ ] **Step 2: Chạy test để xác nhận fail**

  Run:

  ```powershell
  npx jest --config jest.config.js --runInBand test/features/supportAccess/ui/DataScopeFormDialog.test.ts
  ```

  Expected: FAIL vì dialog chưa có provider/picker.

- [ ] **Step 3: Thay TextField CSV bằng shared picker**

  Thêm `dataScopeCatalogProvider: IDataScopeCatalogSearchProvider` vào props. Parse `initialJson` bằng validator; nếu keyed scope, gọi `resolveKeys` trong effect để hydrate selected options. Thay `keysString` và `TextField` bằng `DataScopeCatalogPicker`; khi chọn option, lưu `selectedOptions`. `handleSave` dùng đúng resolve flow của Task 4, bao gồm chặn `unavailableKeys`.

  Giữ label `Loại phạm vi dữ liệu`; picker hiển thị label theo scope. Không sửa dialog để inject provider nội bộ hoặc fallback catalog cứng.

- [ ] **Step 4: Chạy test để xác nhận pass**

  Run:

  ```powershell
  npx jest --config jest.config.js --runInBand test/features/supportAccess/ui/DataScopeFormDialog.test.ts
  ```

  Expected: PASS; hai dialog có cùng semantics keyed scope và JSON output.

- [ ] **Step 5: Git checkpoint chỉ khi người dùng yêu cầu**

  ```powershell
  git add src/features/supportAccess/ui/components/DataScopeFormDialog.tsx test/features/supportAccess/ui/DataScopeFormDialog.test.ts
  git commit -m "refactor(adm): reuse catalog picker in data scope dialog"
  ```

## Task 6: Regression, responsive/accessibility và build verification

**Files:**

- Modify only when a test reveals a direct defect in files from Tasks 1–5.
- Test: all tests created/updated in Tasks 1–5.

**Consumes:** Hoàn thành Tasks 1–5.

**Produces:** Bằng chứng picker hoạt động với mock/live contract, không phá validator/authorization và đạt các breakpoint bắt buộc.

- [ ] **Step 1: Chạy focused regression suite**

  Run:

  ```powershell
  npx jest --config jest.config.js --runInBand test/features/supportAccess/services/MockDataScopeCatalogSearchProvider.test.ts test/features/supportAccess/repositories/SharePointDataScopeCatalogSearchProvider.test.ts test/features/supportAccess/ui/DataScopeCatalogPicker.test.ts test/features/supportAccess/ui/CreateAssignmentDialog.test.ts test/features/supportAccess/ui/DataScopeFormDialog.test.ts test/features/supportAccess/domain/policies/DataScopeConfigValidator.test.ts test/features/supportAccess/domain/evaluators/DataScopeEvaluator.test.ts
  ```

  Expected: PASS. Nếu fail, sửa đúng task owner file; không che lỗi bằng skip/only hoặc nới validator.

- [ ] **Step 2: Chạy type/build verification**

  Run:

  ```powershell
  npx gulp bundle --ship
  ```

  Expected: exit code 0, không thêm dependency, không có TypeScript error từ provider/picker/ADM composition.

- [ ] **Step 3: Kiểm tra responsive và keyboard với SharePoint/mock UI**

  Mở ADM → RBAC → Tạo Gán phân quyền. Kiểm tra từng viewport:

  | Viewport | Điều kiện bắt buộc |
  | --- | --- |
  | 375px | Picker rộng 100%, token wrap, suggestion list không tràn ngang, footer nút xếp dọc. |
  | 900px | Picker toàn hàng, danh sách gợi ý nằm trong modal, `Tải thêm` thấy rõ. |
  | 1440px | Modal cân đối, suggestion list có chiều cao giới hạn và không che action lưu. |

  Với keyboard: Tab vào picker, gõ ít nhất 2 ký tự, Down/Up chọn gợi ý, Enter thêm token, Backspace/Delete xóa token, Escape đóng suggestion list. Xác nhận không thể Enter text không thuộc catalog để tạo token.

- [ ] **Step 4: Kiểm tra live SharePoint khi có quyền**

  Trên live data source, search từng catalog bằng mã và tên; chọn một item rồi deactivate item ở môi trường kiểm thử hoặc mock provider; save phải báo key không còn khả dụng. Xác nhận query Project chỉ dùng `CustomerId/...` kèm `$expand=CustomerId` và không có request tải toàn list.

- [ ] **Step 5: Rà soát git diff và GitNexus change impact trước khi user yêu cầu commit**

  Run:

  ```powershell
  git diff --check
  git status --short
  ```

  Sau đó gọi `mcp__gitnexus__detect_changes` với repo `ctin-tss` nếu repository đã được index; hiện index chưa có repository này nên ghi nhận limitation, không chạy analyze tự động.

  Expected: không có whitespace error; chỉ các file trong scope cùng thay đổi user có sẵn được liệt kê.

- [ ] **Step 6: Git checkpoint chỉ khi người dùng yêu cầu**

  ```powershell
  git add src/features/supportAccess src/features/supportOrganization/pages/AdmHubPage.tsx test/features/supportAccess test/__mocks__/core/repositories/ListRepository.ts docs/superpowers/specs/2026-08-01-adm-data-scope-searchable-picker-design.md docs/superpowers/plans/2026-08-01-adm-data-scope-searchable-picker.md
  git commit -m "feat(adm): add searchable data scope catalog picker"
  ```

## Plan self-review

### Spec coverage

| Design requirement | Implementing task |
| --- | --- |
| Region fixed picker; Team/Project/Customer searchable picker | Tasks 1, 2, 3, 4 |
| Catalog sources, active filter and business key | Tasks 1, 2 |
| Debounce, search, paging, no bulk load | Tasks 2, 3 |
| Opaque continuation token at UI boundary | Tasks 1, 2, 3 |
| Token selection, no freeform, retry/loading/error | Task 3 |
| JSON contract and stale-key validation at save | Tasks 4, 5 |
| No second free-text path | Task 5 |
| Composition root selects live/mock provider | Task 4 |
| Vietnamese labels, action/status distinction, responsive/a11y | Tasks 3, 4, 6 |
| TKT authorization contract unchanged | Tasks 4, 6 |
| SharePoint field verification and lookup select/expand | Tasks 1, 2, 6 |

### Consistency checks

- Provider contract is created in Task 1 and consumed under the same names in Tasks 2–5.
- `continuationToken` is opaque in UI; only repository/provider consumes SharePoint `nextLink`.
- `resolveKeys` is the final save-time guard in both dialogs.
- No task alters `AuthorizationService`, `DataScopeEvaluator`, `DataScopeConfigValidator` semantics or TKT repository code.
- No unfinished markers or implicit implementation steps are present.
