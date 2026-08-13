# INT Email Template Auto-Selection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automatically render the best Published FRM acknowledgement template in the INT reply modal, retain manual template override/editing, and persist the existing `IsReply` flag only after a truthful email-send result.

**Architecture:** INT owns a narrow reply contract, ViewModel, and orchestration service. FRM extends its existing runtime resolver with a candidate-choice API, while a webpart composition adapter is the only layer that joins FRM, INT, TKT, SharePoint repositories, and the Power Automate transport. TKT exposes a neutral detail extension instead of importing INT.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, SharePoint REST repositories, Jest 29, react-test-renderer.

---

## File map

### FRM-owned files

- Modify `src/features/dynamicForms/models/emailTemplate.ts`: add rendered runtime choice and choice-set result types.
- Modify `src/features/dynamicForms/services/policies/runtimeEmailTemplateResolver.ts`: expose one canonical sorted candidate-selection operation and keep the existing single-template resolver backward compatible.
- Modify `src/features/dynamicForms/services/RuntimeEmailTemplateService.ts`: share render validation and add `prepareChoices` without a second repository read.
- Modify `src/features/dynamicForms/index.ts`: export the new public types/policy function.
- Modify `test/features/dynamicForms/services/RuntimeEmailTemplateService.test.ts`: cover recommendation, alternatives, ambiguity, filtering, and existing behavior.

### INT-owned files

- Create `src/features/intakeRequest/contracts/IIntakeEmailReply.ts`: define context, template gateway, sender, reply service, result, and runtime contracts without FRM/TKT imports.
- Create `src/features/intakeRequest/services/IntakeEmailReplyService.ts`: orchestrate prepare/send/tracking/logging and truthful boolean semantics.
- Create `src/features/intakeRequest/helpers/intakeEmailReplyContext.ts`: map an `IIntakeRequest` to the normalized reply context using verified codes.
- Create `src/features/intakeRequest/viewmodels/useIntakeEmailReplyVM.ts`: own controlled fields, async loading, retry, stale-request protection, manual selection, and send state.
- Replace `src/features/intakeRequest/components/IntakeEmailReplyModal/IntakeEmailReplyModal.tsx`: render only injected ViewModel behavior; remove repository/service construction and cancel writes.
- Create `src/features/intakeRequest/components/IntakeEmailReplyModal/IntakeEmailReplyModal.module.scss`: responsive form/footer rules for mobile, tablet, and desktop.
- Modify `src/features/intakeRequest/models/IIntakeRequest.ts`: add explicit `suggestedCustomerCode` and `suggestedProjectCode` fields.
- Modify `src/features/intakeRequest/helpers/IntakeODataMapper.ts`: map verified lookup child codes.
- Modify `src/features/intakeRequest/pages/intakePage/IntakePage.tsx`: accept the injected runtime and pass a normalized context to the modal.
- Modify `src/features/intakeRequest/index.ts`: export only the new public INT contracts/service/helper needed at composition.
- Create `test/features/intakeRequest/services/IntakeEmailReplyService.test.ts`.
- Create `test/features/intakeRequest/viewmodels/useIntakeEmailReplyVM.test.tsx`.
- Create `test/features/intakeRequest/components/IntakeEmailReplyModal.test.tsx`.
- Create `test/features/intakeRequest/components/IntakeEmailReplyModal.responsive.test.ts`.
- Modify `test/features/intakeRequest/helpers/IntakeODataMapper.test.ts`.

### Composition/TKT boundary files

- Create `src/webparts/tss/composition/intake/FrmIntakeEmailTemplateGateway.ts`: adapt the FRM choice set to INT-owned types and Vietnamese scope labels.
- Create `src/webparts/tss/composition/intake/createIntakeEmailReplyRuntime.ts`: build the INT service from FRM runtime state, Power Automate, and INT SharePoint repositories.
- Create `src/webparts/tss/composition/intake/TicketIntakeEmailReplyExtension.tsx`: own the `autoReplyFromIntake` query parameter and Ticket-to-INT context mapping.
- Modify `src/webparts/tss/composition/modules/platformModule.tsx`: inject the reply runtime into the Intake route.
- Modify `src/webparts/tss/composition/modules/tktModule.tsx`: inject the composition-owned Ticket detail extension.
- Modify `src/features/tickets/pages/detailPage/TicketDetailRoutePage.tsx`: pass a neutral extension renderer.
- Modify `src/features/tickets/pages/detailPage/DetailPage.tsx`: render the neutral extension and remove all INT/router reply logic.
- Create `test/webparts/tss/composition/intake/FrmIntakeEmailTemplateGateway.test.ts`.
- Create `test/webparts/tss/composition/intake/TicketIntakeEmailReplyExtension.test.tsx`.
- Create `test/features/tickets/pages/TicketDetailExtension.test.tsx`.
- Create `test/webparts/tss/composition/modules/tktModuleEmailReply.test.tsx`.
- Modify `test/webparts/tss/composition/platformModule.test.ts` to assert runtime injection.

## Task 1: Extend the canonical FRM runtime resolver

**Files:**
- Modify: `src/features/dynamicForms/models/emailTemplate.ts`
- Modify: `src/features/dynamicForms/services/policies/runtimeEmailTemplateResolver.ts`
- Modify: `src/features/dynamicForms/services/RuntimeEmailTemplateService.ts`
- Modify: `src/features/dynamicForms/index.ts`
- Test: `test/features/dynamicForms/services/RuntimeEmailTemplateService.test.ts`

- [ ] **Step 1: Write failing choice-preparation tests**

Add tests that call the new method with Customer, Project, and Default candidates and assert all eligible options are sorted while Customer is recommended:

```typescript
const result = await service.prepareChoices(context);
expect(result.recommendedKey).toBe(result.choices[0].key);
expect(result.choices.map((choice) => choice.scope.type)).toEqual([
  "Customer", "Project", "Default",
]);
expect(result.choices[0]).toEqual(expect.objectContaining({
  name: "Mẫu khách hàng",
  subject: "Customer TKT-0001",
}));
```

Add an equal-rank/equal-priority case:

```typescript
const result = await service.prepareChoices(context);
expect(result.recommendedKey).toBeUndefined();
expect(result.isAmbiguous).toBe(true);
expect(result.choices).toHaveLength(2);
```

Also assert Draft/mismatched candidates are excluded and that `resolveAndRender` still rejects ambiguity with `AMBIGUOUS_TEMPLATE`.

- [ ] **Step 2: Run the focused FRM test and verify RED**

Run:

```powershell
npx jest --config jest.config.js test/features/dynamicForms/services/RuntimeEmailTemplateService.test.ts --runInBand
```

Expected: FAIL because `RuntimeEmailTemplateService.prepareChoices` and the new result types do not exist.

- [ ] **Step 3: Add runtime choice types**

Add to `emailTemplate.ts`:

```typescript
export interface IRenderedEmailTemplateChoice extends IRenderedEmailTemplate {
  readonly key: string;
  readonly name: string;
}

export interface IRenderedEmailTemplateChoiceSet {
  readonly choices: readonly IRenderedEmailTemplateChoice[];
  readonly recommendedKey?: string;
  readonly isAmbiguous: boolean;
}
```

- [ ] **Step 4: Extract canonical candidate selection**

Add a policy result and function that contain the current filtering/sorting exactly once:

```typescript
export interface IRuntimeEmailTemplateCandidates {
  readonly candidates: readonly IEmailTemplate[];
  readonly recommended?: IEmailTemplate;
  readonly isAmbiguous: boolean;
}

export const selectRuntimeEmailTemplateCandidates = (
  templates: readonly IEmailTemplate[],
  context: IRuntimeEmailTemplateContext,
): IRuntimeEmailTemplateCandidates => {
  const candidates = templates
    .filter((template) =>
      template.status === "Published"
      && template.templateType === context.templateType)
    .filter((template) => {
      if (template.scope.type === "Default") return true;
      const expected = contextKey(template.scope.type, context);
      return !!expected?.trim()
        && normalizeKey(expected) === normalizeKey(template.scope.valueKey);
    })
    .sort((left, right) =>
      scopeRank(left) - scopeRank(right)
      || left.priority - right.priority);
  if (!candidates.length) {
    throw new EmailTemplateResolutionError(
      "NO_TEMPLATE",
      `Không có mẫu email đã phát hành phù hợp cho loại '${context.templateType}'.`,
    );
  }
  const winner = candidates[0];
  const isAmbiguous = candidates.filter((candidate) =>
    scopeRank(candidate) === scopeRank(winner) && candidate.priority === winner.priority,
  ).length > 1;
  return { candidates, recommended: isAmbiguous ? undefined : winner, isAmbiguous };
};
```

Rewrite `resolveRuntimeEmailTemplate` to call this function and preserve its existing `AMBIGUOUS_TEMPLATE` exception.

- [ ] **Step 5: Implement one-read rendered choices**

Refactor `RuntimeEmailTemplateService` to a private renderer and add:

```typescript
public async prepareChoices(
  context: IRuntimeEmailTemplateContext,
  signal?: AbortSignal,
): Promise<IRenderedEmailTemplateChoiceSet> {
  const selection = selectRuntimeEmailTemplateCandidates(
    await this.templates.list(signal),
    context,
  );
  const rendered = selection.candidates.map((template) => ({
    template,
    choice: {
      ...this.renderTemplate(template, context),
      key: this.getChoiceKey(template),
      name: template.name,
    },
  }));
  const validSelection = selectRuntimeEmailTemplateCandidates(
    rendered.map(({ template }) => template),
    context,
  );
  return {
    choices: rendered.map(({ choice }) => choice),
    recommendedKey: validSelection.recommended
      ? this.getChoiceKey(validSelection.recommended)
      : undefined,
    isAmbiguous: validSelection.isAmbiguous,
  };
}
```

Use persisted ID for the primary key and a deterministic hash of identity/name/priority/content only for mock candidates. Keep `resolveAndRender` calling the same private render validation.

- [ ] **Step 6: Export and verify FRM behavior**

Export the new types and candidate function from `src/features/dynamicForms/index.ts`, then rerun the focused test. Expected: PASS with existing `resolveAndRender` tests unchanged.

## Task 2: Create the INT-owned reply contract and orchestration service

**Files:**
- Create: `src/features/intakeRequest/contracts/IIntakeEmailReply.ts`
- Create: `src/features/intakeRequest/services/IntakeEmailReplyService.ts`
- Modify: `src/features/intakeRequest/index.ts`
- Test: `test/features/intakeRequest/services/IntakeEmailReplyService.test.ts`

- [ ] **Step 1: Write service tests for truthful send semantics**

Create fakes for the gateway, sender, command repository, and log repository. Cover:

```typescript
await expect(service.prepare(context)).resolves.toBe(choiceSet);
await expect(service.send(sendInput)).rejects.toThrow("Không thể gửi email phản hồi");
expect(commandRepository.updateIntake).not.toHaveBeenCalled();
expect(logRepository.addNotificationLog).toHaveBeenCalledWith(
  expect.objectContaining({ status: "Failed", actionType: "SendEmailReply" }),
);
```

For success:

```typescript
await expect(service.send(sendInput)).resolves.toEqual({ status: "sent" });
expect(commandRepository.updateIntake).toHaveBeenCalledWith(42, { IsReply: true });
expect(logRepository.addNotificationLog).toHaveBeenCalledWith(
  expect.objectContaining({ status: "Success", intakeId: 42 }),
);
```

For tracking failure after a successful transport:

```typescript
commandRepository.updateIntake.mockRejectedValue(new Error("SharePoint unavailable"));
await expect(service.send(sendInput)).resolves.toEqual({
  status: "sent_with_tracking_error",
  warning: expect.stringContaining("đã được gửi"),
});
expect(sender.send).toHaveBeenCalledTimes(1);
```

- [ ] **Step 2: Run the service test and verify RED**

Run:

```powershell
npx jest --config jest.config.js test/features/intakeRequest/services/IntakeEmailReplyService.test.ts --runInBand
```

Expected: FAIL because the contract and service files do not exist.

- [ ] **Step 3: Define INT-only contracts**

Define exact public shapes without importing FRM or TKT:

```typescript
export interface IIntakeEmailReplyContext {
  readonly intakeId?: number;
  readonly ticketId?: number;
  readonly referenceCode: string;
  readonly recipientEmail: string;
  readonly recipientName: string;
  readonly customerKey?: string;
  readonly projectKey?: string;
  readonly ticketTypeKey?: string;
  readonly severityCode?: string;
  readonly statusKey?: string;
  readonly summary?: string;
  readonly issueDescription?: string;
  readonly assigneeName?: string;
  readonly assigneeEmail?: string;
  readonly rootCause?: string;
  readonly workaround?: string;
  readonly resolution?: string;
}

export interface IIntakeEmailTemplateChoice {
  readonly key: string;
  readonly name: string;
  readonly scopeLabel: string;
  readonly subject: string;
  readonly body: string;
}

export interface IIntakeEmailTemplateChoiceSet {
  readonly choices: readonly IIntakeEmailTemplateChoice[];
  readonly recommendedKey?: string;
  readonly warning?: string;
}

export interface IIntakeEmailReplyRuntime {
  readonly status: "loading" | "ready" | "error";
  readonly error?: string;
  readonly service?: IIntakeEmailReplyService;
  retry(): void;
}
```

Add gateway/sender/service/send-input/send-result interfaces to the same file.

- [ ] **Step 4: Implement orchestration**

Implement `IntakeEmailReplyService` so `false` and thrown transport errors use one failure path, failed logging is best effort, `IsReply=true` is written only after transport success, and a failed tracking write returns `sent_with_tracking_error` without resending.

Use a multiple-recipient-aware validator:

```typescript
const isValidRecipientList = (value: string): boolean => {
  const addresses = value.split(/[,;]/).map((item) => item.trim()).filter(Boolean);
  return addresses.length > 0 && addresses.every((address) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address),
  );
};
```

- [ ] **Step 5: Export and verify service**

Export INT contracts and `IntakeEmailReplyService` from the feature barrel. Rerun the focused service test; expected: PASS.

## Task 3: Preserve verified Intake scope keys

**Files:**
- Modify: `src/features/intakeRequest/models/IIntakeRequest.ts`
- Modify: `src/features/intakeRequest/helpers/IntakeODataMapper.ts`
- Create: `src/features/intakeRequest/helpers/intakeEmailReplyContext.ts`
- Modify: `test/features/intakeRequest/helpers/IntakeODataMapper.test.ts`
- Create: `test/features/intakeRequest/helpers/intakeEmailReplyContext.test.ts`

- [ ] **Step 1: Write failing mapper/context tests**

Extend the mapper fixture with expanded lookup values and assert:

```typescript
expect(result.suggestedCustomerCode).toBe("CUST-EVN");
expect(result.suggestedProjectCode).toBe("PROJ-EVN");
```

Test normalized context mapping:

```typescript
expect(createIntakeEmailReplyContext(intake)).toEqual(expect.objectContaining({
  intakeId: intake.id,
  referenceCode: intake.convertedTicketId,
  customerKey: "CUST-EVN",
  projectKey: "PROJ-EVN",
  ticketTypeKey: intake.ticketType,
  severityCode: intake.severityCode,
  statusKey: undefined,
  summary: intake.subject,
  issueDescription: intake.content,
}));
```

- [ ] **Step 2: Run the two focused tests and verify RED**

Run:

```powershell
npx jest --config jest.config.js test/features/intakeRequest/helpers/IntakeODataMapper.test.ts test/features/intakeRequest/helpers/intakeEmailReplyContext.test.ts --runInBand
```

Expected: FAIL because verified code fields/helper do not exist.

- [ ] **Step 3: Map child codes without changing the SharePoint query**

Add optional code fields to `IIntakeRequest`, then map directly from the already expanded objects:

```typescript
suggestedCustomerCode: typeof item.SuggestedCustomerId === "object"
  ? String((item.SuggestedCustomerId as Record<string, unknown>).CustomerCode || "").trim() || undefined
  : undefined,
suggestedProjectCode: typeof item.SuggestedProjectId === "object"
  ? String((item.SuggestedProjectId as Record<string, unknown>).ProjectCode || "").trim() || undefined
  : undefined,
```

Do not parse the display label and do not use numeric lookup IDs as FRM scope keys.

- [ ] **Step 4: Implement and verify context mapping**

Create `createIntakeEmailReplyContext` with the exact fallback order:

```typescript
referenceCode: item.convertedTicketId
  ? String(item.convertedTicketId)
  : item.requestNumber || item.intakeCode,
recipientEmail: item.senderEmail || "",
recipientName: item.senderName || "",
customerKey: item.suggestedCustomerCode,
projectKey: item.suggestedProjectCode,
statusKey: undefined,
```

Rerun both tests; expected: PASS.

## Task 4: Build the reply ViewModel and responsive modal

**Files:**
- Create: `src/features/intakeRequest/viewmodels/useIntakeEmailReplyVM.ts`
- Replace: `src/features/intakeRequest/components/IntakeEmailReplyModal/IntakeEmailReplyModal.tsx`
- Create: `src/features/intakeRequest/components/IntakeEmailReplyModal/IntakeEmailReplyModal.module.scss`
- Test: `test/features/intakeRequest/viewmodels/useIntakeEmailReplyVM.test.tsx`
- Test: `test/features/intakeRequest/components/IntakeEmailReplyModal.test.tsx`
- Test: `test/features/intakeRequest/components/IntakeEmailReplyModal.responsive.test.ts`

- [ ] **Step 1: Write failing ViewModel tests**

Use the existing `renderHook` helper to cover recommended auto-selection:

```typescript
expect(vm.selectedTemplateKey).toBe("customer-template");
expect(vm.subject).toBe("Đã tiếp nhận TKT-001");
expect(vm.body).toBe("Kính gửi Nguyễn Văn A");
```

Cover manual selection and editing, runtime retry, ambiguous warning, transport failure, partial success, and a deferred first request that resolves after the target changes. The stale response must not change the second target's selected key/subject/body.

- [ ] **Step 2: Run the ViewModel test and verify RED**

Run:

```powershell
npx jest --config jest.config.js test/features/intakeRequest/viewmodels/useIntakeEmailReplyVM.test.tsx --runInBand
```

Expected: FAIL because the hook does not exist.

- [ ] **Step 3: Implement controlled ViewModel state**

Return the following stable UI surface:

```typescript
return {
  choices,
  selectedTemplateKey,
  recipientEmail,
  recipientName,
  subject,
  body,
  isLoading,
  isSending,
  isSendLocked,
  error,
  warning,
  success,
  setRecipientEmail,
  setSubject,
  setBody,
  selectTemplate,
  retry,
  send,
};
```

On each open/target key, reset session state. Use an `AbortController` and disposed flag around `service.prepare`. Only the initial/retry load may apply recommendation content; unrelated rerenders never rerun preparation or overwrite manual edits.

- [ ] **Step 4: Write failing modal/component and responsive tests**

Mock the ViewModel and assert Vietnamese labels, eligible dropdown options, loading/disabled send state, retry action, and that cancel only calls `onClose`.

For responsive CSS, read the SCSS source and assert it contains the three project checkpoints:

```typescript
expect(source).toContain("@media (max-width: 768px)");
expect(source).toContain("@media (min-width: 769px) and (max-width: 1024px)");
expect(source).toContain("@media (min-width: 1025px)");
```

- [ ] **Step 5: Replace the modal with a render-only component**

The new props are:

```typescript
export interface IIntakeEmailReplyModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly context?: IIntakeEmailReplyContext;
  readonly runtime: IIntakeEmailReplyRuntime;
  readonly onSent?: () => void;
}
```

Remove imports of `WebPartContext`, `SharePointEmailTemplateRepository`,
`renderEmailVariables`, `PowerAutomateEmailService`, `IntakeLogRepository`, and
`IntakeCommandRepository`. Use `type="email"`, inline field errors/alert text,
the existing `ActionButton`, and set `searchable={choices.length > 8}` on the
dropdown so small lists remain direct.

- [ ] **Step 6: Add responsive classes and verify UI tests**

Add `.form` and `.footer` with `min-width: 0`, `width: 100%`, wrapping tablet/desktop footer, and a stacked full-width mobile footer. Run all three Task 4 tests; expected: PASS.

## Task 5: Compose FRM and INT without cross-feature repository imports

**Files:**
- Create: `src/webparts/tss/composition/intake/FrmIntakeEmailTemplateGateway.ts`
- Create: `src/webparts/tss/composition/intake/createIntakeEmailReplyRuntime.ts`
- Modify: `src/webparts/tss/composition/modules/platformModule.tsx`
- Modify: `src/features/intakeRequest/pages/intakePage/IntakePage.tsx`
- Test: `test/webparts/tss/composition/intake/FrmIntakeEmailTemplateGateway.test.ts`
- Modify: `test/webparts/tss/composition/platformModule.test.ts`

- [ ] **Step 1: Write failing adapter/runtime tests**

Assert the adapter always requests `Acknowledgement`, maps all supported variables, and converts FRM scope metadata to Vietnamese labels:

```typescript
expect(runtimeEmailService.prepareChoices).toHaveBeenCalledWith(
  expect.objectContaining({
    templateType: "Acknowledgement",
    customerKey: "CUST-01",
    variables: expect.objectContaining({
      TicketNumber: "TKT-001",
      RequesterEmail: "khachhang@example.com",
      IssueDescription: "Không đăng nhập được",
    }),
  }),
  signal,
);
expect(result.choices[0].scopeLabel).toBe("Khách hàng: CUST-01");
```

Test runtime states `loading`, `error`, and `ready`, including delegation to FRM retry.

- [ ] **Step 2: Run composition adapter tests and verify RED**

Run:

```powershell
npx jest --config jest.config.js test/webparts/tss/composition/intake/FrmIntakeEmailTemplateGateway.test.ts --runInBand
```

Expected: FAIL because composition adapter/runtime factory files do not exist.

- [ ] **Step 3: Implement the FRM-to-INT adapter**

Map the INT context to FRM without leaking FRM types back to INT:

```typescript
return this.runtimeEmailTemplates.prepareChoices({
  templateType: "Acknowledgement",
  customerKey: context.customerKey,
  projectKey: context.projectKey,
  ticketTypeKey: context.ticketTypeKey,
  severityCode: context.severityCode,
  statusKey: context.statusKey,
  variables: {
    TicketNumber: context.referenceCode,
    Summary: context.summary,
    Status: context.statusKey,
    SeverityCode: context.severityCode,
    RequesterName: context.recipientName,
    RequesterEmail: context.recipientEmail,
    AssigneeName: context.assigneeName,
    AssigneeEmail: context.assigneeEmail,
    IssueDescription: context.issueDescription,
    RootCause: context.rootCause,
    Workaround: context.workaround,
    Resolution: context.resolution,
  },
}, signal);
```

If FRM reports ambiguity, return no recommendation and the Vietnamese manual-selection warning.

- [ ] **Step 4: Implement runtime construction**

Map FRM loading/error directly. For ready state, create:

```typescript
new IntakeEmailReplyService(
  new FrmIntakeEmailTemplateGateway(frm.services.runtimeEmailService),
  {
    send: (payload) => emailService.sendEmail({
      receiver: {
        email: payload.recipientEmail,
        name: payload.recipientName || payload.recipientEmail,
      },
      subject: payload.subject,
      emailContent: payload.body,
    }),
  },
  new IntakeCommandRepository(new IntakeRequestRepository(context)),
  new IntakeLogRepository(context),
)
```

Do not modify `src/core`. Preserve the boolean transport result.

- [ ] **Step 5: Inject the runtime into IntakePage**

Add `emailReplyRuntime` to `IIntakePageProps`, pass it through `IntakeRoutePage`, create it inside the existing `platformModule` memo, and replace the old modal props with:

```tsx
<IntakeEmailReplyModal
  isOpen={vm.isReplyOpen}
  onClose={vm.closeReplyModal}
  context={vm.targetReplyItem
    ? createIntakeEmailReplyContext(vm.targetReplyItem)
    : undefined}
  runtime={emailReplyRuntime}
  onSent={() => void vm.refresh()}
/>
```

Do not call `vm.markAsReplied`; the service owns the authoritative write.

- [ ] **Step 6: Verify adapter/platform tests**

Rerun `FrmIntakeEmailTemplateGateway.test.ts` and
`test/webparts/tss/composition/platformModule.test.ts`. Expected: PASS and
`IntakeRoutePage` receives the ready/loading/error runtime contract.

## Task 6: Move post-conversion reply integration out of TKT

**Files:**
- Create: `src/webparts/tss/composition/intake/TicketIntakeEmailReplyExtension.tsx`
- Modify: `src/features/tickets/pages/detailPage/DetailPage.tsx`
- Modify: `src/features/tickets/pages/detailPage/TicketDetailRoutePage.tsx`
- Modify: `src/webparts/tss/composition/modules/tktModule.tsx`
- Test: `test/webparts/tss/composition/intake/TicketIntakeEmailReplyExtension.test.tsx`
- Test: `test/features/tickets/pages/TicketDetailExtension.test.tsx`
- Test: `test/webparts/tss/composition/modules/tktModuleEmailReply.test.tsx`

- [ ] **Step 1: Write failing extension/dependency tests**

Test the query-driven composition component with `autoReplyFromIntake=42`:

```typescript
expect(modal.props.isOpen).toBe(true);
expect(modal.props.context).toEqual(expect.objectContaining({
  intakeId: 42,
  ticketId: ticket.id,
  referenceCode: ticket.ticketNumber,
  customerKey: ticket.customerSnapshot?.code,
  projectKey: ticket.projectSnapshot?.code,
  statusKey: ticket.status,
}));
```

Assert the consumed query parameter is removed with `{ replace: true }`, clean success navigates to `/intake`, and invalid IDs do not create an Intake ID.

Add a source-boundary assertion or direct import test ensuring `DetailPage.tsx` no longer contains `@features/intakeRequest`.

- [ ] **Step 2: Run focused extension tests and verify RED**

Run:

```powershell
npx jest --config jest.config.js test/webparts/tss/composition/intake/TicketIntakeEmailReplyExtension.test.tsx --runInBand
```

Expected: FAIL because the extension and neutral TKT render contract do not exist.

- [ ] **Step 3: Add neutral TKT detail extension rendering**

Add to `ITicketDetailPageProps` and route props:

```typescript
readonly renderExtension?: (ticket: ITicket) => React.ReactNode;
```

Render `{renderExtension?.(vm.ticket)}` after the timeline. Remove `useSearchParams`, `useNavigate`, reply state/effect, and `IntakeEmailReplyModal` from TKT.

- [ ] **Step 4: Implement the composition-owned extension**

The component receives only `ticket` and `runtime`, maps Ticket snapshots and supported variables, owns the query parameter lifecycle, and renders `IntakeEmailReplyModal`.

Consume the parameter with a cloned search object to avoid mutating React Router state in place:

```typescript
const next = new URLSearchParams(searchParams);
next.delete("autoReplyFromIntake");
setSearchParams(next, { replace: true });
```

- [ ] **Step 5: Inject from tktModule and verify**

Build the same INT runtime contract in `tktModule` and pass:

```tsx
renderExtension={(ticket) => (
  <TicketIntakeEmailReplyExtension ticket={ticket} runtime={emailReplyRuntime} />
)}
```

Update the memo dependency list, then rerun extension, Ticket detail, and TKT composition tests. Expected: PASS with no TKT-to-INT import.

## Task 7: Full regression, responsive checkpoints, and architectural audit

**Files:**
- Review all files listed above.
- Do not stage or commit; leave changes in the worktree.

- [ ] **Step 1: Run focused feature suites**

Run:

```powershell
npx jest --config jest.config.js test/features/dynamicForms/services/RuntimeEmailTemplateService.test.ts test/features/intakeRequest test/webparts/tss/composition/intake --runInBand
```

Expected: all focused suites PASS.

- [ ] **Step 2: Run Ticket/composition regression suites**

Run:

```powershell
npx jest --config jest.config.js test/features/tickets/pages test/webparts/tss/composition --runInBand
```

Expected: all related Ticket and composition suites PASS. If an existing unrelated dirty-worktree MDM test fails, isolate and report it without changing MDM files.

- [ ] **Step 3: Run production TypeScript/SPFx build**

Run:

```powershell
npm run build
```

Expected: exit code 0 with SPFx bundle/package output and no TypeScript errors.

- [ ] **Step 4: Verify mobile/tablet/desktop checkpoints**

At viewport widths 390px, 900px, and 1440px, verify the modal has no horizontal overflow, alerts remain readable, dropdown/input labels remain visible, and footer actions stack only on mobile. If a runnable local SharePoint page is unavailable, retain the responsive source test and report that browser visual QA could not be completed.

- [ ] **Step 5: Run repository hygiene checks**

Run:

```powershell
git diff --check
rg -n "SharePointEmailTemplateRepository|PowerAutomateEmailService|IntakeLogRepository|IntakeCommandRepository|@features/intakeRequest" src/features/intakeRequest/components/IntakeEmailReplyModal src/features/tickets/pages/detailPage
git status --short
```

Expected: `git diff --check` passes; the forbidden-import search returns no matches; unrelated MDM worktree changes remain untouched.

- [ ] **Step 6: Run GitNexus change detection and inspect final diff**

Call GitNexus `detect_changes` for the worktree, inspect direct dependents of changed FRM/TKT public symbols, and review:

```powershell
git diff -- src/features/dynamicForms src/features/intakeRequest src/features/tickets/pages/detailPage src/webparts/tss/composition test/features/dynamicForms test/features/intakeRequest test/webparts/tss/composition
```

Expected: only the approved INT email-reply architecture is present. Leave all files unstaged for user review.
