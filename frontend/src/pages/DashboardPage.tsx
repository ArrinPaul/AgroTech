import { lazy, Suspense, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Warehouse, Sprout, FlaskConical, GitMerge,
  BrainCircuit, AlertTriangle, Info, Plus, ArrowUpRight,
} from "lucide-react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useData } from "../contexts/DataContext";
import { useOrganization } from "../contexts/OrganizationContext";
import { usePermissions } from "../hooks/usePermissions";
import { useToast } from "../components/Toast";
import { getFriendlyErrorMessage } from "../utils/errors";
import { getDomainConfig } from "../config/domain";
import {
  PageHeader, KPI, Card, CardHeader, CardBody, Button, EmptyState, SkeletonCard,
} from "../components/ui";

const LazyWarehouseChart = lazy(() => import("../components/charts/WarehouseUtilChart"));
const LazyItemPieChart = lazy(() => import("../components/charts/ItemPieChart"));
const LazyResourceStockChart = lazy(() => import("../components/charts/ResourceStockChart"));
const LazyAllocationHistoryChart = lazy(() => import("../components/charts/AllocationHistoryChart"));

const SEV_STYLE: Record<string, { bg: string; border: string; text: string }> = {
  critical: {
    bg: "var(--status-danger-bg)",
    border: "var(--status-danger-border)",
    text: "var(--status-danger-text)",
  },
  warning: {
    bg: "var(--status-warning-bg)",
    border: "var(--status-warning-border)",
    text: "var(--status-warning-text)",
  },
  info: {
    bg: "var(--status-info-bg)",
    border: "var(--status-info-border)",
    text: "var(--status-info-text)",
  },
};

function ChartFallback() {
  return (
    <div role="status" aria-label="Loading chart" className="h-[200px] flex items-center justify-center">
      <div className="w-6 h-6 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

export default function DashboardPage() {
  const { warehouses, crops, resources, allocations, suggestions, isLoading } = useData();
  const { selectedOrganization } = useOrganization();
  const domain = getDomainConfig(selectedOrganization?.industry, selectedOrganization?.customDomainConfig);
  const navigate = useNavigate();
  const { canManage } = usePermissions();
  const { addToast } = useToast();
  const loadSampleData = useMutation(api.seed.setupTestEnvironment);
  const [seeding, setSeeding] = useState(false);

  const isEmpty = !isLoading && warehouses.length === 0 && crops.length === 0 && resources.length === 0;

  async function handleLoadSample() {
    setSeeding(true);
    try {
      const result = await loadSampleData({});
      addToast(result.message, result.success ? "success" : "info");
    } catch (e) {
      addToast(getFriendlyErrorMessage(e), "error");
    } finally {
      setSeeding(false);
    }
  }

  const totalCapacity = warehouses.reduce((s, w) => s + w.totalCapacity, 0);
  const usedCapacity = warehouses.reduce((s, w) => s + w.usedCapacity, 0);
  const avgUtil = totalCapacity > 0 ? Math.round((usedCapacity / totalCapacity) * 100) : 0;

  const warehouseUtilData = warehouses.map((w) => ({
    name: w.name.split(" - ")[0].split(" ").slice(0, 2).join(" "),
    used: w.usedCapacity,
    free: Math.max(0, w.totalCapacity - w.usedCapacity),
    pct: w.totalCapacity > 0 ? Math.round((w.usedCapacity / w.totalCapacity) * 100) : 0,
  }));

  const cropStatusData = Object.entries(
    crops.reduce<Record<string, number>>((acc, c) => {
      acc[c.status] = (acc[c.status] ?? 0) + 1;
      return acc;
    }, {})
  ).map(([name, value]) => ({ name, value }));

  const resourceData = resources.map((r) => ({
    name: r.name.split(" ").slice(0, 2).join(" "),
    stock: r.stockQuantity,
  }));

  const allocationHistoryData = (() => {
    const sorted = [...allocations].sort((a, b) => a.createdAt - b.createdAt);
    const dayMap = new Map<string, number>();
    sorted.forEach((a) => {
      const dateStr = new Date(a.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });
      dayMap.set(dateStr, (dayMap.get(dateStr) ?? 0) + (a.allocatedQuantity ?? 0));
    });
    let cumulative = 0;
    return Array.from(dayMap.entries()).map(([date, qty]) => {
      cumulative += qty;
      return { date, daily: qty, cumulative };
    });
  })();

  const recentAllocations = [...allocations]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 5);

  const topSuggestions = suggestions.slice(0, 5);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={`Real-time overview of ${domain.terms.warehouses.toLowerCase()}, ${domain.terms.items.toLowerCase()}, and ${domain.terms.resources.toLowerCase()}.`}
        actions={
          <>
            {canManage && (
              <Button variant="secondary" onClick={() => navigate("/warehouses")}>
                <Plus size={15} aria-hidden="true" />
                New warehouse
              </Button>
            )}
            <Button variant="primary" onClick={() => navigate("/allocations")}>
              <Plus size={15} aria-hidden="true" />
              New allocation
            </Button>
          </>
        }
      />

      {isEmpty && (
        <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Organization has no records yet
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              {canManage
                ? "Create your first warehouse or load sample data to explore allocations, reports, and alerts."
                : "Ask an Admin or Manager to add warehouses, crops, and resources."}
            </p>
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-2 flex-shrink-0">
              <Button variant="secondary" onClick={() => navigate("/warehouses")}>
                <Plus size={14} aria-hidden="true" />
                Add warehouse
              </Button>
              <Button variant="primary" loading={seeding} onClick={handleLoadSample}>
                Load sample data
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* KPI Row */}
      {isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KPI
            label={`Total ${domain.terms.warehouses}`}
            value={warehouses.length}
            meta={totalCapacity > 0 ? `${avgUtil}% overall utilization` : "No capacity configured"}
            icon={<Warehouse size={18} />}
          />
          <KPI
            label={`Total ${domain.terms.items}`}
            value={crops.length}
            meta={`${crops.filter((c) => c.status === "STORED").length} stored`}
            icon={<Sprout size={18} />}
          />
          <KPI
            label={domain.terms.resources}
            value={resources.length}
            meta={`${resources.filter((r) => r.stockQuantity < (r.minStockThreshold ?? 50)).length} low stock`}
            icon={<FlaskConical size={18} />}
          />
          <KPI
            label={`Active ${domain.terms.allocations}`}
            value={allocations.length}
            meta={`${usedCapacity.toLocaleString()} units stored`}
            icon={<GitMerge size={18} />}
          />
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader title="Warehouse Utilization" description="Used vs. available capacity per facility" />
          <CardBody>
            <Suspense fallback={<ChartFallback />}>
              <LazyWarehouseChart data={warehouseUtilData} />
            </Suspense>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={`${domain.terms.item} Status Distribution`} description="Count of batches by lifecycle stage" />
          <CardBody>
            <Suspense fallback={<ChartFallback />}>
              <LazyItemPieChart data={cropStatusData} />
            </Suspense>
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader title="Resource Stock Levels" description="Current on-hand quantities" />
          <CardBody>
            <Suspense fallback={<ChartFallback />}>
              <LazyResourceStockChart data={resourceData} />
            </Suspense>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Allocation History" description="Daily and cumulative allocated volume" />
          <CardBody>
            <Suspense fallback={<ChartFallback />}>
              <LazyAllocationHistoryChart data={allocationHistoryData} />
            </Suspense>
          </CardBody>
        </Card>
      </div>

      {/* Bottom row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader
            title="Recent Allocations"
            actions={
              <Button variant="ghost" size="sm" onClick={() => navigate("/allocations")}>
                View all
                <ArrowUpRight size={13} aria-hidden="true" />
              </Button>
            }
          />
          <CardBody className="p-0">
            {isLoading && recentAllocations.length === 0 ? (
              <div role="status" aria-label="Loading allocations" className="py-12 flex justify-center">
                <div className="w-5 h-5 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
              </div>
            ) : recentAllocations.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={<GitMerge size={20} />}
                  title="No allocations yet"
                  description="Allocate a crop batch to a warehouse to track storage usage."
                  action={
                    <Button variant="secondary" size="sm" onClick={() => navigate("/allocations")}>
                      Create allocation
                    </Button>
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-light)]">
                {recentAllocations.map((al) => (
                  <li key={al._id}>
                    <button
                      type="button"
                      onClick={() => navigate(`/allocations/${al._id}`)}
                      className="w-full flex items-center justify-between gap-3 px-5 py-3 text-left hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {al.cropName ?? "Unknown crop"} → {al.warehouseName ?? "Unknown warehouse"}
                        </p>
                        <p className="text-xs font-mono text-[var(--text-muted)] mt-0.5">
                          {new Date(al.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <span className="text-xs font-mono font-semibold tabular-nums text-[var(--text-primary)] flex-shrink-0">
                        {(al.allocatedQuantity ?? 0).toLocaleString()} units
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Operational Insights"
            actions={
              <Button variant="ghost" size="sm" onClick={() => navigate("/ai-insights")}>
                View all
                <ArrowUpRight size={13} aria-hidden="true" />
              </Button>
            }
          />
          <CardBody>
            {isLoading && topSuggestions.length === 0 ? (
              <div role="status" aria-label="Loading insights" className="py-12 flex justify-center">
                <div className="w-5 h-5 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
              </div>
            ) : topSuggestions.length === 0 ? (
              <EmptyState
                icon={<BrainCircuit size={20} />}
                title="No insights available"
                description="Capacity and depletion recommendations appear automatically as records grow."
              />
            ) : (
              <div className="space-y-2.5">
                {topSuggestions.map((s, i) => {
                  const sev = SEV_STYLE[s.severity] ?? SEV_STYLE.info;
                  const Icon = s.severity === "info" ? Info : AlertTriangle;
                  return (
                    <div
                      key={i}
                      className="rounded-md border px-3.5 py-3"
                      style={{ background: sev.bg, borderColor: sev.border }}
                    >
                      <div className="flex items-start gap-2.5">
                        <Icon
                          size={15}
                          className="mt-0.5 flex-shrink-0"
                          style={{ color: sev.text }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            <span className="sr-only">{s.severity}: </span>
                            {s.title}
                          </p>
                          <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                            {s.message}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
