import React from 'react';
import { ShieldAlert, AlertTriangle, CheckCircle, Package } from 'lucide-react';

interface InventoryItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  minStock: number;
  barcode: string;
  imageUrl?: string;
  status: 'In Stock' | 'Low Stock' | 'Out of Stock';
  lastUpdated: string;
}

interface ReportsProps {
  items: InventoryItem[];
}

export const Reports: React.FC<ReportsProps> = ({ items }) => {
  const totalQty = items.reduce((acc, item) => acc + item.quantity, 0);
  const maxCapacityMock = 1000;
  const capacityPct = Math.min(Math.round((totalQty / maxCapacityMock) * 100), 100);

  // SVG Gauge calculations
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const arcCircumference = circumference * 0.75;
  const strokeDashoffset = arcCircumference - (capacityPct / 100) * arcCircumference;

  // Status counts
  const inStockCount = items.filter(i => i.status === 'In Stock').length;
  const lowStockCount = items.filter(i => i.status === 'Low Stock').length;
  const outOfStockCount = items.filter(i => i.status === 'Out of Stock').length;

  const lowStockItems = items.filter(i => i.status === 'Low Stock' || i.status === 'Out of Stock');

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
      </div>

      {/* Valuation Gauge Card */}
      <div className="glass-panel" style={{ marginBottom: '24px', textAlign: 'center', padding: '24px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Total Stock Quantity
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
            <h1 style={{ fontSize: '28px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
              {totalQty.toLocaleString()}
            </h1>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500, display: 'block', marginTop: '4px' }}>
              {capacityPct}% Capacity ({totalQty} / {maxCapacityMock} Units)
            </span>
          </div>
        </div>
      </div>

      {/* Stock Status Breakdown Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '24px' }}>
        <div className="glass-panel" style={{ padding: '12px', textAlign: 'center' }}>
          <CheckCircle size={20} color="var(--status-success)" style={{ marginBottom: '6px' }} />
          <div style={{ fontSize: '18px', fontWeight: 800 }}>{inStockCount}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>In Stock</div>
        </div>
        <div className="glass-panel" style={{ padding: '12px', textAlign: 'center' }}>
          <AlertTriangle size={20} color="var(--status-warning)" style={{ marginBottom: '6px' }} />
          <div style={{ fontSize: '18px', fontWeight: 800 }}>{lowStockCount}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Low Stock</div>
        </div>
        <div className="glass-panel" style={{ padding: '12px', textAlign: 'center' }}>
          <ShieldAlert size={20} color="var(--status-danger)" style={{ marginBottom: '6px' }} />
          <div style={{ fontSize: '18px', fontWeight: 800 }}>{outOfStockCount}</div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Out of Stock</div>
        </div>
      </div>

      {/* Low Stock Alerts list */}
      <div className="glass-panel" style={{ padding: '16px' }}>
        <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <AlertTriangle size={16} color="var(--status-warning)" />
          Attention Required ({lowStockItems.length})
        </h3>
        
        {lowStockItems.length === 0 ? (
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', textAlign: 'center', padding: '10px 0' }}>
            All stocks are healthy!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {lowStockItems.map(item => (
              <div key={item.id} style={{ 
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                background: 'var(--input-bg)', padding: '10px 12px', borderRadius: '12px',
                border: '1px solid var(--glass-border)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Package size={14} color="var(--text-muted)" />
                  <span style={{ fontSize: '13px', fontWeight: 600 }}>{item.name}</span>
                </div>
                <span style={{ 
                  fontSize: '11px', fontWeight: 700, padding: '2px 6px', borderRadius: '6px',
                  background: item.status === 'Out of Stock' ? 'rgba(234, 84, 85, 0.15)' : 'rgba(255, 159, 67, 0.15)',
                  color: item.status === 'Out of Stock' ? 'var(--status-danger)' : 'var(--status-warning)'
                }}>
                  {item.quantity} left
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
};
