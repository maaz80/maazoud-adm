import React, { useState, useMemo } from 'react';
import { FiBarChart2 } from 'react-icons/fi';
import {
  getOrderStatus,
  isRtoOrder,
  isOfdOrder,
  isOrderInDateRange,
  getDateRangeBounds
} from '../../utils/helpers';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_FULL_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * Categorize order into one of 3 logistics statuses:
 * - 'delivered'
 * - 'inTransit'
 * - 'rto'
 */
const categorizeOrder = (order) => {
  if (!order) return null;
  const status = getOrderStatus(order);
  if (isRtoOrder(order) || status === 'RTO') {
    return 'rto';
  }
  if (status === 'Delivered') {
    return 'delivered';
  }
  if (
    status === 'Shipped' ||
    status === 'In Transit' ||
    isOfdOrder(order) ||
    ['in_transit', 'out_for_delivery', 'shipped'].includes(String(order.status || '').toLowerCase())
  ) {
    return 'inTransit';
  }
  return null;
};

export default function OrderLogisticsChart({
  orders = [],
  dashboardDateFilter = 'all',
  dashboardCustomStart = '',
  dashboardCustomEnd = ''
}) {
  const [hoveredIndex, setHoveredIndex] = useState(null);

  // 1. Determine available years from orders to default to active/current year
  const availableYears = useMemo(() => {
    const yearsSet = new Set();
    const currentYear = new Date().getFullYear();
    yearsSet.add(currentYear);

    (orders || []).forEach(o => {
      const dateStr = o.created_at || o.order_date || o.date;
      if (dateStr) {
        const d = new Date(dateStr);
        if (!isNaN(d.getTime())) {
          yearsSet.add(d.getFullYear());
        }
      }
    });

    return Array.from(yearsSet).sort((a, b) => b - a);
  }, [orders]);

  const [selectedYear, setSelectedYear] = useState(() => {
    return new Date().getFullYear();
  });

  // Keep selectedYear valid if availableYears changes
  const activeYear = availableYears.includes(selectedYear) ? selectedYear : availableYears[0];

  // 2. Generate Buckets & Title based on top dashboard filter
  const { buckets, viewTitle, filterBadgeText, totals } = useMemo(() => {
    const isFiltered = Boolean(dashboardDateFilter && dashboardDateFilter !== 'all');

    // Case A: Default view (All Time) -> Display all 12 months of the year
    if (!isFiltered) {
      const monthBuckets = MONTH_NAMES.map((name, i) => ({
        key: `month-${i}`,
        label: name,
        fullLabel: `${MONTH_FULL_NAMES[i]} ${activeYear}`,
        delivered: 0,
        inTransit: 0,
        rto: 0,
        total: 0
      }));

      const totalsAcc = { delivered: 0, inTransit: 0, rto: 0, total: 0 };

      (orders || []).forEach(order => {
        const dateStr = order.created_at || order.order_date || order.date;
        if (!dateStr) return;
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return;

        if (d.getFullYear() === activeYear) {
          const monthIdx = d.getMonth();
          const cat = categorizeOrder(order);
          if (cat) {
            monthBuckets[monthIdx][cat] += 1;
            monthBuckets[monthIdx].total += 1;
            totalsAcc[cat] += 1;
            totalsAcc.total += 1;
          }
        }
      });

      return {
        buckets: monthBuckets,
        viewTitle: `Full Year Overview (${activeYear})`,
        filterBadgeText: `All 12 Months • ${activeYear}`,
        totals: totalsAcc
      };
    }

    // Case B: Filtered by Top Dashboard Filter (Today, Yesterday, This Week, This Month, Last Month, Custom)
    const filteredOrders = (orders || []).filter(order =>
      isOrderInDateRange(order, dashboardDateFilter, dashboardCustomStart, dashboardCustomEnd)
    );

    const bounds = getDateRangeBounds(dashboardDateFilter, dashboardCustomStart, dashboardCustomEnd);
    let startDate = bounds?.start ? new Date(bounds.start) : null;
    let endDate = bounds?.end ? new Date(bounds.end) : null;

    if (!startDate || !endDate) {
      // Fallback: 12 months of active year if bounds cannot be resolved
      const monthBuckets = MONTH_NAMES.map((name, i) => ({
        key: `month-${i}`,
        label: name,
        fullLabel: `${MONTH_FULL_NAMES[i]} ${activeYear}`,
        delivered: 0,
        inTransit: 0,
        rto: 0,
        total: 0
      }));
      return {
        buckets: monthBuckets,
        viewTitle: `Filtered View`,
        filterBadgeText: `Filtered`,
        totals: { delivered: 0, inTransit: 0, rto: 0, total: 0 }
      };
    }

    const diffDays = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
    const totalsAcc = { delivered: 0, inTransit: 0, rto: 0, total: 0 };

    // Format human-friendly filter badge text
    let badgeLabel = 'Filtered Period';
    if (dashboardDateFilter === 'today') badgeLabel = 'Today';
    else if (dashboardDateFilter === 'yesterday') badgeLabel = 'Yesterday';
    else if (dashboardDateFilter === 'this_week') badgeLabel = 'This Week (Last 7 Days)';
    else if (dashboardDateFilter === 'this_month') {
      badgeLabel = `This Month (${startDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })})`;
    } else if (dashboardDateFilter === 'last_month') {
      badgeLabel = `Last Month (${startDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })})`;
    } else if (dashboardDateFilter === 'custom') {
      badgeLabel = `${dashboardCustomStart || 'Start'} to ${dashboardCustomEnd || 'End'}`;
    }

    // Sub-case B1: Long range (> 45 days) -> Group by Month
    if (diffDays > 45) {
      const monthMap = new Map();
      const curr = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
      const endLimit = new Date(endDate.getFullYear(), endDate.getMonth(), 1);

      while (curr <= endLimit) {
        const key = `${curr.getFullYear()}-${curr.getMonth()}`;
        monthMap.set(key, {
          key,
          label: `${MONTH_NAMES[curr.getMonth()]} '${String(curr.getFullYear()).slice(-2)}`,
          fullLabel: `${MONTH_FULL_NAMES[curr.getMonth()]} ${curr.getFullYear()}`,
          delivered: 0,
          inTransit: 0,
          rto: 0,
          total: 0
        });
        curr.setMonth(curr.getMonth() + 1);
      }

      filteredOrders.forEach(order => {
        const dateStr = order.created_at || order.order_date || order.date;
        if (!dateStr) return;
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return;

        const key = `${d.getFullYear()}-${d.getMonth()}`;
        const bucket = monthMap.get(key);
        const cat = categorizeOrder(order);
        if (bucket && cat) {
          bucket[cat] += 1;
          bucket.total += 1;
          totalsAcc[cat] += 1;
          totalsAcc.total += 1;
        }
      });

      return {
        buckets: Array.from(monthMap.values()),
        viewTitle: `Monthly Breakdown (${badgeLabel})`,
        filterBadgeText: badgeLabel,
        totals: totalsAcc
      };
    }

    // Sub-case B2: Short to Medium range (1 to 45 days) -> Group by Day
    const dayMap = new Map();
    const curr = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const endLimit = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());

    while (curr <= endLimit) {
      const y = curr.getFullYear();
      const m = String(curr.getMonth() + 1).padStart(2, '0');
      const d = String(curr.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${d}`;
      const dayLabel = `${curr.getDate()} ${MONTH_NAMES[curr.getMonth()]}`;

      dayMap.set(key, {
        key,
        label: dayLabel,
        fullLabel: curr.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
        delivered: 0,
        inTransit: 0,
        rto: 0,
        total: 0
      });
      curr.setDate(curr.getDate() + 1);
    }

    filteredOrders.forEach(order => {
      const dateStr = order.created_at || order.order_date || order.date;
      if (!dateStr) return;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return;

      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${day}`;
      const bucket = dayMap.get(key);
      const cat = categorizeOrder(order);
      if (bucket && cat) {
        bucket[cat] += 1;
        bucket.total += 1;
        totalsAcc[cat] += 1;
        totalsAcc.total += 1;
      }
    });

    return {
      buckets: Array.from(dayMap.values()),
      viewTitle: `Daily Breakdown (${badgeLabel})`,
      filterBadgeText: badgeLabel,
      totals: totalsAcc
    };
  }, [orders, dashboardDateFilter, dashboardCustomStart, dashboardCustomEnd, activeYear]);

  // 3. SVG Chart Dimensions & Math
  const numBuckets = buckets.length;
  const svgWidth = 920;
  const svgHeight = 270;
  const marginTop = 30;
  const marginBottom = 38;
  const marginLeft = 40;
  const marginRight = 20;

  const chartWidth = svgWidth - marginLeft - marginRight;
  const chartHeight = svgHeight - marginTop - marginBottom;

  // Maximum order count in any status for scale
  const maxOrderCount = useMemo(() => {
    let m = 0;
    buckets.forEach(b => {
      if (b.delivered > m) m = b.delivered;
      if (b.inTransit > m) m = b.inTransit;
      if (b.rto > m) m = b.rto;
    });
    if (m <= 4) return 5;
    if (m <= 9) return 10;
    if (m <= 18) return 20;
    if (m <= 35) return 40;
    if (m <= 75) return 80;
    return Math.ceil(m / 20) * 20;
  }, [buckets]);

  // Y-axis grid ticks (4 divisions)
  const yTicks = [
    0,
    Math.round(maxOrderCount * 0.25),
    Math.round(maxOrderCount * 0.5),
    Math.round(maxOrderCount * 0.75),
    maxOrderCount
  ];

  // Bucket slot width
  const bucketWidth = chartWidth / Math.max(1, numBuckets);

  // X-axis label skip logic for dense charts (e.g., 30-31 days)
  const shouldShowLabel = (index) => {
    if (numBuckets <= 14) return true;
    if (numBuckets <= 22) return index % 2 === 0;
    if (numBuckets <= 32) return index % 3 === 0 || index === numBuckets - 1;
    return index % 5 === 0 || index === numBuckets - 1;
  };

  const hoveredBucket = hoveredIndex !== null && buckets[hoveredIndex] ? buckets[hoveredIndex] : null;

  return (
    <div className="bg-white border border-stone-200/90 rounded-xl shadow-xs p-4 sm:p-5 md:p-6 transition-all w-full">
      {/* 🏷️ Box Header: Title, Active Filter Badge, and Clear Legend */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-stone-100">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200/70 flex items-center justify-center text-[#8c6239] shrink-0">
            <FiBarChart2 size={16} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm md:text-base font-bold text-stone-900 tracking-tight">
                Order Fulfillment & Logistics
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200/60">
                {filterBadgeText}
              </span>
            </div>
            <p className="text-[11px] md:text-xs text-stone-500 font-medium mt-0.5">
              {viewTitle} &bull; Delivered, In Transit and RTO
            </p>
          </div>
        </div>

        {/* Legend with Counts */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 text-xs font-semibold">
          {/* Delivered Legend */}
          <div className="flex items-center gap-1.5 text-stone-700" title="Successfully Delivered">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block shadow-2xs"></span>
            <span>Delivered:</span>
            <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200/60 text-[11px]">
              {totals.delivered}
            </span>
          </div>

          {/* In Transit Legend */}
          <div className="flex items-center gap-1.5 text-stone-700" title="Shipped & Out For Delivery">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block shadow-2xs"></span>
            <span>In Transit:</span>
            <span className="font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200/60 text-[11px]">
              {totals.inTransit}
            </span>
          </div>

          {/* RTO Legend */}
          <div className="flex items-center gap-1.5 text-stone-700" title="Returned To Origin">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block shadow-2xs"></span>
            <span>RTO:</span>
            <span className="font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200/60 text-[11px]">
              {totals.rto}
            </span>
          </div>

          {/* Optional Year Selector if All Time and Multiple Years exist */}
          {dashboardDateFilter === 'all' && availableYears.length > 1 && (
            <div className="flex items-center gap-1 border-l border-stone-200 pl-3">
              <span className="text-[11px] text-stone-400 font-normal">Year:</span>
              <select
                value={activeYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="text-[11px] font-bold text-[#8c6239] bg-stone-50 border border-stone-200 rounded px-1.5 py-0.5 outline-none cursor-pointer"
              >
                {availableYears.map(yr => (
                  <option key={yr} value={yr}>{yr}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* 📊 Pure SVG Responsive Chart with ZERO gap between same-period bars */}
      <div className="relative mt-3">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-64 sm:h-72 md:h-80 select-none"
          preserveAspectRatio="xMidYMid meet"
          onMouseLeave={() => setHoveredIndex(null)}
        >
          <defs>
            {/* Delivered Gradient */}
            <linearGradient id="chartDeliveredGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0.85" />
            </linearGradient>

            {/* In Transit Gradient */}
            <linearGradient id="chartInTransitGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#2563eb" stopOpacity="0.85" />
            </linearGradient>

            {/* RTO Gradient */}
            <linearGradient id="chartRtoGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ef4444" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#dc2626" stopOpacity="0.85" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines & Y-axis Labels */}
          {yTicks.map((val, idx) => {
            const y = marginTop + chartHeight - (val / maxOrderCount) * chartHeight;
            return (
              <g key={`ytick-${idx}`}>
                <line
                  x1={marginLeft}
                  y1={y}
                  x2={svgWidth - marginRight}
                  y2={y}
                  stroke="#f0ece6"
                  strokeWidth="1"
                  strokeDasharray={val === 0 ? 'none' : '3 3'}
                />
                <text
                  x={marginLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="text-[10px] fill-stone-400 font-mono font-medium"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {/* Columns & Touching Bars (0 GAP between same-period bars) */}
          {buckets.map((bucket, index) => {
            const slotX = marginLeft + index * bucketWidth;
            const isHovered = hoveredIndex === index;

            // Collect only active categories for this bucket so they pack tightly with ZERO gap
            const activeBars = [];
            if (bucket.delivered > 0) {
              activeBars.push({
                type: 'delivered',
                count: bucket.delivered,
                fill: 'url(#chartDeliveredGrad)'
              });
            }
            if (bucket.inTransit > 0) {
              activeBars.push({
                type: 'inTransit',
                count: bucket.inTransit,
                fill: 'url(#chartInTransitGrad)'
              });
            }
            if (bucket.rto > 0) {
              activeBars.push({
                type: 'rto',
                count: bucket.rto,
                fill: 'url(#chartRtoGrad)'
              });
            }

            // Calculate height for each bar
            const calcHeight = (count) => {
              if (!count || count <= 0) return 0;
              const h = (count / maxOrderCount) * chartHeight;
              return Math.max(3, h);
            };

            // Width per bar: packed tightly with ZERO gap between bars in the same month/day
            // E.g. for 12 months (~71px bucket), if 2 bars (Green + Red), each is 16px wide, total = 32px touching side-by-side
            const numActive = Math.max(1, activeBars.length);
            const maxSlotGroup = Math.min(bucketWidth * 0.75, 54);
            const barWidth = Math.max(4, Math.min(22, Math.floor(maxSlotGroup / numActive)));
            const totalGroupWidth = barWidth * activeBars.length;
            const groupStartX = slotX + (bucketWidth - totalGroupWidth) / 2;

            const showLabel = shouldShowLabel(index);

            return (
              <g
                key={bucket.key || index}
                onMouseEnter={() => setHoveredIndex(index)}
                className="cursor-pointer"
              >
                {/* Column Hover Background Highlight */}
                {isHovered && (
                  <rect
                    x={slotX + 2}
                    y={marginTop}
                    width={bucketWidth - 4}
                    height={chartHeight}
                    fill="#f5f5f4"
                    fillOpacity="0.75"
                    rx="4"
                  />
                )}

                {/* If all 3 are 0 in this period, render a subtle baseline tick */}
                {activeBars.length === 0 && (
                  <line
                    x1={slotX + bucketWidth * 0.35}
                    y1={marginTop + chartHeight}
                    x2={slotX + bucketWidth * 0.65}
                    y2={marginTop + chartHeight}
                    stroke="#e7e5e4"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                )}

                {/* Render active bars touching each other with ZERO gap */}
                {activeBars.map((bar, barIdx) => {
                  const bHeight = calcHeight(bar.count);
                  const barX = groupStartX + barIdx * barWidth; // Exactly touching next bar: 0 gap!
                  const barY = marginTop + chartHeight - bHeight;

                  return (
                    <rect
                      key={`${bucket.key}-${bar.type}`}
                      x={barX}
                      y={barY}
                      width={barWidth}
                      height={bHeight}
                      fill={bar.fill}
                      rx={barWidth > 6 ? 1.5 : 0.5}
                      className="transition-all duration-150"
                    />
                  );
                })}

                {/* Transparent overlay for mouse hit target */}
                <rect
                  x={slotX}
                  y={marginTop}
                  width={bucketWidth}
                  height={chartHeight + marginBottom}
                  fill="transparent"
                />

                {/* X-axis Tick Label */}
                {showLabel && (
                  <text
                    x={slotX + bucketWidth / 2}
                    y={marginTop + chartHeight + 18}
                    textAnchor="middle"
                    className={`text-[10px] md:text-[11px] font-semibold transition-colors ${
                      isHovered ? 'fill-[#8c6239] font-bold' : 'fill-stone-500'
                    }`}
                  >
                    {bucket.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* 🪟 Interactive Hover Tooltip */}
        {hoveredBucket && (
          <div
            className="absolute pointer-events-none z-20 bg-stone-900/95 backdrop-blur-xs text-white rounded-lg shadow-lg px-3 py-2 text-xs transition-all border border-stone-800"
            style={{
              left: `${Math.min(
                85,
                Math.max(
                  15,
                  ((marginLeft + (hoveredIndex + 0.5) * bucketWidth) / svgWidth) * 100
                )
              )}%`,
              top: '12px',
              transform: 'translateX(-50%)'
            }}
          >
            <div className="font-bold text-stone-200 border-b border-stone-800 pb-1 mb-1.5 flex items-center justify-between gap-3">
              <span>{hoveredBucket.fullLabel}</span>
              <span className="font-mono text-[10px] text-stone-400">Total: {hoveredBucket.total}</span>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                  Delivered:
                </span>
                <span className="font-bold font-mono text-emerald-300">{hoveredBucket.delivered}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-blue-400 font-medium">
                  <span className="w-2 h-2 rounded-full bg-blue-500 inline-block"></span>
                  In Transit:
                </span>
                <span className="font-bold font-mono text-blue-300">{hoveredBucket.inTransit}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-rose-400 font-medium">
                  <span className="w-2 h-2 rounded-full bg-rose-500 inline-block"></span>
                  RTO:
                </span>
                <span className="font-bold font-mono text-rose-300">{hoveredBucket.rto}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 📌 Clean Single-Line Summary Footer */}
      <div className="mt-2 pt-3 border-t border-stone-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-stone-500 font-medium">
        <span>
          Showing logistics performance for{' '}
          <strong className="text-stone-800 font-semibold">{filterBadgeText}</strong>
        </span>
        <div className="flex items-center gap-3">
          <span>
            Total Fulfilled Orders:{' '}
            <strong className="text-stone-800 font-bold">{totals.total}</strong>
          </span>
          {totals.total > 0 && (
            <span className="text-emerald-700 bg-emerald-50 border border-emerald-200/60 rounded px-1.5 py-0.2 font-semibold">
              Success Rate: {Math.round((totals.delivered / totals.total) * 100)}%
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
