import { SharePointTssEmployeeRepository } from '../../../../src/features/supportOrganization/repositories/SharePointTssEmployeeRepository';

describe('SharePointTssEmployeeRepository', () => {
  it('throws from the strict synchronization snapshot while legacy getAll remains soft', async () => {
    const repository = new SharePointTssEmployeeRepository({} as any);
    jest.spyOn(repository as any, 'getAllItems').mockRejectedValue(new Error('SharePoint unavailable'));

    await expect(repository.getAllForSynchronization()).rejects.toThrow('SharePoint unavailable');
    await expect(repository.getAll()).resolves.toEqual([]);
  });

  it('serializes only source-owned fields and status for a sync update', async () => {
    const repository = new SharePointTssEmployeeRepository({} as any);
    const updateItem = jest.spyOn(repository as any, 'updateItem').mockResolvedValue({});
    jest.spyOn(repository as any, 'getItemById').mockResolvedValue({
      Id: 10,
      EmployeeKey: 'NV100',
      FullName: 'Nguyễn Văn Mới',
      Email: 'nv100@ctin.vn',
      Phone: '0901000000',
      DepartmentCode: 'TK',
      JobTitle: 'Kỹ sư mới',
      Region: 'Bắc',
      IsTssActive: false,
      TssRole: 'Coordinator',
    });

    await repository.update('10', {
      displayName: 'Nguyễn Văn Mới',
      email: 'nv100@ctin.vn',
      phone: '0901000000',
      upn: 'nv100@ctin.vn',
      departmentId: 'TK',
      jobTitle: 'Kỹ sư mới',
      region: 'Bắc',
      status: 'Inactive',
      isTssAllocated: false,
    });

    expect(updateItem).toHaveBeenCalledWith(
      'TSS_Employees',
      10,
      expect.objectContaining({
        Title: 'Nguyễn Văn Mới',
        FullName: 'Nguyễn Văn Mới',
        Email: 'nv100@ctin.vn',
        Phone: '0901000000',
        DepartmentCode: 'TK',
        JobTitle: 'Kỹ sư mới',
        Region: 'Bắc',
        IsTssActive: false,
      }),
    );
    expect((updateItem.mock.calls[0][2] as Record<string, unknown>).TssRole).toBeUndefined();
  });
});
