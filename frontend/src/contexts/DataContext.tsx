/**
 * DataContext.tsx — Compatibility wrapper around ConvexDataContext
 * 
 * This module provides a null-safe interface for all pages that import useData.
 * It wraps the Convex-backed data context with:
 * - Default empty arrays instead of undefined
 * - Error-returning wrappers for delete/allocate mutations
 * - Consistent API for all consuming pages
 */
import { useCallback, useMemo } from "react";
import { useData as useConvexData } from "./ConvexDataContext";
import { getFriendlyErrorMessage } from "../utils/errors";
import type {
  Warehouse, Crop, Resource, CropResource,
  Allocation, AuditLog, Suggestion, CropStatus, ResourceType, CustomFieldValue,
} from "../types";

// Re-export the warehouse recommendation type
export type { WarehouseRecommendation } from "./ConvexDataContext";

export function useData() {
  const ctx = useConvexData();

  // Null-safe data arrays
  const warehouses: Warehouse[] = useMemo(() => ctx.warehouses ?? [], [ctx.warehouses]);
  const crops: Crop[] = useMemo(() => ctx.crops ?? [], [ctx.crops]);
  const resources: Resource[] = useMemo(() => ctx.resources ?? [], [ctx.resources]);
  const cropResources: CropResource[] = ctx.cropResources ?? [];
  const allocations: Allocation[] = ctx.allocations ?? [];
  const auditLogs: AuditLog[] = ctx.auditLogs ?? [];
  const suggestions: Suggestion[] = ctx.suggestions ?? [];

  // Every mutation resolves to null on success or a user-friendly error message.
  // Callers must check the result before showing a success toast.
  const run = useCallback(async (fn: () => Promise<unknown>): Promise<string | null> => {
    try {
      await fn();
      return null;
    } catch (e) {
      return getFriendlyErrorMessage(e);
    }
  }, []);

  const deleteWarehouse = useCallback((id: string) => run(() => ctx.deleteWarehouse(id as never)), [ctx, run]);
  const deleteCrop = useCallback((id: string) => run(() => ctx.deleteCrop(id as never)), [ctx, run]);
  const deleteResource = useCallback((id: string) => run(() => ctx.deleteResource(id as never)), [ctx, run]);
  const adjustStock = useCallback((id: string, delta: number) => run(() => ctx.adjustStock(id as never, delta)), [ctx, run]);
  const allocate = useCallback(
    (cropId: string, warehouseId: string, quantity: number, opts?: { batchNumber?: string; expiresAt?: number; binId?: string }) =>
      run(() => ctx.allocate(cropId as never, warehouseId as never, quantity, opts as never)),
    [ctx, run]
  );
  const deallocate = useCallback((id: string) => run(() => ctx.deallocate(id as never)), [ctx, run]);

  const createWarehouse = useCallback(
    (data: { name: string; location: string; totalCapacity: number; customFields?: Record<string, CustomFieldValue> }) => run(() => ctx.createWarehouse(data)),
    [ctx, run]
  );
  const updateWarehouse = useCallback(
    (id: string, data: Partial<{ name: string; location: string; totalCapacity: number; customFields?: Record<string, CustomFieldValue> }>) =>
      run(() => ctx.updateWarehouse(id as never, data)),
    [ctx, run]
  );
  const createCrop = useCallback((data: { name: string; quantity: number; status?: CropStatus; sku?: string; barcode?: string; category?: string; categoryId?: string; parentItemId?: string; variantAttributes?: Record<string, string>; unit?: string; baseUnitId?: string; purchaseUnitId?: string; salesUnitId?: string; unitCost?: number; customFields?: Record<string, CustomFieldValue> }) => run(() => ctx.createCrop(data as never)), [ctx, run]);
  const updateCrop = useCallback(
    (id: string, data: Partial<{ name: string; quantity: number; status: CropStatus; sku: string; barcode: string; category: string; categoryId: string; variantAttributes: Record<string, string>; unit: string; baseUnitId: string; purchaseUnitId: string; salesUnitId: string; unitCost: number; customFields: Record<string, CustomFieldValue> }>) =>
      run(() => ctx.updateCrop(id as never, data as never)),
    [ctx, run]
  );
  const createResource = useCallback(
    (data: { name: string; type: ResourceType; stockQuantity: number; unit?: string; barcode?: string; unitCost?: number; minStockThreshold?: number; reorderQuantity?: number; supplierId?: string }) =>
      run(() => ctx.createResource(data as never)),
    [ctx, run]
  );
  const updateResource = useCallback(
    (id: string, data: Partial<{ name: string; type: ResourceType; stockQuantity: number; unit: string; barcode: string; unitCost: number; minStockThreshold: number; reorderQuantity: number; supplierId: string }>) =>
      run(() => ctx.updateResource(id as never, data as never)),
    [ctx, run]
  );
  const linkResource = useCallback(
    (cropId: string, resourceId: string, requiredQuantity: number) =>
      run(() => ctx.linkResource(cropId as never, resourceId as never, requiredQuantity)),
    [ctx, run]
  );
  const unlinkResource = useCallback(
    (cropId: string, resourceId: string) => run(() => ctx.unlinkResource(cropId as never, resourceId as never)),
    [ctx, run]
  );

  // Null-safe query helpers
  const getWarehouse = useCallback((id: string) => {
    return ctx.getWarehouse ? ctx.getWarehouse(id as never) : warehouses.find(w => w._id === id);
  }, [ctx, warehouses]);

  const getCrop = useCallback((id: string) => {
    return ctx.getCrop ? ctx.getCrop(id as never) : crops.find(c => c._id === id);
  }, [ctx, crops]);

  const getResource = useCallback((id: string) => {
    return ctx.getResource ? ctx.getResource(id as never) : resources.find(r => r._id === id);
  }, [ctx, resources]);

  const getResourcesForCrop = useCallback((cropId: string) => {
    return ctx.getResourcesForCrop ? ctx.getResourcesForCrop(cropId as never) : [];
  }, [ctx]);

  const getCropsForResource = useCallback((resourceId: string) => {
    return ctx.getCropsForResource ? ctx.getCropsForResource(resourceId as never) : [];
  }, [ctx]);

  const getAllocationsForWarehouse = useCallback((warehouseId: string) => {
    return ctx.getAllocationsForWarehouse ? ctx.getAllocationsForWarehouse(warehouseId as never) : [];
  }, [ctx]);

  const getAllocationsForCrop = useCallback((cropId: string) => {
    return ctx.getAllocationsForCrop ? ctx.getAllocationsForCrop(cropId as never) : [];
  }, [ctx]);

  const recommendWarehouse = useCallback((cropId: string, quantity: number) => {
    return ctx.recommendWarehouse ? ctx.recommendWarehouse(cropId as never, quantity) : [];
  }, [ctx]);

  return {
    // Data arrays (never undefined)
    warehouses,
    crops,
    resources,
    cropResources,
    allocations,
    auditLogs,
    suggestions,
    
    // Organization
    organizationId: ctx.organizationId,
    organizationName: ctx.organizationName,
    
    // Warehouse operations
    createWarehouse,
    updateWarehouse,
    deleteWarehouse,
    getWarehouse,
    
    // Crop operations
    createCrop,
    updateCrop,
    deleteCrop,
    getCrop,
    
    // Resource operations
    createResource,
    updateResource,
    deleteResource,
    adjustStock,
    getResource,
    
    // Crop-Resource linking
    linkResource,
    unlinkResource,
    getResourcesForCrop,
    getCropsForResource,
    
    // Allocation operations
    allocate,
    deallocate,
    getAllocationsForWarehouse,
    getAllocationsForCrop,
    
    // AI
    recommendWarehouse,
    
    // Loading state
    isLoading: ctx.isLoading,
  };
}
