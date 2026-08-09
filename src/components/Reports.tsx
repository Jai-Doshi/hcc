import React, { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';

interface InventoryItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  minStock: number;
  price: number;
  barcode: string;
  imageUrl?: string;
  status: 'In Stock' | 'Low Stock' | 'Out of Stock';
  lastUpdated: string;
}

interface ReportsProps {
  items: InventoryItem[];
}

export const Reports: React.FC<ReportsProps> = ({ items }) => {
  const [timeframe, setTimeframe] = useState<'Weekly' | 'Monthly'>('Monthly');

  // Dynamically calculate stock valuation
  const totalValuation = items.reduce((acc, item) => acc + (item.price * item.quantity), 0);
  
  // Custom capacity level calculation (quantity / total capacity mockup)
  const maxCapacityMock = 500;
  const totalQty = items.reduce((acc, item) => acc + item.quantity, 0);
  const capacityPct = Math.min(Math.round((totalQty / maxCapacityMock) * 100), 100);

  // SVG Gauge calculations
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  // Make it a half circle / arc
  const arcCircumference = circumference * 0.75;
  const strokeDashoffset = arcCircumference - (capacityPct / 100) * arcCircumference;

  // Monthly spending mockup bars
  const spendingData = [
    { month: 'Jan', amount: 450, pct: 60 },
    { month: 'Feb', amount: 820, pct: 85, highlighted: true },
    { month: 'Mar', amount: 320, pct: 40 },
    { month: 'Apr', amount: 560, pct: 70 },
  ];

  return (
    <div className="scroll-view">
      
      {/* Top Header */}
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        marginBottom: '20px',
        marginTop: '10px'
      }}>
        <h2 style={{ fontSize: '22px', fontWeight: 800 }}>Reports</h2>
        <select 
          value={timeframe} 
          onChange={(e) => setTimeframe(e.target.value as 'Weekly' | 'Monthly')}
          style={{
            background: 'var(--glass-bg)',
            border: '1px solid var(--glass-border)',
            borderRadius: '10px',
            padding: '4px 10px',
            color: 'var(--text-primary)',
            fontSize: '13px',
            fontWeight: 600,
            outline: 'none',
            cursor: 'pointer'
          }}
        >
          <option value="Weekly">Weekly</option>
          <option value="Monthly">Monthly</option>
        </select>
      </div>

      {/* Valuation Gauge Card */}
      <div className="glass-panel" style={{ marginBottom: '24px', textAlign: 'center', padding: '24px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Total Stock Value
          </span>
          <span style={{ 
            fontSize: '11px', 
            padding: '2px 8px', 
            borderRadius: '8px', 
            background: 'var(--status-success-bg)', 
            color: 'var(--status-success)',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '2px'
          }}>
            <ArrowUpRight size={10} /> +12.4%
          </span>
        </div>

        {/* Circular Arc SVG Gauge */}
        <div style={{ position: 'relative', height: '140px', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <svg width="180" height="150" style={{ transform: 'rotate(-225deg)' }}>
            {/* Background Circle */}
            <circle
              cx="90"
              cy="75"
              r={radius}
              stroke="var(--input-bg)"
              strokeWidth="14"
              fill="transparent"
              strokeDasharray={arcCircumference}
              strokeDashoffset="0"
              strokeLinecap="round"
            />
            {/* Progress Arc */}
            <circle
              cx="90"
              cy="75"
              r={radius}
              stroke="url(#gaugeGradient)"
              strokeWidth="14"
              fill="transparent"
              strokeDasharray={arcCircumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              style={{ transition: 'stroke-dashoffset 0.8s ease-out' }}
            />
            {/* Gradient definition */}
            <defs>
              <linearGradient id="gaugeGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#00cfe8" />
                <stop offset="100%" stopColor="var(--primary-accent)" />
              </linearGradient>
            </defs>
          </svg>

          {/* Core Gauge Text overlay */}
          <div style={{ position: 'absolute', top: '40px', textAlign: 'center' }}>
            <h1 style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ fontSize: '18px', fontWeight: 600, marginRight: '1px' }}>$</span>
              {totalValuation.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </h1>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500, display: 'block', marginTop: '2px' }}>
              {capacityPct}% Capacity ({totalQty} / {maxCapacityMock} Units)
            </span>
          </div>
        </div>
      </div>

      {/* Spending Analysis Chart Card */}
      <div className="glass-panel" style={{ padding: '20px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Your Spending</h3>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Comparison of supply costs</span>
          </div>
          <div style={{ display: 'flex', gap: '14px', fontSize: '12px', fontWeight: 500 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--primary-accent)' }} />
              This Period
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--input-bg)' }} />
              Last Period
            </div>
          </div>
        </div>

        {/* Visual Chart Bars Column */}
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'flex-end', 
          height: '180px',
          padding: '0 10px',
          position: 'relative'
        }}>
          {spendingData.map((bar, i) => (
            <div 
              key={i} 
              style={{ 
                display: 'flex', 
                flexDirection: 'column', 
                alignItems: 'center', 
                width: '18%', 
                height: '100%',
                justifyContent: 'flex-end',
                position: 'relative'
              }}
            >
              {/* Highlight Tooltip Bubble */}
              {bar.highlighted && (
                <div style={{
                  position: 'absolute',
                  top: `calc(${100 - bar.pct}% - 34px)`,
                  background: 'var(--text-primary)',
                  color: 'var(--bg-main)',
                  fontSize: '9px',
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: '6px',
                  boxShadow: 'var(--glass-shadow)',
                  whiteSpace: 'nowrap',
                  zIndex: 10
                }}>
                  {bar.pct}%
                  {/* Small arrow */}
                  <div style={{
                    position: 'absolute',
                    bottom: '-4px',
                    left: '50%',
                    transform: 'translateX(-50%) rotate(45deg)',
                    width: '6px',
                    height: '6px',
                    background: 'var(--text-primary)'
                  }} />
                </div>
              )}

              {/* Bar Stack */}
              <div style={{
                width: '100%',
                height: `${bar.pct}%`,
                background: bar.highlighted ? 'var(--primary-gradient)' : 'var(--input-bg)',
                borderRadius: '8px',
                border: '1px solid var(--glass-border)',
                transition: 'height 1s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
                boxShadow: bar.highlighted ? 'var(--accent-glow)' : 'none',
                cursor: 'pointer'
              }} />

              {/* Bar Label */}
              <span style={{ 
                fontSize: '11px', 
                color: bar.highlighted ? 'var(--text-primary)' : 'var(--text-muted)', 
                fontWeight: bar.highlighted ? 700 : 500, 
                marginTop: '8px' 
              }}>
                {bar.month}
              </span>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};
