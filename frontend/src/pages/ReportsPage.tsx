import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useData } from "../contexts/DataContext";
import { useOrganization } from "../contexts/OrganizationContext";
import { getDomainConfig } from "../config/domain";
import { formatCurrency } from "../config/i18n";
import {
    FileBarChart2, Download, Calendar, Warehouse,
    GitMerge, FlaskConical, TrendingUp, TrendingDown, AlertCircle, FileText, Printer,
} from "lucide-react";
import { PageHeader, Button, KPI } from "../components/ui";
import {
    BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
    CartesianGrid, Cell, LineChart, Line, Legend, PieChart, Pie,
} from "recharts";
import { useToast } from "../components/Toast";

type Tab = "dashboard" | "warehouse" | "allocation" | "resource" | "crop" | "valuation";
type GroupBy = "crop" | "warehouse" | "date";
type ValuationMethod = "FIFO" | "FEFO" | "WEIGHTED_AVG";

const COLORS = [
    "var(--chart-1)",
    "var(--chart-2)",
    "var(--chart-3)",
    "var(--chart-4)",
    "var(--chart-5)",
];

function toCSV(headers: string[], rows: string[][]) {
    const escape = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const lines = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))];
    return lines.join("\n");
}

function downloadCSV(filename: string, csv: string) {
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

export default function ReportsPage() {
    const { selectedOrganization } = useOrganization();
    const { crops, resources } = useData();
    const domain = getDomainConfig(selectedOrganization?.industry, selectedOrganization?.customDomainConfig);
    const totalValuation =
        crops.reduce((s, c) => s + (c.quantity ?? 0) * (c.unitCost ?? 0), 0) +
        resources.reduce((s, r) => s + (r.stockQuantity ?? 0) * (r.unitCost ?? 0), 0);
    const { addToast } = useToast();
    const [tab, setTab] = useState<Tab>("dashboard");
    const [valMethod, setValMethod] = useState<ValuationMethod | "DEFAULT">("DEFAULT");
    const [groupBy, setGroupBy] = useState<GroupBy>("crop");

    // Date range — default last 90 days
    const [startDate, setStartDate] = useState(() => {
        const d = new Date(Date.now() - 90 * 86400000);
        return d.toISOString().slice(0, 10);
    });
    const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

    const startTs = new Date(startDate).getTime();
    const endTs = new Date(endDate).getTime() + 86400000; // inclusive end

    // Query Convex reports
    const warehouseReport = useQuery(
        api.reports.getWarehouseReport,
        tab === "warehouse" && selectedOrganization
            ? { organizationId: selectedOrganization._id, startDate: startTs, endDate: endTs }
            : "skip"
    );

    const allocationReport = useQuery(
        api.reports.getAllocationReport,
        tab === "allocation" && selectedOrganization
            ? { organizationId: selectedOrganization._id, groupBy, startDate: startTs, endDate: endTs }
            : "skip"
    );

    const resourceReport = useQuery(
        api.reports.getResourceUsageReport,
        tab === "resource" && selectedOrganization
            ? { organizationId: selectedOrganization._id, startDate: startTs, endDate: endTs }
            : "skip"
    );

    const cropReport = useQuery(
        api.reports.getCropReport,
        tab === "crop" && selectedOrganization
            ? { organizationId: selectedOrganization._id, startDate: startTs, endDate: endTs }
            : "skip"
    );

    const dashboardSummary = useQuery(
        api.reports.getDashboardSummary,
        tab === "dashboard" && selectedOrganization
            ? { organizationId: selectedOrganization._id }
            : "skip"
    );

    const valuationReport = useQuery(
        api.reports.getValuationReport,
        tab === "valuation" && selectedOrganization
            ? {
                organizationId: selectedOrganization._id,
                method: valMethod === "DEFAULT" ? undefined : valMethod,
            }
            : "skip"
    );

    // Export handlers
    function handleExport() {
        if (tab === "warehouse" && warehouseReport) {
            const csv = toCSV(
                ["Name", "Location", "Total Capacity", "Used Capacity", "Utilization %", "Status", "Allocations"],
                warehouseReport.warehouses.map((w) => [
                    w.name, w.location, String(w.totalCapacity), String(w.usedCapacity),
                    `${w.utilizationPercent}%`, w.status, String(w.totalAllocations)
                ])
            );
            downloadCSV("warehouse_report.csv", csv);
        } else if (tab === "allocation" && allocationReport) {
            const csv = toCSV(
                ["Group", "Count", "Total Quantity", "Avg Quantity"],
                allocationReport.groups.map((a) => [
                    a.groupKey, String(a.count), String(a.totalQuantity), String(a.avgQuantity)
                ])
            );
            downloadCSV("allocation_report.csv", csv);
        } else if (tab === "resource" && resourceReport) {
            const csv = toCSV(
                ["Name", "Type", "Stock", "Used", "Avg Daily", "Days Until Depletion"],
                resourceReport.resources.map((r) => [
                    r.name, r.type, String(r.currentStock), String(r.totalUsed),
                    String(r.avgDailyUsage), r.daysUntilDepletion !== null ? String(r.daysUntilDepletion) : "N/A"
                ])
            );
            downloadCSV("resource_usage_report.csv", csv);
        } else if (tab === "crop" && cropReport) {
            const csv = toCSV(
                ["Name", "Status", "Quantity", "Allocations", "Allocation Rate %", "Resources"],
                cropReport.crops.map((c) => [
                    c.name, c.status, String(c.totalQuantity), String(c.allocationCount),
                    String(c.allocationRate), String(c.resourceCount)
                ])
            );
            downloadCSV("crop_report.csv", csv);
        } else if (tab === "dashboard" && dashboardSummary) {
            const csv = toCSV(
                ["Metric", "Value"],
                [
                    ["Total Warehouses", String(dashboardSummary.summary.totalWarehouses)],
                    ["Total Crops", String(dashboardSummary.summary.totalCrops)],
                    ["Total Allocations", String(dashboardSummary.summary.totalAllocations)],
                    ["Avg Utilization %", String(dashboardSummary.summary.avgUtilization)],
                ]
            );
            downloadCSV("dashboard_summary.csv", csv);
        }
    }

    async function handleExportPDF() {
        const orgName = selectedOrganization?.name || "Unknown";
        const range = tab !== "dashboard" ? { start: startDate, end: endDate } : undefined;
        try {
            const pdf = await import("../utils/pdfExport");
            let exported = false;
            if (tab === "warehouse" && warehouseReport) {
                pdf.exportWarehouseReportPDF(warehouseReport, orgName, range);
                exported = true;
            } else if (tab === "allocation" && allocationReport) {
                pdf.exportAllocationReportPDF(allocationReport, orgName, groupBy, range);
                exported = true;
            } else if (tab === "resource" && resourceReport) {
                pdf.exportResourceReportPDF(resourceReport, orgName, range);
                exported = true;
            } else if (tab === "crop" && cropReport) {
                pdf.exportCropReportPDF(cropReport, orgName, range);
                exported = true;
            } else if (tab === "dashboard" && dashboardSummary) {
                pdf.exportDashboardSummaryPDF(dashboardSummary, orgName);
                exported = true;
            }
            if (!exported) {
                addToast("Nothing to export for this tab", "error");
                return;
            }
            addToast("PDF report downloaded", "success");
        } catch {
            addToast("Failed to generate PDF", "error");
        }
    }

    const tabs: { key: Tab; label: string; icon: typeof Warehouse }[] = [
        { key: "dashboard", label: "Dashboard", icon: FileBarChart2 },
        { key: "warehouse", label: "Warehouses", icon: Warehouse },
        { key: "allocation", label: "Allocations", icon: GitMerge },
        { key: "resource", label: "Resources", icon: FlaskConical },
        { key: "crop", label: "Crops", icon: TrendingUp },
        { key: "valuation", label: "Valuation", icon: FileText },
    ];

    const UTIL_COLOR = (pct: number) => pct > 95 ? "var(--chart-5)" : pct > 80 ? "var(--chart-3)" : "var(--chart-1)";

    // Loading states
    const isLoading =
        (tab === "dashboard" && !dashboardSummary) ||
        (tab === "warehouse" && !warehouseReport) ||
        (tab === "allocation" && !allocationReport) ||
        (tab === "resource" && !resourceReport) ||
        (tab === "crop" && !cropReport) ||
        (tab === "valuation" && !valuationReport);

    if (!selectedOrganization) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="text-center">
                    <AlertCircle className="mx-auto mb-3" style={{ color: "var(--text-muted)" }} size={32} />
                    <p style={{ color: "var(--text-muted)" }}>Please select an organization</p>
                </div>
            </div>
        );
    }

    if (isLoading) {
        return (
            <div role="status" className="flex items-center justify-center h-64">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-green-600 mx-auto mb-3"></div>
                    <p style={{ color: "var(--text-muted)" }}>Loading report...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <PageHeader
                title="Reports"
                description="Generate, print, and export operational reports."
                actions={
                    <>
                        <Button variant="secondary" onClick={() => window.print()}>
                            <Printer size={14} aria-hidden="true" />
                            Print
                        </Button>
                        <Button variant="secondary" onClick={handleExportPDF}>
                            <FileText size={14} aria-hidden="true" />
                            Export PDF
                        </Button>
                        <Button variant="primary" onClick={handleExport}>
                            <Download size={14} aria-hidden="true" />
                            Export CSV
                        </Button>
                    </>
                }
            />

            {/* Tabs */}
            <div className="flex gap-1 flex-wrap">
                {tabs.map(({ key, label, icon: Icon }) => (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={tab === key}
                        onClick={() => setTab(key)}
                        className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${tab === key
                            ? "bg-[var(--brand-600)] text-white"
                            : "bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] hover:bg-[var(--surface-hover)]"
                            }`}
                    >
                        <Icon size={16} /> {label}
                    </button>
                ))}
            </div>

            {/* Date Range + GroupBy for Allocation */}
            {tab !== "dashboard" && (
                <div className="flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-2 text-sm">
                        <Calendar size={15} style={{ color: "var(--text-muted)" }} />
                        <input
                            type="date"
                            aria-label="Start date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="input text-sm"
                        />
                        <span style={{ color: "var(--text-muted)" }}>to</span>
                        <input
                            type="date"
                            aria-label="End date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="input text-sm"
                        />
                    </div>

                    {tab === "allocation" && (
                        <div className="flex items-center gap-2">
                            <span className="text-[13px] font-medium" style={{ color: "var(--text-secondary)" }}>Group by:</span>
                            {(["crop", "warehouse", "date"] as GroupBy[]).map((g) => (
                                <button
                                    key={g}
                                    type="button"
                                    aria-pressed={groupBy === g}
                                    onClick={() => setGroupBy(g)}
                                    className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-colors capitalize ${groupBy === g
                                        ? "bg-[var(--brand-600)] text-white"
                                        : "bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)] hover:bg-[var(--surface-hover)]"
                                        }`}
                                >
                                    {g}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* DASHBOARD TAB */}
            {tab === "dashboard" && dashboardSummary && (
                <>
                    {/* Summary Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <KPI label={`Total ${domain.terms.warehouses}`} value={dashboardSummary.summary.totalWarehouses} icon={<Warehouse size={17} />} />
                        <KPI label={`Total ${domain.terms.items}`} value={dashboardSummary.summary.totalCrops} icon={<TrendingUp size={17} />} />
                        <KPI label={`Total ${domain.terms.allocations}`} value={dashboardSummary.summary.totalAllocations} icon={<GitMerge size={17} />} />
                        <KPI label="Avg Utilization" value={`${dashboardSummary.summary.avgUtilization.toFixed(1)}%`} icon={<FileBarChart2 size={17} />} />
                        <KPI label="Inventory Valuation" value={`$${totalValuation.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} icon={<TrendingUp size={17} />} />
                    </div>

                    {/* Warehouse Utilization Chart */}
                    {dashboardSummary.warehouseUtilization && dashboardSummary.warehouseUtilization.length > 0 && (
                        <div className="card p-6">
                            <h2 className="font-display font-semibold text-[var(--text-primary)] mb-4 flex items-center gap-2">
                                <Warehouse size={18} style={{ color: "var(--accent)" }} /> Warehouse Utilization
                            </h2>
                            <ResponsiveContainer width="100%" height={260}>
                                <BarChart data={dashboardSummary.warehouseUtilization} barSize={56} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                                    <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
                                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
                                    <Tooltip formatter={(v) => [`${v}%`, "Utilization"]} />
                                    <Bar dataKey="utilization" name="Utilization %" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                                        {dashboardSummary.warehouseUtilization.map((entry, i) => (
                                            <Cell key={i} fill={UTIL_COLOR(entry.utilization)} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    )}

                    {/* Resource Status */}
                    {dashboardSummary.resourceStatus && (
                        <div className="card overflow-hidden">
                            <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center gap-2">
                                <FlaskConical size={16} style={{ color: "var(--accent)" }} />
                                <h2 className="font-display font-semibold text-sm text-[var(--text-primary)]">Resource Stock Breakdown</h2>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--border)]">
                                <div className="p-5 flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: "var(--status-success-text)" }} />
                                        <span className="text-sm font-medium text-[var(--text-secondary)]">In Stock</span>
                                    </div>
                                    <span className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                                        {dashboardSummary.resourceStatus.inStock || 0}
                                    </span>
                                </div>
                                <div className="p-5 flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: "var(--status-warning-text)" }} />
                                        <span className="text-sm font-medium text-[var(--text-secondary)]">Low Stock</span>
                                    </div>
                                    <span className="font-display text-2xl font-bold tabular-nums text-[var(--status-warning-text)]">
                                        {dashboardSummary.resourceStatus.lowStock || 0}
                                    </span>
                                </div>
                                <div className="p-5 flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: "var(--status-danger-text)" }} />
                                        <span className="text-sm font-medium text-[var(--text-secondary)]">Out of Stock</span>
                                    </div>
                                    <span className="font-display text-2xl font-bold tabular-nums text-[var(--status-danger-text)]">
                                        {dashboardSummary.resourceStatus.outOfStock || 0}
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* WAREHOUSE TAB */}
            {tab === "warehouse" && warehouseReport && (
                <>
                    {/* Utilization Chart */}
                    {warehouseReport.warehouses && warehouseReport.warehouses.length > 0 && (
                        <div className="card p-6">
                            <h2 className="font-display font-semibold text-[var(--text-primary)] mb-4">Warehouse Utilization (%)</h2>
                            <ResponsiveContainer width="100%" height={250}>
                                <BarChart data={warehouseReport.warehouses} barSize={40}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                                    <YAxis tick={{ fontSize: 11 }} />
                                    <Tooltip />
                                    <Bar dataKey="utilizationPercent" name="Utilization %" radius={[4, 4, 0, 0]}>
                                        {warehouseReport.warehouses.map((w, i) => (
                                            <Cell key={i} fill={UTIL_COLOR(w.utilizationPercent)} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    )}

                    {/* Warehouse Table */}
                    <div className="card overflow-hidden">
                        <table className="w-full text-sm">
                            <thead>
                                <tr style={{ background: "var(--surface-hover)", borderBottom: "1px solid var(--border)" }}>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Name</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Location</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Total Capacity</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Used Capacity</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Utilization</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Status</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Allocations</th>
                                </tr>
                            </thead>
                            <tbody>
                                {!warehouseReport.warehouses || warehouseReport.warehouses.length === 0 ? (
                                    <tr><td colSpan={7} className="text-center py-10" style={{ color: "var(--text-muted)" }}>No warehouses found</td></tr>
                                ) : warehouseReport.warehouses.map((w) => (
                                    <tr key={w.warehouseId} className="table-row" style={{ borderBottom: "1px solid var(--border-light)" }}>
                                        <td className="px-5 py-3 font-medium text-[var(--text-primary)]">{w.name}</td>
                                        <td className="px-5 py-3" style={{ color: "var(--text-muted)" }}>{w.location}</td>
                                        <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>{w.totalCapacity.toLocaleString()}</td>
                                        <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>{w.usedCapacity.toLocaleString()}</td>
                                        <td className="px-5 py-3">
                                            <div className="flex items-center gap-2">
                                                <div className="w-16 bg-gray-200 dark:bg-gray-600 rounded-full h-2">
                                                    <div
                                                        className="h-2 rounded-full transition-all"
                                                        style={{ width: `${Math.min(w.utilizationPercent, 100)}%`, backgroundColor: UTIL_COLOR(w.utilizationPercent) }}
                                                    />
                                                </div>
                                                <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{w.utilizationPercent}%</span>
                                            </div>
                                        </td>
                                        <td className="px-5 py-3">
                                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${w.status === "critical" ? "bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400" : w.status === "warning" ? "bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400" : "bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400"
                                                }`}>
                                                {w.status}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>{w.totalAllocations}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            {/* ALLOCATION TAB */}
            {tab === "allocation" && allocationReport && (
                <>
                    {/* Trend Chart */}
                    {allocationReport.groups && allocationReport.groups.length > 0 && (
                        <div className="card p-6">
                            <h2 className="font-display font-semibold text-[var(--text-primary)] mb-4">
                                Allocation Trends (Grouped by {groupBy})
                            </h2>
                            <ResponsiveContainer width="100%" height={250}>
                                <LineChart data={allocationReport.groups}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                                    <XAxis dataKey="groupKey" tick={{ fontSize: 11 }} />
                                    <YAxis tick={{ fontSize: 11 }} />
                                    <Tooltip />
                                    <Legend />
                                    <Line type="monotone" dataKey="totalQuantity" name="Total Quantity" stroke="#7c3aed" strokeWidth={2} />
                                    <Line type="monotone" dataKey="count" name="Count" stroke="#3b82f6" strokeWidth={2} />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    )}

                    {/* Allocation Table */}
                    <div className="card overflow-hidden">
                        <table className="w-full text-sm">
                            <thead>
                                <tr style={{ background: "var(--surface-hover)", borderBottom: "1px solid var(--border)" }}>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Group</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Count</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Total Quantity</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Avg Quantity</th>
                                </tr>
                            </thead>
                            <tbody>
                                {!allocationReport.groups || allocationReport.groups.length === 0 ? (
                                    <tr><td colSpan={4} className="text-center py-10" style={{ color: "var(--text-muted)" }}>No allocations in this date range</td></tr>
                                ) : allocationReport.groups.map((a, idx) => (
                                    <tr key={idx} className="table-row" style={{ borderBottom: "1px solid var(--border-light)" }}>
                                        <td className="px-5 py-3 font-medium text-[var(--text-primary)]">{a.groupKey}</td>
                                        <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>{a.count}</td>
                                        <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>{a.totalQuantity.toLocaleString()}</td>
                                        <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>{a.avgQuantity.toFixed(2)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            {/* RESOURCE TAB */}
            {tab === "resource" && resourceReport && (
                <>
                    {/* Stock Chart */}
                    {resourceReport.resources && resourceReport.resources.length > 0 && (
                        <div className="card p-6">
                            <h2 className="font-display font-semibold text-[var(--text-primary)] mb-4">Resource Stock Levels</h2>
                            <ResponsiveContainer width="100%" height={250}>
                                <BarChart data={resourceReport.resources} barSize={40}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                                    <YAxis tick={{ fontSize: 11 }} />
                                    <Tooltip />
                                    <Bar dataKey="currentStock" name="Current Stock" radius={[4, 4, 0, 0]}>
                                        {resourceReport.resources.map((r, i) => (
                                            <Cell
                                                key={i}
                                                fill={r.currentStock === 0 ? "#dc2626" : r.currentStock < 50 ? "#d97706" : "#16a34a"}
                                            />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    )}

                    {/* Resource Table with Depletion Warnings */}
                    <div className="card overflow-hidden">
                        <table className="w-full text-sm">
                            <thead>
                                <tr style={{ background: "var(--surface-hover)", borderBottom: "1px solid var(--border)" }}>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Name</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Type</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Current Stock</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Total Used</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Avg Daily Usage</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Days Until Depletion</th>
                                </tr>
                            </thead>
                            <tbody>
                                {!resourceReport.resources || resourceReport.resources.length === 0 ? (
                                    <tr><td colSpan={6} className="text-center py-10" style={{ color: "var(--text-muted)" }}>No resources found</td></tr>
                                ) : resourceReport.resources.map((r) => (
                                    <tr key={r.resourceId} className="table-row" style={{ borderBottom: "1px solid var(--border-light)" }}>
                                        <td className="px-5 py-3 font-medium text-[var(--text-primary)]">{r.name}</td>
                                        <td className="px-5 py-3">
                                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${r.type === "FERTILIZER" ? "bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400" : "bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-400"
                                                }`}>
                                                {r.type}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>{r.currentStock.toLocaleString()}</td>
                                        <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>{r.totalUsed.toLocaleString()}</td>
                                        <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>{r.avgDailyUsage.toFixed(2)}</td>
                                        <td className="px-5 py-3">
                                            {r.daysUntilDepletion !== null ? (
                                                <div className="flex items-center gap-2">
                                                    {r.daysUntilDepletion < 7 && (
                                                        <AlertCircle className="text-red-600" size={14} />
                                                    )}
                                                    <span className={r.daysUntilDepletion < 7 ? "text-red-600 font-medium" : ""}>
                                                        {r.daysUntilDepletion} days
                                                    </span>
                                                </div>
                                            ) : (
                                                <span style={{ color: "var(--text-muted)" }}>N/A</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            {/* CROP TAB */}
            {tab === "crop" && cropReport && (
                <>
                    {/* Distribution Pie Chart */}
                    {cropReport.crops && cropReport.crops.length > 0 && (
                        <div className="card p-6">
                            <h2 className="font-display font-semibold text-[var(--text-primary)] mb-4">Crop Distribution</h2>
                            <ResponsiveContainer width="100%" height={300}>
                                <PieChart>
                                    <Pie
                                        data={cropReport.crops}
                                        dataKey="totalQuantity"
                                        nameKey="name"
                                        cx="50%"
                                        cy="50%"
                                        outerRadius={100}
                                        label={({ name, value }: { name?: string; value?: number }) => `${name ?? ''}: ${value ?? 0}`}
                                    >
                                        {cropReport.crops.map((_, index) => (
                                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip />
                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    )}

                    {/* Crop Table with Performance Metrics */}
                    <div className="card overflow-hidden">
                        <table className="w-full text-sm">
                            <thead>
                                <tr style={{ background: "var(--surface-hover)", borderBottom: "1px solid var(--border)" }}>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Name</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Status</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Total Quantity</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Allocations</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Allocation Rate</th>
                                    <th scope="col" className="text-left px-5 py-3 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Resources Used</th>
                                </tr>
                            </thead>
                            <tbody>
                                {!cropReport.crops || cropReport.crops.length === 0 ? (
                                    <tr><td colSpan={6} className="text-center py-10" style={{ color: "var(--text-muted)" }}>No crops found</td></tr>
                                ) : cropReport.crops.map((c) => (
                                    <tr key={c.cropId} className="table-row" style={{ borderBottom: "1px solid var(--border-light)" }}>
                                        <td className="px-5 py-3 font-medium text-[var(--text-primary)]">{c.name}</td>
                                        <td className="px-5 py-3">
                                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${c.status === "PLANTED" ? "bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400" :
                                                c.status === "GROWING" ? "bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400" :
                                                c.status === "HARVESTED" ? "bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400" :
                                                    "bg-[var(--accent-subtle)] text-[var(--accent-text)]"
                                                }`}>
                                                {c.status}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>{c.totalQuantity.toLocaleString()}</td>
                                        <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>{c.allocationCount}</td>
                                        <td className="px-5 py-3">
                                            <div className="flex items-center gap-2">
                                                {c.allocationRate > 75 ? (
                                                    <TrendingUp className="text-green-600" size={14} />
                                                ) : c.allocationRate < 25 ? (
                                                    <TrendingDown className="text-red-600" size={14} />
                                                ) : null}
                                                <span>{c.allocationRate.toFixed(1)}%</span>
                                            </div>
                                        </td>
                                        <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>{c.resourceCount}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            {/* VALUATION TAB */}
            {tab === "valuation" && valuationReport && (
                <div className="space-y-5">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="text-xs text-[var(--text-muted)]">
                            Active Method: <strong className="text-[var(--text-primary)]">{valuationReport.method}</strong>
                        </div>
                        <select
                            value={valMethod}
                            onChange={(e) => setValMethod(e.target.value as ValuationMethod | "DEFAULT")}
                            className="input text-xs w-48"
                            aria-label="Override valuation method"
                        >
                            <option value="DEFAULT">Organization Default</option>
                            <option value="FIFO">FIFO</option>
                            <option value="FEFO">FEFO</option>
                            <option value="WEIGHTED_AVG">Weighted Average</option>
                        </select>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <KPI label={`${domain.terms.items} Value`} value={formatCurrency(valuationReport.totalItemsValue, selectedOrganization)} />
                        <KPI label={`${domain.terms.resources} Value`} value={formatCurrency(valuationReport.totalResourcesValue, selectedOrganization)} />
                        <KPI label="Total Inventory Value" value={formatCurrency(valuationReport.totalInventoryValue, selectedOrganization)} />
                    </div>
                    <div className="card overflow-hidden">
                        <table className="w-full text-sm">
                            <thead>
                                <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--surface-hover)" }}>
                                    <th scope="col" className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Name</th>
                                    <th scope="col" className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Type</th>
                                    <th scope="col" className="text-right px-5 py-3 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Qty</th>
                                    <th scope="col" className="text-right px-5 py-3 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Unit Cost</th>
                                    <th scope="col" className="text-right px-5 py-3 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Total Value</th>
                                </tr>
                            </thead>
                            <tbody>
                                {valuationReport.items.map((row) => (
                                    <tr key={row.itemId} className="table-row" style={{ borderBottom: "1px solid var(--border-light)" }}>
                                        <td className="px-5 py-3 font-medium text-[var(--text-primary)]">{row.name}</td>
                                        <td className="px-5 py-3 text-xs text-[var(--text-muted)]">{domain.terms.item}</td>
                                        <td className="px-5 py-3 text-right tabular-nums">{row.quantity.toLocaleString()}</td>
                                        <td className="px-5 py-3 text-right tabular-nums">{formatCurrency(row.unitCost, selectedOrganization)}</td>
                                        <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatCurrency(row.totalValue, selectedOrganization)}</td>
                                    </tr>
                                ))}
                                {valuationReport.resources.map((row) => (
                                    <tr key={row.resourceId} className="table-row" style={{ borderBottom: "1px solid var(--border-light)" }}>
                                        <td className="px-5 py-3 font-medium text-[var(--text-primary)]">{row.name}</td>
                                        <td className="px-5 py-3 text-xs text-[var(--text-muted)]">{domain.terms.resource}</td>
                                        <td className="px-5 py-3 text-right tabular-nums">{row.stockQuantity.toLocaleString()}</td>
                                        <td className="px-5 py-3 text-right tabular-nums">{formatCurrency(row.unitCost, selectedOrganization)}</td>
                                        <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatCurrency(row.totalValue, selectedOrganization)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Summary footer */}
            <div className="card p-4">
                <div className="flex items-center justify-between text-sm flex-wrap gap-2" style={{ color: "var(--text-muted)" }}>
                    <span>
                        {tab === "dashboard" && dashboardSummary && `Dashboard Summary - ${dashboardSummary.summary.totalWarehouses} warehouses, ${dashboardSummary.summary.totalCrops} crops`}
                        {tab === "warehouse" && warehouseReport && `${warehouseReport.warehouses?.length || 0} warehouses`}
                        {tab === "allocation" && allocationReport && `${allocationReport.groups?.length || 0} allocation groups`}
                        {tab === "resource" && resourceReport && `${resourceReport.resources?.length || 0} resources`}
                        {tab === "crop" && cropReport && `${cropReport.crops?.length || 0} crops`}
                        {tab === "valuation" && valuationReport && `${valuationReport.items.length} ${domain.terms.items.toLowerCase()}, ${valuationReport.resources.length} ${domain.terms.resources.toLowerCase()} (${valuationReport.method})`}
                    </span>
                    <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                        Report generated: {new Date().toLocaleString("en-IN")}
                    </span>
                </div>
            </div>
        </div>
    );
}
