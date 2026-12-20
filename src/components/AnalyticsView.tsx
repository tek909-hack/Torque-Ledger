import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowLeft, Plus } from "lucide-react";
import {
  DistanceUnit,
  MaintenanceCategory,
  MaintenanceRecord,
  ThemeMode,
  Vehicle,
} from "../types/torque";

type TimeframeKey = "6m" | "1y" | "all";

interface AnalyticsViewProps {
  vehicles: Vehicle[];
  selectedVehicle: Vehicle;
  records: MaintenanceRecord[];
  unit: DistanceUnit;
  theme: ThemeMode;
  onSelectVehicleId: (id: string) => void;
  onBackToVehicle: () => void;
  onOpenLogModal: () => void;
}

const ALL_CATEGORIES: MaintenanceCategory[] = [
  "Fluids",
  "Brakes",
  "Tires",
  "Engine",
  "Suspension",
];

const CATEGORY_COLORS: Record<MaintenanceCategory, string> = {
  Fluids: "#0284C7",
  Brakes: "#D97706",
  Tires: "#059669",
  Engine: "#7C3AED",
  Suspension: "#DC2626",
};

const CATEGORY_COLORS_DARK: Record<MaintenanceCategory, string> = {
  Fluids: "#38BDF8",
  Brakes: "#F59E0B",
  Tires: "#10B981",
  Engine: "#A78BFA",
  Suspension: "#F87171",
};

const TIMEFRAMES: Array<{ key: TimeframeKey; label: string }> = [
  { key: "6m", label: "Last 6 Months" },
  { key: "1y", label: "Last Year" },
  { key: "all", label: "All-Time" },
];

function formatMonthLabel(isoDate: string): string {
  const [y, m] = isoDate.split("-");
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const idx = Math.max(0, Math.min(11, parseInt(m, 10) - 1));
  return `${monthNames[idx]} '${y.slice(2)}`;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  vehicles,
  selectedVehicle,
  records,
  unit,
  theme,
  onSelectVehicleId,
  onBackToVehicle,
  onOpenLogModal,
}) => {
  const [timeframe, setTimeframe] = useState<TimeframeKey>("1y");
  const [highlightedCategory, setHighlightedCategory] =
    useState<MaintenanceCategory | null>(null);

  const isDark = theme === "dark";
  const palette = isDark ? CATEGORY_COLORS_DARK : CATEGORY_COLORS;
  const chartGridStroke = isDark ? "#23272F" : "#E4E4E7";
  const chartAxisStroke = isDark ? "#71717A" : "#52525B";
  const tooltipStyle = {
    backgroundColor: isDark ? "#0B0C0E" : "#FFFFFF",
    border: `1px solid ${isDark ? "#27272A" : "#E4E4E7"}`,
    borderRadius: "12px",
    fontSize: "12px",
    color: isDark ? "#F4F5F7" : "#18181B",
  };

  const unitLabel = unit === "km" ? "km" : "mi";
  const unitFull = unit === "km" ? "kilometer" : "mile";

  const vehicleRecords = useMemo(
    () =>
      records
        .filter((r) => r.vehicleId === selectedVehicle.id)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [records, selectedVehicle.id]
  );

  const cutoffDateStr = useMemo(() => {
    if (timeframe === "all") return null;
    const now = new Date();
    const d = new Date(now.getTime());
    if (timeframe === "6m") {
      d.setMonth(d.getMonth() - 6);
    } else if (timeframe === "1y") {
      d.setFullYear(d.getFullYear() - 1);
    }
    return d.toISOString().split("T")[0];
  }, [timeframe]);

  const filteredRecords = useMemo(() => {
    if (!cutoffDateStr) return vehicleRecords;
    return vehicleRecords.filter((r) => r.date >= cutoffDateStr);
  }, [vehicleRecords, cutoffDateStr]);

  const metrics = useMemo(() => {
    const totalSpend = filteredRecords.reduce((sum, r) => sum + r.cost, 0);
    const allTimeSpend = vehicleRecords.reduce((sum, r) => sum + r.cost, 0);
    const avgPerService =
      filteredRecords.length > 0 ? totalSpend / filteredRecords.length : 0;

    const mileages = filteredRecords
      .map((r) => r.mileage)
      .filter((m) => m > 0);

    let trackedMiles = 0;
    let costPerMileBasis = "No odometer interval yet";

    if (mileages.length >= 2) {
      const minMileage = Math.min(...mileages);
      const maxMileage = Math.max(selectedVehicle.mileage, ...mileages);
      const delta = maxMileage - minMileage;
      if (delta > 0) {
        trackedMiles = delta;
        costPerMileBasis = `${minMileage.toLocaleString()} to ${maxMileage.toLocaleString()} ${unitLabel} (${delta.toLocaleString()} ${unitLabel})`;
      }
    }

    if (trackedMiles === 0 && filteredRecords.length > 0) {
      if (selectedVehicle.mileage > 0) {
        trackedMiles = selectedVehicle.mileage;
        costPerMileBasis = `Based on ${selectedVehicle.mileage.toLocaleString()} ${unitLabel} odometer`;
      }
    }

    const costPerMile = trackedMiles > 0 ? totalSpend / trackedMiles : 0;
    const lifetimeCostPerMile =
      selectedVehicle.mileage > 0 ? allTimeSpend / selectedVehicle.mileage : 0;
    const projectedAnnualAt12k = costPerMile * 12000;
    const verifiedCount = filteredRecords.filter((r) => r.verified).length;
    const verifiedPct =
      filteredRecords.length > 0
        ? Math.round((verifiedCount / filteredRecords.length) * 100)
        : 0;

    return {
      totalSpend,
      allTimeSpend,
      avgPerService,
      trackedMiles,
      costPerMile,
      costPerMileBasis,
      lifetimeCostPerMile,
      projectedAnnualAt12k,
      verifiedCount,
      verifiedPct,
    };
  }, [filteredRecords, vehicleRecords, selectedVehicle.mileage, unitLabel]);

  const categoryData = useMemo(() => {
    const totals = ALL_CATEGORIES.map((cat) => {
      const catRecs = filteredRecords.filter((r) => r.category === cat);
      const spend = catRecs.reduce((sum, r) => sum + r.cost, 0);
      const share =
        metrics.totalSpend > 0 ? (spend / metrics.totalSpend) * 100 : 0;
      const avg = catRecs.length > 0 ? spend / catRecs.length : 0;
      const per1kMiles =
        metrics.trackedMiles > 0 ? (spend / metrics.trackedMiles) * 1000 : 0;

      return {
        category: cat,
        spend: Number(spend.toFixed(2)),
        count: catRecs.length,
        share: Number(share.toFixed(1)),
        avg: Number(avg.toFixed(2)),
        per1kMiles: Number(per1kMiles.toFixed(2)),
        color: palette[cat],
      };
    });

    return totals.sort((a, b) => b.spend - a.spend);
  }, [filteredRecords, metrics.totalSpend, metrics.trackedMiles, palette]);

  const topCategory = categoryData.find((c) => c.spend > 0) || null;

  const timelineData = useMemo(() => {
    const byMonth = new Map<
      string,
      {
        monthKey: string;
        label: string;
        spend: number;
        count: number;
        items: string[];
      }
    >();

    for (const rec of filteredRecords) {
      const key = rec.date.slice(0, 7);
      const existing = byMonth.get(key);
      if (existing) {
        existing.spend = Number((existing.spend + rec.cost).toFixed(2));
        existing.count += 1;
        existing.items.push(rec.title);
      } else {
        byMonth.set(key, {
          monthKey: key,
          label: formatMonthLabel(rec.date),
          spend: Number(rec.cost.toFixed(2)),
          count: 1,
          items: [rec.title],
        });
      }
    }

    let runningTotal = 0;
    return Array.from(byMonth.values())
      .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
      .map((entry) => {
        runningTotal = Number((runningTotal + entry.spend).toFixed(2));
        return {
          ...entry,
          cumulative: runningTotal,
        };
      });
  }, [filteredRecords]);

  return (
    <div className="space-y-6">
      {/* HEADER & CONTROLS TOOLBAR */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800/80 pb-5">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBackToVehicle}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Specs &amp; Logs</span>
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Maintenance Analytics
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Category spending distribution, chronological cost trend, and
            real-world cost per {unitFull}.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {/* VEHICLE SWITCHER */}
          {vehicles.length > 1 && (
            <select
              aria-label="Select vehicle for analytics"
              value={selectedVehicle.id}
              onChange={(e) => {
                onSelectVehicleId(e.target.value);
                setHighlightedCategory(null);
              }}
              className="h-10 bg-white dark:bg-[#131519] border border-zinc-300 dark:border-zinc-800 rounded-xl px-3.5 text-xs font-medium text-zinc-950 dark:text-white focus:outline-none focus:border-amber-500"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.year} {v.make} {v.model} {v.trim}
                </option>
              ))}
            </select>
          )}

          {/* TIMEFRAME SEGMENTED CONTROL */}
          <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 rounded-xl">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.key}
                type="button"
                onClick={() => {
                  setTimeframe(tf.key);
                  setHighlightedCategory(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  timeframe === tf.key
                    ? "bg-amber-500 text-zinc-950 font-semibold"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 4-COLUMN KPI SUMMARY STRIP */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-5 space-y-1 shadow-xs dark:shadow-none">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            Total Spend
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-zinc-950 dark:text-white">
            ${metrics.totalSpend.toFixed(2)}
          </div>
          <div className="text-xs text-zinc-500 font-mono tabular-nums">
            {filteredRecords.length}{" "}
            {filteredRecords.length === 1 ? "service log" : "service logs"} ·{" "}
            {TIMEFRAMES.find((t) => t.key === timeframe)?.label}
          </div>
        </div>

        <div className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-5 space-y-1 shadow-xs dark:shadow-none">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            Average Cost per {unit === "km" ? "Km" : "Mile"}
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
            ${metrics.costPerMile.toFixed(3)}
            <span className="text-sm text-zinc-500 dark:text-zinc-400 font-normal">
              {" "}
              /{unitLabel}
            </span>
          </div>
          <div className="text-xs text-zinc-500 truncate">
            {metrics.costPerMile > 0
              ? `${(metrics.costPerMile * 100).toFixed(1)}¢/${unitLabel} · ${metrics.costPerMileBasis}`
              : "Log mileage to compute rate"}
          </div>
        </div>

        <div className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-5 space-y-1 shadow-xs dark:shadow-none">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            Average per Service
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-zinc-950 dark:text-white">
            ${metrics.avgPerService.toFixed(2)}
          </div>
          <div className="text-xs text-zinc-500">
            {metrics.verifiedPct}% receipt-verified in period
          </div>
        </div>

        <div className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-5 space-y-1 shadow-xs dark:shadow-none">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            Highest Spend Category
          </div>
          <div className="text-2xl font-bold text-zinc-950 dark:text-white truncate">
            {topCategory ? topCategory.category : "—"}
          </div>
          <div className="text-xs text-zinc-500 font-mono tabular-nums">
            {topCategory
              ? `$${topCategory.spend.toFixed(2)} (${topCategory.share}% of total)`
              : "No spend in timeframe"}
          </div>
        </div>
      </section>

      {filteredRecords.length === 0 ? (
        <section className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-12 text-center space-y-4">
          <h2 className="text-lg font-semibold text-zinc-950 dark:text-white">
            No maintenance records in this timeframe
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
            {vehicleRecords.length > 0
              ? `Switch to "All-Time" to view ${vehicleRecords.length} earlier maintenance logs for this ${selectedVehicle.year} ${selectedVehicle.make} ${selectedVehicle.model}.`
              : `Log your first maintenance action for this ${selectedVehicle.year} ${selectedVehicle.make} ${selectedVehicle.model} to populate spending and cost-per-${unitFull} analytics.`}
          </p>
          <div className="flex items-center justify-center gap-3">
            {vehicleRecords.length > 0 && timeframe !== "all" && (
              <button
                type="button"
                onClick={() => setTimeframe("all")}
                className="px-4 py-2.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-[#1B1E24] dark:hover:bg-[#23272F] text-zinc-900 dark:text-white text-sm font-medium rounded-xl border border-zinc-300 dark:border-zinc-700"
              >
                View All-Time
              </button>
            )}
            <button
              type="button"
              onClick={onOpenLogModal}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm rounded-xl inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Log Maintenance</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* CHARTS ROW */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* CHART 1: SPENDING BY CATEGORY */}
            <div className="lg:col-span-6 bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-6 space-y-4 shadow-xs dark:shadow-none">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                    Total Spending by Category
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                    Click any bar to highlight its row in the ledger below
                  </p>
                </div>
                {highlightedCategory && (
                  <button
                    type="button"
                    onClick={() => setHighlightedCategory(null)}
                    className="text-xs text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300"
                  >
                    Clear focus
                  </button>
                )}
              </div>

              <div className="h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={categoryData}
                    margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid
                      stroke={chartGridStroke}
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="category"
                      stroke={chartAxisStroke}
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke={chartAxisStroke}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(val) => `$${val}`}
                    />
                    <Tooltip
                      cursor={{
                        fill: isDark
                          ? "rgba(255,255,255,0.03)"
                          : "rgba(24,24,27,0.04)",
                      }}
                      contentStyle={tooltipStyle}
                      formatter={(
                        value: unknown,
                        _name: unknown,
                        item: { payload?: { count?: number; share?: number } }
                      ) => [
                        `$${Number(value || 0).toFixed(2)} (${item?.payload?.share ?? 0}% · ${item?.payload?.count ?? 0} logs)`,
                        "Spend",
                      ]}
                    />
                    <Bar
                      dataKey="spend"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={48}
                      onClick={(data) => {
                        const cat = (
                          data as {
                            payload?: { category?: MaintenanceCategory };
                          }
                        )?.payload?.category;
                        if (cat) {
                          setHighlightedCategory((prev) =>
                            prev === cat ? null : cat
                          );
                        }
                      }}
                    >
                      {categoryData.map((entry) => (
                        <Cell
                          key={entry.category}
                          fill={entry.color}
                          fillOpacity={
                            !highlightedCategory ||
                            highlightedCategory === entry.category
                              ? 1
                              : 0.25
                          }
                          className="cursor-pointer"
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* CHART 2: SPENDING OVER TIME */}
            <div className="lg:col-span-6 bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-6 space-y-4 shadow-xs dark:shadow-none">
              <div>
                <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                  Spending Trend Over Time
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                  Monthly logged maintenance outlay across{" "}
                  {TIMEFRAMES.find(
                    (t) => t.key === timeframe
                  )?.label.toLowerCase()}
                </p>
              </div>

              <div className="h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={timelineData}
                    margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient
                        id="torqueSpendGradient"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#F59E0B"
                          stopOpacity={isDark ? 0.35 : 0.28}
                        />
                        <stop
                          offset="95%"
                          stopColor="#F59E0B"
                          stopOpacity={0.02}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      stroke={chartGridStroke}
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      stroke={chartAxisStroke}
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke={chartAxisStroke}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(val) => `$${val}`}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value: unknown, name: unknown) => [
                        `$${Number(value || 0).toFixed(2)}`,
                        name === "spend" ? "Monthly Spend" : "Cumulative",
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="spend"
                      stroke={isDark ? "#F59E0B" : "#D97706"}
                      strokeWidth={2}
                      fill="url(#torqueSpendGradient)"
                      activeDot={{
                        r: 5,
                        fill: isDark ? "#F59E0B" : "#D97706",
                        stroke: isDark ? "#0B0C0E" : "#FFFFFF",
                      }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* BOTTOM ROW: CATEGORY LEDGER TABLE + COST-PER-MILE BENCHMARK */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* CATEGORY DATA GRID */}
            <div className="lg:col-span-8 bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl overflow-hidden shadow-xs dark:shadow-none">
              <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800/80">
                <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                  Category Cost Ledger
                </h2>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800/80 text-xs text-zinc-500 dark:text-zinc-400">
                      <th className="py-3 px-5 font-medium">Category</th>
                      <th className="py-3 px-4 font-medium text-right">Logs</th>
                      <th className="py-3 px-4 font-medium text-right">
                        Total Spend
                      </th>
                      <th className="py-3 px-4 font-medium text-right">
                        Share
                      </th>
                      <th className="py-3 px-4 font-medium text-right">
                        Avg / Log
                      </th>
                      <th className="py-3 px-5 font-medium text-right">
                        Per 1k {unitLabel}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/70 text-sm">
                    {categoryData.map((row) => {
                      const isFocused = highlightedCategory === row.category;
                      return (
                        <tr
                          key={row.category}
                          onClick={() =>
                            setHighlightedCategory((prev) =>
                              prev === row.category ? null : row.category
                            )
                          }
                          className={`cursor-pointer transition-colors ${
                            isFocused
                              ? "bg-amber-50 dark:bg-amber-500/10"
                              : "hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                          }`}
                        >
                          <td className="py-3.5 px-5 font-medium text-zinc-950 dark:text-white flex items-center gap-2.5">
                            <span
                              className="w-2.5 h-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: row.color }}
                              aria-hidden="true"
                            />
                            <span>{row.category}</span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                            {row.count}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-zinc-950 dark:text-white">
                            ${row.spend.toFixed(2)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                            {row.share.toFixed(1)}%
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                            ${row.avg.toFixed(2)}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                            ${row.per1kMiles.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* COST-PER-MILE BREAKDOWN PANEL */}
            <div className="lg:col-span-4 bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800/90 rounded-2xl p-5 space-y-4 shadow-xs dark:shadow-none">
              <div>
                <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                  Cost per {unit === "km" ? "Kilometer" : "Mile"} Summary
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                  {selectedVehicle.year} {selectedVehicle.make}{" "}
                  {selectedVehicle.model}
                </p>
              </div>

              <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80 text-sm">
                <div className="py-3 flex items-baseline justify-between gap-2">
                  <span className="text-zinc-600 dark:text-zinc-400">
                    Selected period rate
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                    ${metrics.costPerMile.toFixed(3)}/{unitLabel}
                  </span>
                </div>
                <div className="py-3 flex items-baseline justify-between gap-2">
                  <span className="text-zinc-600 dark:text-zinc-400">
                    Lifetime odometer rate
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-zinc-950 dark:text-white">
                    ${metrics.lifetimeCostPerMile.toFixed(3)}/{unitLabel}
                  </span>
                </div>
                <div className="py-3 flex items-baseline justify-between gap-2">
                  <span className="text-zinc-600 dark:text-zinc-400">
                    Projected 12k {unitLabel}/yr
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-zinc-950 dark:text-white">
                    ${metrics.projectedAnnualAt12k.toFixed(0)}/yr
                  </span>
                </div>
                <div className="py-3 flex items-baseline justify-between gap-2">
                  <span className="text-zinc-600 dark:text-zinc-400">
                    All-time documented
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    ${metrics.allTimeSpend.toFixed(2)}
                  </span>
                </div>
              </div>

              <p className="text-xs text-zinc-500 leading-relaxed">
                Period cost per {unitFull} uses the odometer distance spanned
                across logged services up to your current reading (
                {selectedVehicle.mileage.toLocaleString()} {unitLabel}).
              </p>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
