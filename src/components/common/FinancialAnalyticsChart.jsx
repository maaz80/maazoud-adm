import React, { useState, useMemo } from 'react';
import { FiDollarSign } from 'react-icons/fi';
import {
  getOrderStatus,
  isRtoOrder,
  calculateOrderProfit,
  isOrderInDateRange,
  isCampaignInDateRange,
  getDateRangeBounds
} from '../../utils/helpers';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_FULL_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const formatINR = (val) => {
  const num = Math.round(Number(val) || 0);
  return '₹' + num.toLocaleString('en-IN');
};

const formatCompactINR = (val) => {
  if (val >= 10000000) return `₹${(val / 10000000).toFixed(1).replace('.0', '')}Cr`;
  if (val >= 100000) return `₹${(val / 100000).toFixed(1).replace('.0', '')}L`;
  if (val >= 1000) return `₹${(val / 1000).toFixed(1).replace('.0', '')}k`;
  return `₹${val}`;
};

export default function FinancialAnalyticsChart({
  orders = [],
  products = [],
  adCampaigns = [],
  financialSummary = null,
  dashboardDateFilter = 'all',
  dashboardCustomStart = '',
  dashboardCustomEnd = ''
}) {
  const [hoveredIndex, setHoveredIndex] = useState(null);

  // 1. Available years and default to the latest year with financial data
  const { availableYears, defaultYear } = useMemo(() => {
    const allYearsSet = new Set();
    const dataYearsSet = new Set();

    (orders || []).forEach(o => {
      const dateStr = o.created_at || o.order_date || o.date;
      if (!dateStr) return;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return;

      const yr = d.getFullYear();
      allYearsSet.add(yr);
      const status = getOrderStatus(o);
      if (status === 'Delivered' || isRtoOrder(o) || status === 'RTO') {
        dataYearsSet.add(yr);
      }
    });

    (adCampaigns || []).forEach(c => {
      const dateStr = c.ad_date || c.date || c.created_at;
      if (!dateStr) return;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return;

      const yr = d.getFullYear();
      allYearsSet.add(yr);
      if ((Number(c.spend) || 0) > 0) {
        dataYearsSet.add(yr);
      }
    });

    if (allYearsSet.size === 0) {
      allYearsSet.add(new Date().getFullYear());
    }

    const sortedAll = Array.from(allYearsSet).sort((a, b) => b - a);
    const sortedData = Array.from(dataYearsSet).sort((a, b) => b - a);

    return {
      availableYears: sortedAll,
      defaultYear: sortedData[0] ?? sortedAll[0]
    };
  }, [orders, adCampaigns]);

  const [selectedYear, setSelectedYear] = useState(null);
  const activeYear =
    selectedYear !== null && availableYears.includes(selectedYear)
      ? selectedYear
      : defaultYear;

  // ZipyPost charges map for actual RTO billed loss
  const zipyCharges = useMemo(() => {
    return financialSummary?.zipypost?.rto_charges_by_awb || {};
  }, [financialSummary]);

  // Helper to extract order RTO loss
  const getOrderRtoCost = (order) => {
    const awb = String(order.shipment_details?.zipypost_awb || order.zipypost_awb || '').trim().toUpperCase();
    const ledgerNet = awb && zipyCharges[awb] ? Number(zipyCharges[awb].net_charge || 0) : null;
    if (ledgerNet !== null && ledgerNet !== undefined && !isNaN(ledgerNet)) {
      return ledgerNet;
    }
    const profitInfo = calculateOrderProfit(order, products);
    if (profitInfo.hasDeliveryCost && profitInfo.deliveryCost > 0) {
      return profitInfo.deliveryCost;
    }
    return Number(order.shiprocket_charge) || 40;
  };

  // 2. Generate Buckets & Financial Data
  const { buckets, viewTitle, filterBadgeText, totals } = useMemo(() => {
    const isFiltered = Boolean(dashboardDateFilter && dashboardDateFilter !== 'all');

    // Case A: Default view (All Time) -> Display all 12 months of active year
    if (!isFiltered) {
      const monthBuckets = MONTH_NAMES.map((name, i) => ({
        key: `fin-month-${i}`,
        label: name,
        fullLabel: `${MONTH_FULL_NAMES[i]} ${activeYear}`,
        earnings: 0,
        rtoLoss: 0,
        adsLoss: 0,
        total: 0
      }));

      const totalsAcc = { earnings: 0, rtoLoss: 0, adsLoss: 0 };

      // Process orders for active year
      (orders || []).forEach(order => {
        const dateStr = order.created_at || order.order_date || order.date;
        if (!dateStr) return;
        const d = new Date(dateStr);
        if (isNaN(d.getTime()) || d.getFullYear() !== activeYear) return;

        const monthIdx = d.getMonth();
        const status = getOrderStatus(order);
        const isRto = isRtoOrder(order) || status === 'RTO';

        if (status === 'Delivered') {
          const amt = parseFloat(order.total_amount) || 0;
          monthBuckets[monthIdx].earnings += amt;
          totalsAcc.earnings += amt;
        } else if (isRto) {
          const loss = getOrderRtoCost(order);
          monthBuckets[monthIdx].rtoLoss += loss;
          totalsAcc.rtoLoss += loss;
        }
      });

      // Process ad campaigns for active year
      (adCampaigns || []).forEach(camp => {
        const dateStr = camp.ad_date || camp.date || camp.created_at;
        if (!dateStr) return;
        const d = new Date(dateStr);
        if (isNaN(d.getTime()) || d.getFullYear() !== activeYear) return;

        const monthIdx = d.getMonth();
        const spend = Number(camp.spend) || 0;
        monthBuckets[monthIdx].adsLoss += spend;
        totalsAcc.adsLoss += spend;
      });

      return {
        buckets: monthBuckets,
        viewTitle: `Financial Overview (${activeYear})`,
        filterBadgeText: `All 12 Months • ${activeYear}`,
        totals: totalsAcc
      };
    }

    // Case B: Filtered by Top Dashboard Filter
    const filteredOrders = (orders || []).filter(order =>
      isOrderInDateRange(order, dashboardDateFilter, dashboardCustomStart, dashboardCustomEnd)
    );

    const filteredCampaigns = (adCampaigns || []).filter(camp =>
      isCampaignInDateRange(camp, dashboardDateFilter, dashboardCustomStart, dashboardCustomEnd)
    );

    const bounds = getDateRangeBounds(dashboardDateFilter, dashboardCustomStart, dashboardCustomEnd);
    let startDate = bounds?.start ? new Date(bounds.start) : null;
    let endDate = bounds?.end ? new Date(bounds.end) : null;

    if (!startDate || !endDate) {
      const monthBuckets = MONTH_NAMES.map((name, i) => ({
        key: `fin-month-${i}`,
        label: name,
        fullLabel: `${MONTH_FULL_NAMES[i]} ${activeYear}`,
        earnings: 0,
        rtoLoss: 0,
        adsLoss: 0
      }));
      return {
        buckets: monthBuckets,
        viewTitle: `Filtered View`,
        filterBadgeText: `Filtered`,
        totals: { earnings: 0, rtoLoss: 0, adsLoss: 0 }
      };
    }

    const diffDays = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
    const totalsAcc = { earnings: 0, rtoLoss: 0, adsLoss: 0 };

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
          earnings: 0,
          rtoLoss: 0,
          adsLoss: 0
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
        if (!bucket) return;

        const status = getOrderStatus(order);
        const isRto = isRtoOrder(order) || status === 'RTO';

        if (status === 'Delivered') {
          const amt = parseFloat(order.total_amount) || 0;
          bucket.earnings += amt;
          totalsAcc.earnings += amt;
        } else if (isRto) {
          const loss = getOrderRtoCost(order);
          bucket.rtoLoss += loss;
          totalsAcc.rtoLoss += loss;
        }
      });

      filteredCampaigns.forEach(camp => {
        const dateStr = camp.ad_date || camp.date || camp.created_at;
        if (!dateStr) return;
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return;

        const key = `${d.getFullYear()}-${d.getMonth()}`;
        const bucket = monthMap.get(key);
        if (!bucket) return;

        const spend = Number(camp.spend) || 0;
        bucket.adsLoss += spend;
        totalsAcc.adsLoss += spend;
      });

      return {
        buckets: Array.from(monthMap.values()),
        viewTitle: `Monthly Financials (${badgeLabel})`,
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
        earnings: 0,
        rtoLoss: 0,
        adsLoss: 0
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
      if (!bucket) return;

      const status = getOrderStatus(order);
      const isRto = isRtoOrder(order) || status === 'RTO';

      if (status === 'Delivered') {
        const amt = parseFloat(order.total_amount) || 0;
        bucket.earnings += amt;
        totalsAcc.earnings += amt;
      } else if (isRto) {
        const loss = getOrderRtoCost(order);
        bucket.rtoLoss += loss;
        totalsAcc.rtoLoss += loss;
      }
    });

    filteredCampaigns.forEach(camp => {
      const dateStr = camp.ad_date || camp.date || camp.created_at;
      if (!dateStr) return;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return;

      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const key = `${y}-${m}-${day}`;
      const bucket = dayMap.get(key);
      if (!bucket) return;

      const spend = Number(camp.spend) || 0;
      bucket.adsLoss += spend;
      totalsAcc.adsLoss += spend;
    });

    return {
      buckets: Array.from(dayMap.values()),
      viewTitle: `Daily Financials (${badgeLabel})`,
      filterBadgeText: badgeLabel,
      totals: totalsAcc
    };
  }, [orders, products, adCampaigns, dashboardDateFilter, dashboardCustomStart, dashboardCustomEnd, activeYear, zipyCharges]);

  // 3. SVG Dimensions & Calculations
  const numBuckets = buckets.length;
  const svgWidth = 920;
  const svgHeight = 270;
  const marginTop = 30;
  const marginBottom = 38;
  const marginLeft = 48; // slightly wider for currency labels
  const marginRight = 20;

  const chartWidth = svgWidth - marginLeft - marginRight;
  const chartHeight = svgHeight - marginTop - marginBottom;

  // Maximum amount for Y scale
  const maxFinAmount = useMemo(() => {
    let m = 0;
    buckets.forEach(b => {
      if (b.earnings > m) m = b.earnings;
      if (b.rtoLoss > m) m = b.rtoLoss;
      if (b.adsLoss > m) m = b.adsLoss;
    });
    if (m <= 1000) return 2000;
    if (m <= 5000) return 6000;
    if (m <= 10000) return 12000;
    if (m <= 25000) return 30000;
    if (m <= 50000) return 60000;
    if (m <= 100000) return 120000;
    return Math.ceil(m / 20000) * 20000;
  }, [buckets]);

  const yTicks = [
    0,
    Math.round(maxFinAmount * 0.25),
    Math.round(maxFinAmount * 0.5),
    Math.round(maxFinAmount * 0.75),
    maxFinAmount
  ];

  const bucketWidth = chartWidth / Math.max(1, numBuckets);

  const shouldShowLabel = (index) => {
    if (numBuckets <= 14) return true;
    if (numBuckets <= 22) return index % 2 === 0;
    if (numBuckets <= 32) return index % 3 === 0 || index === numBuckets - 1;
    return index % 5 === 0 || index === numBuckets - 1;
  };

  const hoveredBucket = hoveredIndex !== null && buckets[hoveredIndex] ? buckets[hoveredIndex] : null;
  const netInHand = totals.earnings - (totals.rtoLoss + totals.adsLoss);

  return (
    <div className="bg-white border border-stone-200/90 rounded-xl shadow-xs p-4 sm:p-5 md:p-6 transition-all w-full">
      {/* 🏷️ Box Header: Title, Active Filter Badge, and Clear Legend */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-stone-100">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200/70 flex items-center justify-center text-emerald-700 shrink-0">
            <FiDollarSign size={16} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm md:text-base font-bold text-stone-900 tracking-tight">
                Financial Performance (Cashflow)
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200/60">
                {filterBadgeText}
              </span>
            </div>
            <p className="text-[11px] md:text-xs text-stone-500 font-medium mt-0.5">
              {viewTitle} &bull; Earnings, RTO Loss & Ads Spend
            </p>
          </div>
        </div>

        {/* Legend with Amounts */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 text-xs font-semibold">
          {/* Earnings Legend */}
          <div className="flex items-center gap-1.5 text-stone-700" title="Delivered Revenue Earnings">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block shadow-2xs"></span>
            <span>Earnings:</span>
            <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200/60 text-[11px]">
              {formatCompactINR(totals.earnings)}
            </span>
          </div>

          {/* RTO Loss Legend */}
          <div className="flex items-center gap-1.5 text-stone-700" title="RTO Courier / Shipping Loss">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block shadow-2xs"></span>
            <span>RTO Loss:</span>
            <span className="font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200/60 text-[11px]">
              {formatCompactINR(totals.rtoLoss)}
            </span>
          </div>

          {/* Ads Loss Legend */}
          <div className="flex items-center gap-1.5 text-stone-700" title="Meta / Google Ads Spend">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block shadow-2xs"></span>
            <span>Ads Loss:</span>
            <span className="font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200/60 text-[11px]">
              {formatCompactINR(totals.adsLoss)}
            </span>
          </div>

          {/* Optional Year Selector */}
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
            {/* Earnings Gradient (Green) */}
            <linearGradient id="finEarningsGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0.85" />
            </linearGradient>

            {/* RTO Loss Gradient (Red) */}
            <linearGradient id="finRtoLossGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ef4444" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#dc2626" stopOpacity="0.85" />
            </linearGradient>

            {/* Ads Loss Gradient (Amber/Orange) */}
            <linearGradient id="finAdsLossGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#d97706" stopOpacity="0.85" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines & Y-axis Labels */}
          {yTicks.map((val, idx) => {
            const y = marginTop + chartHeight - (val / maxFinAmount) * chartHeight;
            return (
              <g key={`fin-ytick-${idx}`}>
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
                  {formatCompactINR(val)}
                </text>
              </g>
            );
          })}

          {/* Columns & Touching Bars (0 GAP between same-period bars) */}
          {buckets.map((bucket, index) => {
            const slotX = marginLeft + index * bucketWidth;
            const isHovered = hoveredIndex === index;

            // Collect active financial bars for this bucket
            const activeBars = [];
            if (bucket.earnings > 0) {
              activeBars.push({
                type: 'earnings',
                amount: bucket.earnings,
                fill: 'url(#finEarningsGrad)'
              });
            }
            if (bucket.rtoLoss > 0) {
              activeBars.push({
                type: 'rtoLoss',
                amount: bucket.rtoLoss,
                fill: 'url(#finRtoLossGrad)'
              });
            }
            if (bucket.adsLoss > 0) {
              activeBars.push({
                type: 'adsLoss',
                amount: bucket.adsLoss,
                fill: 'url(#finAdsLossGrad)'
              });
            }

            const calcHeight = (amt) => {
              if (!amt || amt <= 0) return 0;
              const h = (amt / maxFinAmount) * chartHeight;
              return Math.max(3, h);
            };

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
                  const bHeight = calcHeight(bar.amount);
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
              <span className={`font-mono text-[10px] ${
                hoveredBucket.earnings - (hoveredBucket.rtoLoss + hoveredBucket.adsLoss) >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}>
                Net: {formatINR(hoveredBucket.earnings - (hoveredBucket.rtoLoss + hoveredBucket.adsLoss))}
              </span>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                  Earnings:
                </span>
                <span className="font-bold font-mono text-emerald-300">{formatINR(hoveredBucket.earnings)}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-rose-400 font-medium">
                  <span className="w-2 h-2 rounded-full bg-rose-500 inline-block"></span>
                  RTO Loss:
                </span>
                <span className="font-bold font-mono text-rose-300">{formatINR(hoveredBucket.rtoLoss)}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-amber-400 font-medium">
                  <span className="w-2 h-2 rounded-full bg-amber-500 inline-block"></span>
                  Ads Loss:
                </span>
                <span className="font-bold font-mono text-amber-300">{formatINR(hoveredBucket.adsLoss)}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 📌 Clean Single-Line Summary Footer */}
      <div className="mt-2 pt-3 border-t border-stone-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-stone-500 font-medium">
        <span>
          Net In Hand for{' '}
          <strong className="text-stone-800 font-semibold">{filterBadgeText}</strong>
        </span>
        <div className="flex items-center gap-2">
          <span>Net:</span>
          <strong className={`font-bold font-mono px-1.5 py-0.2 rounded border ${
            netInHand >= 0
              ? 'text-emerald-700 bg-emerald-50 border-emerald-200/60'
              : 'text-rose-700 bg-rose-50 border-rose-200/60'
          }`}>
            {netInHand >= 0 ? '+' : ''}{formatINR(netInHand)}
          </strong>
        </div>
      </div>
    </div>
  );
}
