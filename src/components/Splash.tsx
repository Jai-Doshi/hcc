import React from 'react';
import { ArrowRight } from 'lucide-react';

interface SplashProps {
  onGetStarted: () => void;
  onNavigateToRegister: () => void;
}

export const Splash: React.FC<SplashProps> = ({ onGetStarted, onNavigateToRegister }) => {
  return (
    <div className="scroll-view" style={{ 
      display: 'flex', 
      flexDirection: 'column', 
      justifyContent: 'space-between', 
      height: '100%', 
      paddingBottom: '30px',
      position: 'relative'
    }}>
      {/* Decorative Floating Circles for Glassmorphism Background Reflection */}
      <div style={{
        position: 'absolute',
        top: '10%',
        left: '-10%',
        width: '180px',
        height: '180px',
        borderRadius: '50%',
        background: 'linear-gradient(45deg, var(--primary-accent), #ff9900)',
        opacity: 0.15,
        filter: 'blur(30px)',
        zIndex: 0
      }} />
      <div style={{
        position: 'absolute',
        bottom: '25%',
        right: '-10%',
        width: '220px',
        height: '220px',
        borderRadius: '50%',
        background: 'linear-gradient(45deg, #00cfe8, var(--primary-accent))',
        opacity: 0.15,
        filter: 'blur(40px)',
        zIndex: 0
      }} />

      {/* Top Section: Visual Branding */}
      <div style={{ 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center', 
        marginTop: '60px',
        zIndex: 1 
      }}>
        {/* Animated Brand Logo */}
        <img 
          src="/logo.png" 
          alt="Gostock Logo" 
          style={{
            width: '100px',
            height: '100px',
            borderRadius: '28px',
            boxShadow: 'var(--accent-glow)',
            marginBottom: '32px',
            animation: 'pulse 3s infinite ease-in-out',
            objectFit: 'cover'
          }} 
        />
        
        {/* Brand Name */}
        <h2 style={{ 
          fontSize: '28px', 
          fontWeight: 800, 
          letterSpacing: '-0.03em',
          textTransform: 'uppercase',
          color: 'var(--text-primary)'
        }}>
          Gostock
        </h2>
        <span style={{ 
          fontSize: '11px', 
          letterSpacing: '0.25em', 
          fontWeight: 600,
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          marginTop: '4px'
        }}>
          Kitchen Inventory
        </span>
      </div>

      {/* Middle Glass Card Onboarding */}
      <div className="glass-panel" style={{ 
        margin: '20px 0', 
        textAlign: 'center',
        padding: '30px 24px',
        zIndex: 1,
        borderWidth: '1px'
      }}>
        <h1 style={{ 
          fontSize: '28px', 
          lineHeight: '1.25', 
          marginBottom: '14px',
          fontFamily: 'var(--font-heading)',
          fontWeight: 700
        }}>
          Streamline Stock Tracking And Control
        </h1>
        <p style={{ 
          fontSize: '14px', 
          lineHeight: '1.6', 
          color: 'var(--text-secondary)'
        }}>
          Real-time analytics, stock alerts, and barcode scanning for modern kitchen and business storage management.
        </p>
      </div>

      {/* Bottom CTA Block */}
      <div style={{ 
        display: 'flex', 
        flexDirection: 'column', 
        gap: '16px',
        zIndex: 1 
      }}>
        <button 
          className="btn-primary" 
          onClick={onGetStarted}
          style={{ width: '100%' }}
        >
          <span>Get Started</span>
          <ArrowRight size={18} />
        </button>

        <div style={{ 
          textAlign: 'center', 
          fontSize: '13px', 
          color: 'var(--text-secondary)' 
        }}>
          Don't Have An Account?{' '}
          <span 
            onClick={onNavigateToRegister} 
            style={{ 
              color: 'var(--primary-accent)', 
              fontWeight: 600, 
              cursor: 'pointer',
              textDecoration: 'underline'
            }}
          >
            Register Now
          </span>
        </div>
      </div>
    </div>
  );
};
