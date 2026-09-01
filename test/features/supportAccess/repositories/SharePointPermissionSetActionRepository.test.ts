import { SharePointPermissionActionRepository } from '../../../../src/features/supportAccess/repositories/SharePointPermissionActionRepository';
import { SharePointPermissionSetActionRepository } from '../../../../src/features/supportAccess/repositories/SharePointPermissionSetActionRepository';
import { SharePointPermissionSetRepository } from '../../../../src/features/supportAccess/repositories/SharePointPermissionSetRepository';
import { inferCategoryFromActionCode } from '../../../../src/features/supportAccess/domain/policies';

describe('SharePoint Permission Repositories & Helpers', () => {
  describe('inferCategoryFromActionCode', () => {
    it('should infer TKT for ticket action codes', () => {
      expect(inferCategoryFromActionCode('ticket.read')).toBe('TKT');
      expect(inferCategoryFromActionCode('tkt.assign')).toBe('TKT');
    });

    it('should infer ADM for adm action codes', () => {
      expect(inferCategoryFromActionCode('adm.manage_roles')).toBe('ADM');
    });

    it('should infer MDM for mdm action codes', () => {
      expect(inferCategoryFromActionCode('mdm.device_create')).toBe('MDM');
    });

    it('should infer SLA for sla action codes', () => {
      expect(inferCategoryFromActionCode('sla.warning_view')).toBe('SLA');
    });

    it('should infer FRM for frm action codes', () => {
      expect(inferCategoryFromActionCode('frm.template_edit')).toBe('FRM');
    });

    it('should infer REP for rep action codes', () => {
      expect(inferCategoryFromActionCode('rep.export_summary')).toBe('REP');
    });

    it('should infer INT for intake action codes', () => {
      expect(inferCategoryFromActionCode('intake.create')).toBe('INT');
      expect(inferCategoryFromActionCode('intake.retry')).toBe('INT');
    });

    it('should infer RMA for rma action codes', () => {
      expect(inferCategoryFromActionCode('rma.read')).toBe('RMA');
      expect(inferCategoryFromActionCode('rma.correct')).toBe('RMA');
    });

    it('should fallback to ADM for unknown action codes', () => {
      expect(inferCategoryFromActionCode('custom.unknown')).toBe('ADM');
    });
  });

  describe('SharePointPermissionSetRepository', () => {
    it('queries assignment references only through the verified PermissionSetId lookup', async () => {
      const repository = new SharePointPermissionSetRepository({} as any);
      const junctionRepository = (repository as any).junctionRepo;
      let assignmentQuery: any;

      jest.spyOn(junctionRepository, 'getMappingsBySetId').mockResolvedValue([]);
      jest.spyOn(junctionRepository, 'deleteMappingsBySetId').mockResolvedValue(undefined);
      jest.spyOn(repository as any, 'deleteItem').mockResolvedValue(undefined);
      jest.spyOn(repository as any, 'getAllItems').mockImplementation(async (listTitle: string, options: any) => {
        if (listTitle === 'TSS_PermissionSets') {
          return [{ Id: 42, Title: 'Điều phối viên', PermissionSetCode: 'TKT_DISPATCHER' }];
        }

        assignmentQuery = options;
        return [];
      });

      await repository.deletePermissionSet('TKT_DISPATCHER');

      expect(assignmentQuery).toEqual({
        select: ['Id', 'PermissionSetId/Id'],
        expand: ['PermissionSetId'],
        filter: 'PermissionSetIdId eq 42',
        top: 1,
      });
    });

    it('blocks deletion before removing mappings when an assignment references the set', async () => {
      const repository = new SharePointPermissionSetRepository({} as any);
      const junctionRepository = (repository as any).junctionRepo;
      const deleteMappings = jest.spyOn(junctionRepository, 'deleteMappingsBySetId').mockResolvedValue(undefined);
      const deleteItem = jest.spyOn(repository as any, 'deleteItem').mockResolvedValue(undefined);

      jest.spyOn(junctionRepository, 'getMappingsBySetId').mockResolvedValue([]);
      jest.spyOn(repository as any, 'getAllItems').mockImplementation(async (listTitle: string) => {
        if (listTitle === 'TSS_PermissionSets') {
          return [{ Id: 42, Title: 'Điều phối viên', PermissionSetCode: 'TKT_DISPATCHER' }];
        }

        return [{ Id: 99, PermissionSetId: { Id: 42 } }];
      });

      await expect(repository.deletePermissionSet('TKT_DISPATCHER')).rejects.toThrow(
        'Không thể xóa Tập quyền'
      );
      expect(deleteMappings).not.toHaveBeenCalled();
      expect(deleteItem).not.toHaveBeenCalled();
    });

    it('removes created mappings before deleting the parent during create rollback', async () => {
      const repository = new SharePointPermissionSetRepository({} as any);
      const junctionRepository = (repository as any).junctionRepo;
      const rollbackOrder: string[] = [];

      jest.spyOn(repository as any, 'addItem').mockResolvedValue({
        Id: 42,
        Title: 'Điều phối viên',
        PermissionSetCode: 'TKT_DISPATCHER',
      });
      jest.spyOn(junctionRepository, 'syncMappingsForSet').mockRejectedValue(new Error('sync failed'));
      jest.spyOn(junctionRepository, 'deleteMappingsBySetId').mockImplementation(async () => {
        rollbackOrder.push('mappings');
      });
      jest.spyOn(repository as any, 'deleteItem').mockImplementation(async () => {
        rollbackOrder.push('parent');
      });

      await expect(repository.createPermissionSet({
        permissionSetCode: 'TKT_DISPATCHER',
        title: 'Điều phối viên',
        actionCodes: ['tkt.assign'],
      })).rejects.toThrow('sync failed');
      expect(rollbackOrder).toEqual(['mappings', 'parent']);
    });
  });

  describe('SharePointPermissionSetActionRepository', () => {
    it('does not mutate mappings when any target action code is missing', async () => {
      const repository = new SharePointPermissionSetActionRepository({} as any);
      const addItem = jest.spyOn(repository as any, 'addItem').mockResolvedValue({});
      const deleteItem = jest.spyOn(repository as any, 'deleteItem').mockResolvedValue(undefined);

      jest.spyOn(repository as any, 'getAllItems').mockResolvedValue([
        { Id: 1, ActionCode: 'tkt.read', Title: 'Xem phiếu hỗ trợ' },
      ]);

      await expect(repository.syncMappingsForSet(
        42,
        'TKT_DISPATCHER',
        ['tkt.read', 'missing.action']
      )).rejects.toThrow('missing.action');
      expect(addItem).not.toHaveBeenCalled();
      expect(deleteItem).not.toHaveBeenCalled();
    });

    it('creates only one mapping for duplicate target action codes', async () => {
      const repository = new SharePointPermissionSetActionRepository({} as any);
      const addItem = jest.spyOn(repository as any, 'addItem').mockResolvedValue({});

      jest.spyOn(repository as any, 'getAllItems').mockResolvedValue([
        { Id: 1, ActionCode: 'tkt.read', Title: 'Xem phiếu hỗ trợ' },
      ]);
      jest.spyOn(repository, 'getMappingsBySetId').mockResolvedValue([]);

      await repository.syncMappingsForSet(
        42,
        'TKT_DISPATCHER',
        ['tkt.read', 'tkt.read']
      );

      expect(addItem).toHaveBeenCalledTimes(1);
    });
  });

  describe('SharePointPermissionActionRepository', () => {
    it('returns the category inferred from ActionCode', async () => {
      const repository = new SharePointPermissionActionRepository({} as any);
      jest.spyOn(repository as any, 'addItem').mockResolvedValue({
        Id: 7,
        Title: 'Quản lý phân quyền',
        ActionCode: 'adm.manage_roles',
      });

      const created = await repository.createAction({
        actionCode: 'adm.manage_roles',
        title: 'Quản lý phân quyền',
      });

      expect(created.category).toBe('ADM');
    });
  });
});
