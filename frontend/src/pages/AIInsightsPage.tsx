import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { BrainCircuit, AlertTriangle, Info, TrendingUp, Lightbulb, X, Warehouse, FlaskConical, Sprout, BarChart3, Calendar, ArrowRight } from "lucide-react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useData } from "../contexts/DataContext";
import { useOrganization } from "../contexts/OrganizationContext";
import { PageHeader, Button } from "../components/ui";
import type { Suggestion } from "../types";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, LineChart, Line, Legend, Cell,
} from "recharts";

const SEV_CONFIG = {
  critical: { bg: "bg-red-50 dark:bg-red-900/30", border: "border-red-400 dark:border-red-700", text: "text-red-800 dark:text-red-300", badge: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300", icon: AlertTriangle, iconColor: "text-red-600 dark:text-red-400" },
  warning:  { bg: "bg-yellow-50 dark:bg-yellow-900/30", border: "border-yellow-400 dark:border-yellow-700", text: "text-yellow-800 dark:text-yellow-300", badge: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300", icon: AlertTriangle, iconColor: "text-yellow-600 dark:text-yellow-400" },
  info:     { bg: "bg-blue-50 dark:bg-blue-900/30", border: "border-blue-400 dark:border-blue-700", text: "text-blue-800 dark:text-blue-300", badge: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300", icon: Info, iconColor: "text-blue-600 dark:text-blue-400" },
};

const TYPE_LABELS: Record<string, string> = {
  OPTIMIZATION: "Optimization",
  DEPLETION_WARNING: "Depletion Warning",
  RECOMMENDATION: "Recommendation",
  FORECAST: "Forecast",
};

const TYPE_ICONS: Record<string, typeof Info> = {
  OPTIMIZATION: Lightbulb,
  DEPLETION_WARNING: AlertTriangle,
  RECOMMENDATION: TrendingUp,
  FORECAST: TrendingUp,
};

// AI insight query shapes are inferred directly from Convex `api.aiCache.*` return types.

function SuggestionCard({ s, onDismiss, onAction }: { s: Suggestion & { id: string }; onDismiss: (id: string) => void; onAction: (type: string) => void }) {
  const cfg = SEV_CONFIG[s.severity] ?? SEV_CONFIG.info;
  const TypeIcon = TYPE_ICONS[s.type] ?? Info;
  const actionLabel =
    s.type === "OPTIMIZATION" ? "Review warehouses"
    : s.type === "DEPLETION_WARNING" ? "Restock resource"
    : "View allocations";
  return (
    <div className="rounded-md border-l-[3px] border border-[var(--border)] p-4 relative" style={{ borderLeftColor: "var(--accent)", background: "var(--surface)" }}>
      <button type="button" onClick={() => onDismiss(s.id)} aria-label={`Dismiss insight: ${s.title}`} className="absolute top-3 right-3 hover:opacity-80" style={{ color: "var(--text-muted)" }}>
        <X size={15} aria-hidden="true" />
      </button>
      <div className="flex items-start justify-between gap-4 pr-6">
        <div className="flex items-start gap-3">
          <div className={`mt-0.5 flex-shrink-0 ${cfg.iconColor}`}>
            <TypeIcon size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h3 className={`font-semibold text-sm ${cfg.text}`}>{s.title}</h3>
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${cfg.badge}`}>
                {(s.severity ?? "info").toUpperCase()}
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: "var(--surface-hover)", color: "var(--text-secondary)" }}>
                {TYPE_LABELS[s.type] ?? s.type}
              </span>
            </div>
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{s.message}</p>
          </div>
        </div>
        <Button variant="secondary" size="sm" onClick={() => onAction(s.type)} className="flex-shrink-0">
          {actionLabel}
          <ArrowRight size={13} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export default function AIInsightsPage() {
  const navigate = useNavigate();
  const { suggestions, isLoading } = useData();
  const { selectedOrganization } = useOrganization();
  // Keyed by type + title so a dismissal sticks to the same insight when the list changes
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [sevFilter, setSevFilter] = useState<string>("ALL");
  const [activeTab, setActiveTab] = useState<"insights" | "warehouse" | "resource" | "demand">("insights");

  // Advanced AI queries
  const warehouseOpt = useQuery(
    api.aiCache.getCachedWarehouseOptimization,
    selectedOrganization ? { organizationId: selectedOrganization._id } : "skip"
  );
  const resourceForecast = useQuery(
    api.aiCache.getCachedResourceForecast,
    selectedOrganization ? { organizationId: selectedOrganization._id } : "skip"
  );
  const demandForecast = useQuery(
    api.aiCache.getCachedDemandForecast,
    selectedOrganization ? { organizationId: selectedOrganization._id } : "skip"
  );

  const tagged = suggestions.map((s) => ({ ...s, id: `${s.type}:${s.title}` }));
  const active = tagged.filter((s) => !dismissed.has(s.id));

  const filtered = active.filter((s) => {
    const matchType = typeFilter === "ALL" || s.type === typeFilter;
    const matchSev = sevFilter === "ALL" || s.severity === sevFilter;
    return matchType && matchSev;
  });

  const critCount = active.filter((s) => s.severity === "critical").length;
  const warnCount = active.filter((s) => s.severity === "warning").length;
  const infoCount = active.filter((s) => s.severity === "info").length;

  const tabs = [
    { key: "insights" as const, label: "AI Insights", icon: BrainCircuit },
    { key: "warehouse" as const, label: "Warehouse Optimization", icon: Warehouse },
    { key: "resource" as const, label: "Resource Forecast", icon: FlaskConical },
    { key: "demand" as const, label: "Demand Forecast", icon: Sprout },
  ];

  const UTIL_COLOR = (pct: number) => pct > 95 ? "var(--chart-5)" : pct > 80 ? "var(--chart-3)" : "var(--chart-1)";

  return (
    <div className="space-y-5">
      <PageHeader
        title="AI Insights & Forecasting"
        description="Capacity balance, depletion timelines, and seasonal storage projections."
        actions={
          dismissed.size > 0 && activeTab === "insights" ? (
            <Button variant="secondary" size="sm" onClick={() => setDismissed(new Set())}>
              Restore {dismissed.size} dismissed
            </Button>
          ) : undefined
        }
      />

      {/* Tabs */}
      <div className="flex gap-1 flex-wrap">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button key={key} type="button" aria-pressed={activeTab === key} onClick={() => setActiveTab(key)}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
              activeTab === key
                ? "bg-[var(--brand-600)] text-white"
                : "bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] hover:bg-[var(--surface-hover)]"
            }`}>
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {/* Insights Tab */}
      {activeTab === "insights" && (
        <>
          {/* Unified Filter & Severity Toolbar */}
          <div className="card p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap text-xs font-medium">
              <span className="inline-flex items-center gap-1.5 text-[var(--status-danger-text)]">
                <span className="w-2 h-2 rounded-full bg-[var(--status-danger-text)]" />
                {critCount} Critical
              </span>
              <span className="inline-flex items-center gap-1.5 text-[var(--status-warning-text)]">
                <span className="w-2 h-2 rounded-full bg-[var(--status-warning-text)]" />
                {warnCount} Warning
              </span>
              <span className="inline-flex items-center gap-1.5 text-[var(--status-info-text)]">
                <span className="w-2 h-2 rounded-full bg-[var(--status-info-text)]" />
                {infoCount} Info
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                aria-label="Filter by insight type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="input w-44 text-xs"
              >
                <option value="ALL">All Types</option>
                <option value="OPTIMIZATION">Optimization</option>
                <option value="DEPLETION_WARNING">Depletion Warning</option>
                <option value="RECOMMENDATION">Recommendation</option>
                <option value="FORECAST">Forecast</option>
              </select>
              <select
                aria-label="Filter by severity"
                value={sevFilter}
                onChange={(e) => setSevFilter(e.target.value)}
                className="input w-36 text-xs"
              >
                <option value="ALL">All Severity</option>
                <option value="critical">Critical</option>
                <option value="warning">Warning</option>
                <option value="info">Info</option>
              </select>
            </div>
          </div>

          {isLoading && suggestions.length === 0 ? (
            <LoadingSkeleton label="Loading insights..." />
          ) : filtered.length === 0 ? (
            <div role="status" className="card py-16 text-center">
              <BrainCircuit size={40} className="mx-auto mb-3" style={{ color: "var(--text-muted)" }} />
              <p className="font-medium" style={{ color: "var(--text-muted)" }}>No insights to show</p>
              <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>No active recommendations for these filters.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((s) => (
                <SuggestionCard
                  key={s.id}
                  s={s}
                  onDismiss={(id) => setDismissed((prev) => new Set([...prev, id]))}
                  onAction={(type) => {
                    if (type === "OPTIMIZATION") navigate("/warehouses");
                    else if (type === "DEPLETION_WARNING") navigate("/resources");
                    else navigate("/allocations");
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Warehouse Optimization Tab */}
      {activeTab === "warehouse" && (
        <div className="space-y-4">
          {!warehouseOpt ? (
            <LoadingSkeleton label="Analyzing warehouse data..." />
          ) : (
            <>
              {/* Summary cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <StatCard label="Avg Utilization" value={`${warehouseOpt.summary.avgUtilization}%`}
                  color={warehouseOpt.summary.avgUtilization > 80 ? "text-amber-600" : "text-green-600"} />
                <StatCard label="Overloaded" value={warehouseOpt.summary.overloadedCount}
                  color={warehouseOpt.summary.overloadedCount > 0 ? "text-red-600" : "text-green-600"} />
                <StatCard label="Underutilized" value={warehouseOpt.summary.underutilizedCount}
                  color="text-blue-600" />
                <StatCard label="Total Remaining" value={warehouseOpt.summary.totalRemainingCapacity.toLocaleString()}
                  color="text-[var(--text-secondary)]" />
              </div>

              {/* Utilization Chart */}
              <div className="card p-6">
                <h3 className="font-display font-semibold text-[var(--text-primary)] mb-4 flex items-center gap-2">
                  <BarChart3 size={16} style={{ color: "var(--accent)" }} aria-hidden="true" /> Warehouse Utilization
                </h3>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={warehouseOpt.warehouses}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="utilization" name="Utilization %" radius={[4, 4, 0, 0]}>
                      {warehouseOpt.warehouses.map((w, i) => (
                        <Cell key={i} fill={UTIL_COLOR(w.utilization)} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Redistribution Suggestions */}
              {warehouseOpt.redistributionSuggestions.length > 0 && (
                <div className="rounded-md border border-[var(--border)] bg-[var(--accent-subtle)] p-5">
                  <h3 className="font-semibold text-[var(--accent-text)] mb-3 flex items-center gap-2">
                    <Lightbulb size={16} /> Redistribution Suggestions
                  </h3>
                  <div className="space-y-2">
                    {warehouseOpt.redistributionSuggestions.map((s, i) => (
                      <div key={i} className="rounded-md p-3 border border-[var(--border)] flex items-center justify-between gap-3" style={{ background: "var(--surface)" }}>
                        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                          Move <strong>{s.suggestedMove.toLocaleString()}</strong> units from{" "}
                          <strong>{s.from}</strong> ({s.fromUtil}%) to <strong>{s.to}</strong> ({s.toUtil}%)
                        </p>
                        <Button
                          variant="secondary"
                          onClick={() =>
                            navigate(
                              `/allocations?transferFrom=${encodeURIComponent(s.from)}&transferTo=${encodeURIComponent(s.to)}&transferQty=${s.suggestedMove}`
                            )
                          }
                        >
                          Transfer <ArrowRight size={13} aria-hidden="true" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Capacity Planning */}
              {warehouseOpt.capacityPlanning.length > 0 && (
                <div className="bg-[var(--status-warning-bg)] rounded-md border border-[var(--status-warning-border)] p-5">
                  <h3 className="font-semibold text-amber-800 dark:text-amber-300 mb-3 flex items-center gap-2">
                    <Calendar size={16} /> Capacity Planning Alerts
                  </h3>
                  <div className="space-y-2">
                    {warehouseOpt.capacityPlanning.map((p, i) => (
                      <div key={i} className="flex items-center justify-between rounded-lg p-3 border border-amber-100 dark:border-amber-800" style={{ background: "var(--surface)" }}>
                        <div>
                          <p className="font-medium text-sm text-[var(--text-primary)]">{p.warehouse}</p>
                          <p className="text-xs" style={{ color: "var(--text-muted)" }}>{p.utilization}% utilized — Growth rate: {p.growthRate}%/month</p>
                        </div>
                        <span className="text-sm font-semibold text-amber-600 dark:text-amber-400">
                          Full in ~{p.estimatedDaysToFull} days
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Resource Forecast Tab */}
      {activeTab === "resource" && (
        <div className="space-y-4">
          {!resourceForecast ? (
            <LoadingSkeleton label="Forecasting resource usage..." />
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <StatCard label="Total Resources" value={resourceForecast.resources.length} color="text-blue-600" />
                <StatCard label="At Risk" value={resourceForecast.resources.filter((r) => r.daysUntilDepletion !== null && r.daysUntilDepletion < 30).length}
                  color="text-red-600" />
                <StatCard label="Stable" value={resourceForecast.resources.filter((r) => r.daysUntilDepletion === null || r.daysUntilDepletion >= 30).length}
                  color="text-green-600" />
              </div>

              {/* Resource forecast chart */}
              <div className="card p-6">
                <h3 className="font-display font-semibold text-[var(--text-primary)] mb-4 flex items-center gap-2">
                  <TrendingUp size={16} style={{ color: "var(--accent)" }} aria-hidden="true" /> Resource Depletion Timeline
                </h3>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={resourceForecast.resources.filter((r) => r.daysUntilDepletion !== null).slice(0, 10)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis label={{ value: "Days", angle: -90, position: "insideLeft" }} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="daysUntilDepletion" name="Days Until Depletion" radius={[4, 4, 0, 0]}>
                      {resourceForecast.resources.filter((r) => r.daysUntilDepletion !== null).slice(0, 10).map((r, i) => (
                        <Cell key={i} fill={(r.daysUntilDepletion ?? 999) < 14 ? "var(--chart-5)" : (r.daysUntilDepletion ?? 999) < 30 ? "var(--chart-3)" : "var(--chart-1)"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Resource Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {resourceForecast.resources.map((r, i) => {
                  const detail = resourceForecast.forecasts?.[i] as
                    | { safetyStock?: number; reorderPoint?: number; recommendedOrderNow?: boolean; leadTimeDays?: number }
                    | undefined;
                  return (
                  <div key={i} className="card p-4">
                    <div className="flex items-center justify-between mb-2 gap-2">
                      <h4 className="font-medium text-sm text-[var(--text-primary)]">{r.name}</h4>
                      <div className="flex items-center gap-1.5">
                        {detail?.recommendedOrderNow && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                            Reorder Now
                          </span>
                        )}
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          r.trend === "increasing" ? "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300"
                            : r.trend === "decreasing" ? "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300"
                            : "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300"
                        }`}>
                          {r.trend}
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div><span className="text-[var(--text-muted)]">Stock:</span> <span className="font-medium text-[var(--text-primary)]">{r.currentStock.toLocaleString()}</span></div>
                      <div><span className="text-[var(--text-muted)]">Avg/Day:</span> <span className="font-medium text-[var(--text-primary)]">{r.avgDailyUsage.toFixed(1)}</span></div>
                      <div>
                        <span className="text-[var(--text-muted)]">Depletion:</span>{" "}
                        <span className={`font-medium ${r.daysUntilDepletion !== null && r.daysUntilDepletion < 30 ? "text-red-600" : "text-green-600"}`}>
                          {r.daysUntilDepletion !== null ? `${r.daysUntilDepletion}d` : "Safe"}
                        </span>
                      </div>
                      {detail?.safetyStock !== undefined && (
                        <div><span className="text-[var(--text-muted)]">Safety:</span> <span className="font-medium text-[var(--text-primary)]">{detail.safetyStock.toLocaleString()}</span></div>
                      )}
                      {detail?.reorderPoint !== undefined && (
                        <div><span className="text-[var(--text-muted)]">Reorder Pt:</span> <span className="font-medium text-[var(--text-primary)]">{detail.reorderPoint.toLocaleString()}</span></div>
                      )}
                      {detail?.leadTimeDays !== undefined && (
                        <div><span className="text-[var(--text-muted)]">Lead Time:</span> <span className="font-medium text-[var(--text-primary)]">{detail.leadTimeDays}d</span></div>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* Demand Forecast Tab */}
      {activeTab === "demand" && (
        <div className="space-y-4">
          {!demandForecast ? (
            <LoadingSkeleton label="Calculating demand projections..." />
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <StatCard label="Crops Tracked" value={demandForecast.crops.length} color="text-green-600" />
                <StatCard label="Total Current Qty" value={demandForecast.summary.totalCurrentQuantity.toLocaleString()} color="text-blue-600" />
                <StatCard label="Avg Growth Rate" value={`${demandForecast.summary.avgGrowthRate.toFixed(1)}%`}
                  color={demandForecast.summary.avgGrowthRate > 0 ? "text-green-600" : "text-red-600"} />
                <StatCard label="High Demand" value={demandForecast.summary.highDemandCrops} color="text-[var(--accent-text)]" />
              </div>

              {/* 6-Month Projection Chart */}
              <div className="card p-6">
                <h3 className="font-display font-semibold text-[var(--text-primary)] mb-4 flex items-center gap-2">
                  <TrendingUp size={16} style={{ color: "var(--accent)" }} aria-hidden="true" /> 6-Month Demand Projection
                </h3>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={(() => {
                    // Aggregate monthly projections from all crops
                    const months = demandForecast.crops[0]?.projections?.map((_, i: number) => {
                      const monthData: Record<string, string | number> = { month: `Month ${i + 1}` };
                      demandForecast.crops.slice(0, 5).forEach((crop) => {
                        if (crop.projections?.[i]) {
                          monthData[crop.name] = crop.projections[i].projected;
                        }
                      });
                      return monthData;
                    }) || [];
                    return months;
                  })()}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    {demandForecast.crops.slice(0, 5).map((crop, i) => (
                      <Line key={crop.name} type="monotone" dataKey={crop.name}
                        stroke={["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"][i % 5]}
                        strokeWidth={2} dot={{ r: 3 }} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {/* Crop Demand Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {demandForecast.crops.map((crop, i) => (
                  <div key={i} className="card p-4">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-medium text-[var(--text-primary)] flex items-center gap-2">
                        <Sprout size={14} className="text-green-600" /> {crop.name}
                      </h4>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        crop.trend === "growing" ? "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300"
                          : crop.trend === "declining" ? "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300"
                          : "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300"
                      }`}>
                        {crop.trend}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs mb-2">
                      <div><span className="text-[var(--text-muted)]">Current:</span> <span className="font-medium text-[var(--text-primary)]">{crop.currentQuantity.toLocaleString()}</span></div>
                      <div><span className="text-[var(--text-muted)]">Growth:</span> <span className={`font-medium ${crop.growthRate > 0 ? "text-green-600" : "text-red-600"}`}>{crop.growthRate.toFixed(1)}%</span></div>
                      <div><span className="text-[var(--text-muted)]">Season:</span> <span className="font-medium text-[var(--text-primary)]">{crop.seasonalFactor.toFixed(2)}x</span></div>
                    </div>
                    {crop.projections && crop.projections.length > 0 && (
                      <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                        6-month projection: <strong className="text-[var(--text-primary)]">
                          {crop.projections[crop.projections.length - 1]?.projected?.toLocaleString() || "N/A"}
                        </strong> expected
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <div className="card p-4 text-center">
      <p className={`text-xl font-bold ${color}`}>{value}</p>
      <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>{label}</p>
    </div>
  );
}

function LoadingSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="card p-12 text-center">
      <div className="animate-spin rounded-full h-9 w-9 border-2 border-[var(--accent)] border-t-transparent mx-auto mb-4" />
      <p style={{ color: "var(--text-muted)" }}>{label}</p>
    </div>
  );
}
