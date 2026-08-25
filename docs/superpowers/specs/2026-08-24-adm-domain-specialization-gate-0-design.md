# Technical Design — Gate 0: ADM Domain, Specialization, Technology

**Date:** 2026-08-24  
**Status:** Gate 0 contract accepted. The candidate was BA-approved and production seed completed on 2026-08-25; the original Gate 0 scope and boundaries remain unchanged.
**Scope:** Gate 0 only. This document does not provision SharePoint, change application code, or activate ticket routing.

## 1. Purpose and boundaries

Gate 0 converts the approved business model into an ADM contract that Phase 1 can implement in small, independently verifiable slices.

- The approved hierarchy is Domain → Specialization → Technology; there is no TechnologyGroup.
- Phase 1 owns ADM taxonomy, capability data, and an ADM-only routing simulator. It must not change TSS_Tickets, ticket forms, ticket triage, production routing, assignment, Intake, or Reporting.
- Phase 2 owns the optional Ticket fields, classification, routing gateway integration, capability filtering at assignment, and cutover.

The controlling requirement overlay is [the ADM SRS change addendum](../../../.docs/documents/2026-08-24-adm-domain-specialization-srs-change-addendum.md). The baseline SRS workbook-derived document stays unmodified until its source workbook is versioned.

## 2. Evidence used

- The full SharePoint snapshot checked at 2026-08-24T03:19:18.052Z is complete: 42 lists, 4,166 field rows, no inspection errors.
- TSS_Domains, TSS_Specializations, TSS_Technologies, and TSS_EmployeeCapabilities do not exist in that snapshot.
- TSS_TeamScopes.ScopeType has Technology but not Specialization; ScopeValueKey is indexed text.
- TSS_Tickets.TechnologyKey exists as optional, non-indexed text. It is compatibility data only and is not altered in Phase 1.
- ADM routing currently canonicalizes regions to Miền Bắc, Miền Trung, Miền Nam, and Toàn quốc. Existing ticket routing region resolution has critical upstream impact; Gate 0 and Phase 1 do not change it.

## 3. Provisioning contract

Create the lists and fields additively with migration ID 20260824-adm-domain-specialization-v1. Display and internal names are the same for custom fields when first created. The migration must inspect existing schema before creating an object, then inspect again after completion. Re-running it must be a no-op for a matching contract and must fail descriptively for an incompatible existing object.

| List | Business key | Parent lookup | Main indexed fields |
| --- | --- | --- | --- |
| TSS_Domains | DomainCode unique | — | Title, DomainCode, SortOrder, IsActive |
| TSS_Specializations | SpecializationCode unique | DomainId → TSS_Domains required | Title, SpecializationCode, DomainId, SortOrder, IsActive |
| TSS_Technologies | TechnologyCode unique | SpecializationId → TSS_Specializations required | Title, TechnologyCode, SpecializationId, SortOrder, IsActive |
| TSS_EmployeeCapabilities | CapabilityKey unique | EmployeeId → TSS_Employees, SpecializationId → TSS_Specializations; both required | all filter fields defined in the addendum |

Title is presentation only and is never a relationship key. List authors must use lookup IDs for SharePoint writes and select/expand lookup child fields on reads.

### 3.1 CapabilityKey

CapabilityKey enforces a business uniqueness that SharePoint cannot express as a compound index:

EMP:{EmployeeId}|SP:{SpecializationCode}|RG:{RegionKey}|ROLE:{CapabilityRole}|PRJ:{ProjectCode-or-ALL}

- RegionKey is exactly Miền Bắc, Miền Trung, Miền Nam, or Toàn quốc.
- A blank ProjectId is encoded as ALL.
- Updating MaxSupportLevel, dates, or active state updates the same keyed record rather than adding a duplicate.
- Service validation must also query the key before write and reject an attempted duplicate with a clear error; the unique SharePoint field is the final concurrency guard.

### 3.2 Region contract

The new capability Region Choice uses exactly: Miền Bắc, Miền Trung, Miền Nam, Toàn quốc.

This matches the ADM routing canonical values. Legacy Employee choices (Bắc, Trung, Nam, Toàn Quốc) and other display variants are normalized only at the existing boundary; Gate 0 does not revise that runtime behavior. A later Phase 2 change touching ticket region resolution requires a fresh upstream impact analysis and regression coverage.

### 3.3 Routing scope contract

Phase 1D adds Specialization to the existing TSS_TeamScopes.ScopeType Choice. It continues to use the existing generic ScopeValueKey:

- ScopeType = Specialization → active SpecializationCode
- ScopeType = Technology → active TechnologyCode

No lookup field is added to TSS_TeamScopes. Service validation and the selector resolve codes from active master data; free-text entry is not allowed. Matcher order is Priority ASC, then Project > Customer > Technology > Specialization > Region > SLA/Severity > Default, then TeamCode ASC.

## 4. Migration and rollback

1. Read current list/field definitions by internal name; do not infer them from display names.
2. Create the three taxonomy lists with their non-lookup fields and indexes.
3. Create DomainId only after TSS_Domains exists; create SpecializationId only after TSS_Specializations exists.
4. Create the capability list only after TSS_Employees, TSS_Specializations, and TSS_Projects are verified.
5. Set unique enforcement and indexes before any seed import.
6. Record the migration through the project’s existing migration mechanism; do not create a speculative migration-history list.
7. Inspect the final field type, lookup target, requiredness, uniqueness, index, and choice values.

Rollback is deployment deactivation or migration compensation for newly created empty schema only. It never deletes seeded business records or Ticket data. An incompatible pre-existing list/field is a stop condition, not a target for destructive repair.

## 5. Seed and data quality

The full candidate is [seed candidate JSON](../../../.docs/analysis/2026-08-24-adm-domain-specialization-seed-candidate.json).

- Codes use uppercase ASCII with hyphens and are stable identifiers; labels retain Vietnamese spelling.
- An alias maps a synonymous/vendor/display term to one canonical code, never to a separate duplicate record.
- A term may appear under distinct specializations only when its business context differs; it receives different codes and the review note explains why.
- The client list is raw input, not production seed. Phase 1B imports only a BA/owner-approved candidate and produces an import report of inserts, aliases, rejected terms, and unresolved records.

## 6. Deferred TKT contract

Phase 2A must separately approve optional, additive Ticket fields:

- SpecializationId lookup to TSS_Specializations, indexed
- SpecializationCode text snapshot, indexed
- TechnologyId lookup to TSS_Technologies, indexed when used by filtering/routing

TechnologyKey remains untouched and continues to carry TechnologyCode during compatibility. Domain is derived from Specialization; no Ticket DomainId is introduced. Application validation makes Specialization mandatory at triage and before routing/assignment, never by making the physical field required at initial Ticket creation.

## 7. Gate acceptance

Gate 0 passes when:

1. The addendum and this design agree on all list/field/choice/index/uniqueness names.
2. The seed candidate has a named BA/owner approval or an explicit waiver before Phase 1B.
3. No Gate 0 artifact permits a Ticket provision or production activation.
4. Phase 1A can implement only migration ID 20260824-adm-domain-specialization-v1 and verify it independently.

## 8. Implementation outcome (2026-08-25)

- Production now has `TSS_Domains`, `TSS_Specializations` and `TSS_Technologies`; post-seed verification reported 265 matching item records, zero remaining creates and zero conflicts.
- The candidate's 98 aliases did not create separate master-data rows. `Description` remains blank because it is not supplied by the approved candidate.
- Ten required/index configuration warnings remain for a separate hardening change. No Ticket field, ticket routing or runtime behavior was activated.
- The full SharePoint schema snapshot predates this provisioning and must be regenerated before it is used to inspect the three taxonomy lists. See the [rollout history](../../../.docs/history/system/2026-08-25-adm-taxonomy-schema-and-production-seed.md).
