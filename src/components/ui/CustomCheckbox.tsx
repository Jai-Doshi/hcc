import React from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';

interface CustomCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: React.ReactNode;
  description?: string;
  disabled?: boolean;
  className?: string;
  variant?: 'standard' | 'card';
  id?: string;
}

export const CustomCheckbox: React.FC<CustomCheckboxProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className = '',
  variant = 'standard',
  id
}) => {
  const handleClick = () => {
    if (!disabled) {
      onChange(!checked);
    }
  };

  if (variant === 'card') {
    return (
      <motion.div
        whileHover={disabled ? {} : { scale: 1.01, translateY: -1 }}
        whileTap={disabled ? {} : { scale: 0.99 }}
        onClick={handleClick}
        className={`custom-checkbox-card ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''} ${className}`}
        id={id}
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '12px',
          padding: '12px 16px',
          borderRadius: '12px',
          background: checked ? 'rgba(99, 102, 241, 0.08)' : 'rgba(255, 255, 255, 0.02)',
          border: checked ? '1px solid rgba(99, 102, 241, 0.4)' : '1px solid var(--glass-border)',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.6 : 1,
          transition: 'border-color 0.2s, background 0.2s'
        }}
      >
        <div style={{
          width: '18px',
          height: '18px',
          borderRadius: '4px',
          border: checked ? '1.5px solid #6366f1' : '1.5px solid var(--text-muted)',
          background: checked ? '#6366f1' : 'transparent',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          marginTop: '2px',
          transition: 'background-color 0.2s, border-color 0.2s'
        }}>
          <motion.div
            initial={false}
            animate={{ scale: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <Check size={12} color="white" style={{ strokeWidth: 3 }} />
          </motion.div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {label && <span style={{ fontSize: '0.9rem', fontWeight: 600, color: checked ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{label}</span>}
          {description && <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{description}</span>}
        </div>
      </motion.div>
    );
  }

  return (
    <label
      onClick={handleClick}
      className={`custom-checkbox-container ${disabled ? 'disabled' : ''} ${className}`}
      id={id}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '10px',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        userSelect: 'none'
      }}
    >
      <div style={{
        width: '18px',
        height: '18px',
        borderRadius: '4px',
        border: checked ? '1.5px solid #6366f1' : '1.5px solid var(--text-muted)',
        background: checked ? '#6366f1' : 'transparent',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        transition: 'background-color 0.2s, border-color 0.2s'
      }}>
        <motion.div
          initial={false}
          animate={{ scale: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 25 }}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <Check size={12} color="white" style={{ strokeWidth: 3 }} />
        </motion.div>
      </div>

      {(label || description) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {label && <span style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-primary)' }}>{label}</span>}
          {description && <span style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>{description}</span>}
        </div>
      )}
    </label>
  );
};
