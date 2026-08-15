import React from 'react';
import { GlassCard } from './GlassCard';
import { CheckCircle2, AlertTriangle, Info, XCircle } from 'lucide-react';

interface AlertConfirmModalProps {
  isOpen: boolean;
  type: 'info' | 'success' | 'error' | 'confirm';
  title: string;
  message: string;
  onConfirm?: () => void;
  onCancel?: () => void;
  onClose: () => void;
}

export const AlertConfirmModal: React.FC<AlertConfirmModalProps> = ({
  isOpen,
  type,
  title,
  message,
  onConfirm,
  onCancel,
  onClose
}) => {
  if (!isOpen) return null;

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle2 size={40} style={{ color: '#4ade80' }} />;
      case 'error':
        return <XCircle size={40} style={{ color: '#f87171' }} />;
      case 'confirm':
        return <AlertTriangle size={40} style={{ color: '#fbbf24' }} />;
      default:
        return <Info size={40} style={{ color: '#60a5fa' }} />;
    }
  };

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999,
      padding: '20px',
      background: 'rgba(0, 0, 0, 0.5)',
      backdropFilter: 'blur(4px)'
    }}>
      <GlassCard style={{ width: '400px', padding: '24px', textAlign: 'center', border: '1px solid rgba(255,255,255,0.1)' }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
          {getIcon()}
        </div>
        <h3 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '8px', color: 'var(--text-primary)' }}>{title}</h3>
        <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '24px', lineHeight: '1.5' }}>{message}</p>
        
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
          {type === 'confirm' ? (
            <>
              <button
                onClick={() => { onCancel ? onCancel() : onClose(); }}
                className="glass-button glass-button-secondary"
                style={{ flex: 1, padding: '8px 16px', justifyContent: 'center', fontSize: '0.85rem' }}
              >
                Cancel
              </button>
              <button
                onClick={() => { onConfirm && onConfirm(); onClose(); }}
                className="glass-button"
                style={{ flex: 1, padding: '8px 16px', justifyContent: 'center', fontSize: '0.85rem', background: 'rgb(var(--primary))' }}
              >
                Confirm
              </button>
            </>
          ) : (
            <button
              onClick={onClose}
              className="glass-button"
              style={{ padding: '8px 32px', minWidth: '120px', justifyContent: 'center', fontSize: '0.85rem' }}
            >
              OK
            </button>
          )}
        </div>
      </GlassCard>
    </div>
  );
};
