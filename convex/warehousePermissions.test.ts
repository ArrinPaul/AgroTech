import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { expectConvexError, insertWarehouse, seedWorld } from "./test.setup";

describe("per-warehouse permissions & custom roles", () => {
  it("restricts operator writes to assigned warehouses while leaving ADMIN unrestricted", async () => {
    const { a, t } = await seedWorld();
    const whA = await insertWarehouse(t, a.orgId, { name: "WH-A", totalCapacity: 500 });
    const whB = await insertWarehouse(t, a.orgId, { name: "WH-B", totalCapacity: 500 });
    const itemId = await a.as.MANAGER.mutation(api.items.createItem, {
      organizationId: a.orgId,
      name: "Pallets",
      quantity: 200,
    });

    // Restrict OPERATOR to whA only
    await a.as.ADMIN.mutation(api.permissions.setWarehousePermission, {
      organizationId: a.orgId,
      userId: a.userIds.OPERATOR,
      warehouseId: whA,
      canRead: true,
      canWrite: true,
    });

    // Allowed on whA
    await a.as.OPERATOR.mutation(api.allocations.allocateCropToWarehouse, {
      itemId,
      warehouseId: whA,
      quantity: 20,
      organizationId: a.orgId,
    });

    // Blocked on whB
    await expectConvexError(
      a.as.OPERATOR.mutation(api.allocations.allocateCropToWarehouse, {
        itemId,
        warehouseId: whB,
        quantity: 20,
        organizationId: a.orgId,
      }),
      /Warehouse access denied/
    );

    // ADMIN still has access to whB
    await a.as.ADMIN.mutation(api.allocations.allocateCropToWarehouse, {
      itemId,
      warehouseId: whB,
      quantity: 20,
      organizationId: a.orgId,
    });

    // Removing restriction restores org-wide access
    await a.as.ADMIN.mutation(api.permissions.removeWarehousePermission, {
      organizationId: a.orgId,
      userId: a.userIds.OPERATOR,
      warehouseId: whA,
    });
    await a.as.OPERATOR.mutation(api.allocations.allocateCropToWarehouse, {
      itemId,
      warehouseId: whB,
      quantity: 10,
      organizationId: a.orgId,
    });
  });

  it("creates, assigns, and deletes custom roles (Admin only)", async () => {
    const { a } = await seedWorld();

    await expectConvexError(
      a.as.MANAGER.mutation(api.permissions.createCustomRole, {
        organizationId: a.orgId,
        name: "QA Lead",
        permissions: ["lot:qa_hold", "cycle_count:approve"],
      }),
      /Permission denied/
    );

    const roleId = await a.as.ADMIN.mutation(api.permissions.createCustomRole, {
      organizationId: a.orgId,
      name: "QA Lead",
      permissions: ["lot:qa_hold", "cycle_count:approve"],
    });
    await a.as.ADMIN.mutation(api.permissions.assignCustomRoleToUser, {
      userId: a.userIds.OPERATOR,
      customRoleId: roleId,
    });

    const roles = await a.as.OPERATOR.query(api.permissions.listCustomRoles, {
      organizationId: a.orgId,
    });
    expect(roles).toHaveLength(1);
    expect(roles[0].permissions).toEqual(["lot:qa_hold", "cycle_count:approve"]);

    await a.as.ADMIN.mutation(api.permissions.deleteCustomRole, { id: roleId });
  });
});
