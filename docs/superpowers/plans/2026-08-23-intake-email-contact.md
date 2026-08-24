# Intake Email Contact Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fill the acknowledgement email's engineer name and phone from the ticket assignee, or from the operator who creates the ticket when it is still unassigned.

**Architecture:** The ticket UI read mapper will retain the assigned person's display name. The TKT composition boundary will select either the assigned engineer or the current operator, and a composition-layer SharePoint resolver will query HRM `LST_Employees` by email, preferring employee `Title` and returning `Phone`. The FRM email gateway receives that resolved contact to populate its existing template variables without changing the email-template contract.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, SharePoint REST through `ListRepository`, Jest.

**Spec:** Approved inline design from the 2026-08-23 intake-email diagnostic: use the assigned ticket engineer when present; otherwise identify the operator as the acknowledgement contact; resolve HRM name from `LST_Employees.Title` and phone from verified internal field `Phone`; log a JSON diagnostic without exposing a phone number in the log.

## Global Constraints

- Preserve the established `Page/Component → ViewModel → Service → Repository` boundaries; compose integrations under `src/webparts`.
- Keep React 17 and Fluent UI v8 compatibility; this change adds no UI.
- For HRM names, always use `LST_Employees.Title` before `Account.Title`.
- A Person field read must select sub-properties and expand the Person field.
- Use bounded SharePoint reads (`top: 2`); do not call `ensureUser` on a read path.
- Keep the existing dirty worktree changes intact; do not stage, commit, or push.

---

### Task 1: Preserve the ticket assignee's display name

**Files:**
- Modify: `src/features/tickets/models/ITicket.ts`
- Modify: `src/features/tickets/adapters/TicketUiReadModelMapper.ts`
- Test: `test/features/tickets/adapters/TicketUiReadModelMapper.test.ts`

**Interfaces:**
- Consumes: `ITicketReadModel.primaryAssigneeName?: string`.
- Produces: `ITicket.assigneeName?: string`, mapped from the canonical read model.

- [ ] **Step 1: Write the failing mapper test**

```typescript
expect(mapReadModelToTicket({ ...readModel, primaryAssigneeName: "Nguyễn Văn Minh" }))
  .toEqual(expect.objectContaining({ assigneeName: "Nguyễn Văn Minh" }));
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `./node_modules/.bin/jest test/features/tickets/adapters/TicketUiReadModelMapper.test.ts --runInBand`

- [ ] **Step 3: Add the presentation property and mapping**

```typescript
// ITicket
assigneeName?: string;

// mapReadModelToTicket
assigneeName: readModel.primaryAssigneeName,
```

- [ ] **Step 4: Run the mapper test to verify it passes**

Run: `./node_modules/.bin/jest test/features/tickets/adapters/TicketUiReadModelMapper.test.ts --runInBand`

### Task 2: Resolve acknowledgement contact details from HRM

**Files:**
- Create: `src/webparts/tss/composition/intake/SharePointIntakeEmailContactResolver.ts`
- Modify: `src/webparts/tss/composition/intake/FrmIntakeEmailTemplateGateway.ts`
- Modify: `src/webparts/tss/composition/intake/createIntakeEmailReplyRuntime.ts`
- Test: `test/webparts/tss/composition/intake/FrmIntakeEmailTemplateGateway.test.ts`

**Interfaces:**
- Consumes: `email?: string`, `fallbackName?: string`.
- Produces: `IIntakeEmailContactResolver.resolve({ email, fallbackName }): Promise<{ name?: string; phone?: string }>`.
- Produces: `AssigneeName`, `AssigneeEmail`, and `AssigneePhone` values passed to `RuntimeEmailTemplateService.prepareChoices`.

- [ ] **Step 1: Write a gateway test using an HRM contact resolver stub**

```typescript
const contactResolver = {
  resolve: jest.fn().mockResolvedValue({ name: "Trần Văn B", phone: "0901000000" }),
};
expect(runtimeEmailService.prepareChoices).toHaveBeenCalledWith(
  expect.objectContaining({
    variables: expect.objectContaining({
      AssigneeName: "Trần Văn B",
      AssigneeEmail: "agent@ctin.vn",
      AssigneePhone: "0901000000",
    }),
  }),
  expect.anything(),
);
```

- [ ] **Step 2: Run the gateway test to verify it fails**

Run: `./node_modules/.bin/jest test/webparts/tss/composition/intake/FrmIntakeEmailTemplateGateway.test.ts --runInBand`

- [ ] **Step 3: Implement the bounded HRM resolver**

```typescript
await this.getItems<IHrmEmailContactItem>(ENV_EMPLOYEES_LIST_TITLE, {
  select: ["Title", "Phone", "AccountEmail", "Account/EMail", "Account/Title"],
  expand: ["Account"],
  filter: `Account/EMail eq '${escapedEmail}'`,
  top: 2,
});
```

Return `item.Title?.trim()` before the fallback name and return `item.Phone?.trim()` for the existing `AssigneePhone` variable. If no email, no record, or the read fails, preserve the fallback name and omit the phone so acknowledgement sending remains available. Do not include a phone value in the JSON diagnostic.

- [ ] **Step 4: Inject the resolver from `createIntakeEmailReplyRuntime` and populate gateway variables**

```typescript
new FrmIntakeEmailTemplateGateway(
  frm.services.runtimeEmailService,
  new SharePointIntakeEmailContactResolver(context),
);
```

- [ ] **Step 5: Run the gateway test to verify it passes**

Run: `./node_modules/.bin/jest test/webparts/tss/composition/intake/FrmIntakeEmailTemplateGateway.test.ts --runInBand`

### Task 3: Select the assigned engineer or acknowledgement operator

**Files:**
- Modify: `src/webparts/tss/composition/intake/TicketIntakeEmailReplyExtension.tsx`
- Modify: `src/webparts/tss/composition/modules/tktModule.tsx`
- Test: `test/webparts/tss/composition/intake/TicketIntakeEmailReplyExtension.test.tsx`

**Interfaces:**
- Consumes: `ITicket.assigneeEmail`, `ITicket.assigneeName`, and `ICurrentUser.displayName`/`email`.
- Produces: the email reply context `assigneeName` and `assigneeEmail` for the selected acknowledgement contact.

- [ ] **Step 1: Write extension test coverage for both selection cases**

```typescript
// Assigned ticket wins over the operator.
expect(modal.props.context).toEqual(expect.objectContaining({
  assigneeName: "Kỹ sư được phân công",
  assigneeEmail: "engineer@ctin.vn",
}));

// Unassigned ticket falls back to the user who created it.
expect(modal.props.context).toEqual(expect.objectContaining({
  assigneeName: "Điều phối viên",
  assigneeEmail: "operator@ctin.vn",
}));
```

- [ ] **Step 2: Run the extension test to verify it fails**

Run: `./node_modules/.bin/jest test/webparts/tss/composition/intake/TicketIntakeEmailReplyExtension.test.tsx --runInBand`

- [ ] **Step 3: Pass the current user from `tktModule` and use it only for an unassigned ticket**

```typescript
const assigneeEmail = ticket.assigneeEmail?.trim() || operator.email?.trim();
const assigneeName = ticket.assigneeEmail?.trim()
  ? ticket.assigneeName?.trim()
  : operator.displayName?.trim() || operator.email?.trim();
```

- [ ] **Step 4: Run all affected tests and the SPFx type check**

Run: `./node_modules/.bin/jest test/features/tickets/adapters/TicketUiReadModelMapper.test.ts test/webparts/tss/composition/intake/FrmIntakeEmailTemplateGateway.test.ts test/webparts/tss/composition/intake/TicketIntakeEmailReplyExtension.test.tsx --runInBand`

Run: `gulp bundle --ship`

- [ ] **Step 5: Leave the verified changes unstaged for user review**

No Git staging, commit, or push is authorized for this task.
