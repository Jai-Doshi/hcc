import React, { useState, useEffect } from 'react';
import { Scan, Volume2, VolumeX, RefreshCw, Sparkles, CheckCircle } from 'lucide-react';
import type { KitchenInventoryItem } from '../lib/supabase';

interface ScannerProps {
  items: KitchenInventoryItem[];
  onIncrementItemStock: (itemId: string) => void;
  onNavigateToTab: (tab: string) => void;
}

export const Scanner: React.FC<ScannerProps> = ({ items, onIncrementItemStock, onNavigateToTab }) => {
  type ScanResult = { itemId: string; itemFound: KitchenInventoryItem | null; message: string };
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [scanning, setScanning] = useState(true);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);

  // HTML5 Web Audio Beep Simulator
  const playBeep = () => {
    if (!soundEnabled) return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(1000, audioCtx.currentTime); // 1000Hz frequency
      gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime); // Low volume
      
      oscillator.start();
      oscillator.stop(audioCtx.currentTime + 0.12); // Beep duration 120ms
    } catch (e) {
      console.warn("AudioContext block:", e);
    }
  };

  const simulateScan = () => {
    if (!scanning) return;
    setScanning(false);
    playBeep();

    // Select a random item to simulate scanning, or simulate a brand new barcode
    const rand = Math.random();
    if (rand < 0.8 && items.length > 0) {
      // Simulate scanning an existing inventory item by ID
      const randomItem = items[Math.floor(Math.random() * items.length)];
      onIncrementItemStock(randomItem.id);
      setScanResult({
        itemId: randomItem.id,
        itemFound: randomItem,
        message: `Stock matched! Incremented ${randomItem.name} (+1 ${randomItem.unit}).`
      });
    } else {
      // Unknown item
      setScanResult({
        itemId: 'unknown',
        itemFound: null,
        message: "Unknown item. Please add it to the inventory first."
      });
    }
  };

  const resetScanner = () => {
    setScanResult(null);
    setScanning(true);
  };

  useEffect(() => {
    // Automatically trigger a mockup scan simulation after 3 seconds for demo purposes
    const timer = setTimeout(() => {
      if (scanning && !scanResult) {
        simulateScan();
      }
    }, 4500);

    return () => clearTimeout(timer);
  }, [scanning, scanResult]);

  return (
    <div className="scroll-view" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      
      {/* Header */}
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        marginBottom: '20px',
        marginTop: '10px'
      }}>
        <h2 style={{ fontSize: '22px', fontWeight: 800 }}>Barcode Scanner</h2>
        <button 
          onClick={() => setSoundEnabled(!soundEnabled)}
          className="btn-icon"
          style={{ width: '38px', height: '38px' }}
        >
          {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </button>
      </div>

      {/* Main Scanner Visual Overlay Container */}
      <div className="glass-panel" style={{ 
        flex: 1, 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center', 
        justifyContent: 'center',
        padding: '30px 20px',
        position: 'relative',
        overflow: 'hidden',
        minHeight: '280px',
        maxHeight: '400px',
        borderRadius: '28px',
        marginBottom: '20px'
      }}>
        {scanning ? (
          <>
            {/* Animated Laser Scanning Line */}
            <div className="animated-scan-line" />
            
            {/* Corner brackets simulating camera focus */}
            <div style={{
              width: '180px',
              height: '180px',
              border: '2px dashed rgba(255, 255, 255, 0.4)',
              borderRadius: '24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative'
            }}>
              <Scan size={48} color="var(--primary-accent)" style={{ opacity: 0.8 }} />
            </div>

            <p style={{ 
              fontSize: '13px', 
              color: 'var(--text-secondary)', 
              marginTop: '24px',
              fontWeight: 500,
              textAlign: 'center'
            }}>
              Align barcode within the viewfinder.
            </p>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
              Simulating active camera feed...
            </span>
          </>
        ) : (
          <div style={{ textAlign: 'center', width: '100%', animation: 'fadeIn 0.3s ease-out' }}>
            <div style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: 'var(--status-success-bg)',
              color: 'var(--status-success)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px auto'
            }}>
              <CheckCircle size={32} />
            </div>

            <h3 style={{ fontSize: '18px', fontWeight: 800, marginBottom: '6px' }}>
              Scan Successful
            </h3>
            
            <div className="glass-card-inset" style={{ 
              padding: '16px', 
              margin: '16px 0',
              textAlign: 'left'
            }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
                Barcode ID
              </div>
              <div style={{ fontSize: '16px', fontWeight: 700, fontFamily: 'monospace', margin: '2px 0 10px 0' }}>
                {scanResult?.itemId !== 'unknown' ? scanResult?.itemId?.substring(0, 8).toUpperCase() + '…' : 'UNKNOWN'}
              </div>

              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
                Product Status
              </div>
              <div style={{ fontSize: '14px', fontWeight: 600, marginTop: '2px' }}>
                {scanResult?.itemFound ? (
                  <span>
                    Matched: <strong style={{ color: 'var(--primary-accent)' }}>{scanResult.itemFound.name}</strong>
                    {' '}· {scanResult.itemFound.unit} unit
                  </span>
                ) : (
                  <span style={{ color: 'var(--status-warning)' }}>
                    Unknown Item (Not in Inventory)
                  </span>
                )}
              </div>
            </div>

            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '18px' }}>
              {scanResult?.message}
            </p>
          </div>
        )}
      </div>

      {/* Control Buttons */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {scanning ? (
          <button 
            className="btn-primary" 
            onClick={simulateScan}
            style={{ width: '100%' }}
          >
            <Sparkles size={18} />
            <span>Simulate Immediate Scan</span>
          </button>
        ) : (
          <>
            <button 
              className="btn-primary" 
              onClick={resetScanner}
              style={{ width: '100%' }}
            >
              <RefreshCw size={18} />
              <span>Scan Another Item</span>
            </button>

            {!scanResult?.itemFound && (
              <button 
                onClick={() => onNavigateToTab('inventory')}
                style={{
                  width: '100%',
                  padding: '12px',
                  borderRadius: '16px',
                  background: 'var(--glass-bg)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-primary)',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Go to Add Item Form
              </button>
            )}
          </>
        )}
      </div>

    </div>
  );
};
