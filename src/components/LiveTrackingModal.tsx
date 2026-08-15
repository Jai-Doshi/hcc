import React, { useState, useEffect } from 'react';
import {
  Check, UploadCloud, FilePenLine, ArrowLeft, MapPin, CheckCircle2, User, AlertCircle
} from 'lucide-react';
import { dbService, formatDate, supabase } from '../lib/supabase';
import type { AmazonReturn, Profile } from '../lib/supabase';
import confetti from 'canvas-confetti';

interface LiveTrackingModalProps {
  currentReturn: AmazonReturn;
  userProfile: Profile;
  onRefresh: () => void;
  setIsDrawerOpen: (open: boolean) => void;
  setDrawerMode: (mode: 'details' | 'form') => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  viewOnly?: boolean;
}

export const LiveTrackingModal: React.FC<LiveTrackingModalProps> = ({
  currentReturn,
  userProfile,
  onRefresh,
  setIsDrawerOpen,
  setDrawerMode,
  showToast,
  viewOnly = false
}) => {
  const role = userProfile.role;
  const canEdit = role === 'Karyakarta' || role === 'Leader' || role === 'Sevak';
  const isOwner = currentReturn.user_id === userProfile.id;

  const [saving, setSaving] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Form states for Assigned -> Ordered step (Return deadline not asked here anymore)
  const [orderAmount, setOrderAmount] = useState<string>(currentReturn.amount?.toString() || '');
  const [orderedDate, setOrderedDate] = useState<string>(currentReturn.ordered_date || '');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState<string>(currentReturn.expected_delivery_date || '');
  const [deliveryLocation, setDeliveryLocation] = useState<string>(currentReturn.delivery_location || '');

  // Form state for return deadline (asked in Delivered step)
  const [returnDeadlineInput, setReturnDeadlineInput] = useState<string>(currentReturn.last_date_of_return || '');

  // Form states for Label Generated -> Returned Processing step
  const [trackingDetails, setTrackingDetails] = useState<string>(currentReturn.tracking_details || '');

  // Decline states
  const [showDeclineForm, setShowDeclineForm] = useState(false);
  const [declineReason, setDeclineReason] = useState('');

  // Auto transition check from Delivered -> Event Ended based on event end date (only if deadline is set)
  useEffect(() => {
    const checkEventEnded = async () => {
      if (currentReturn.status === 'Delivered' && currentReturn.event_end_date && currentReturn.last_date_of_return) {
        const today = new Date();
        const endLimit = new Date(currentReturn.event_end_date);
        
        // Clear time components for pure date comparison
        today.setHours(0, 0, 0, 0);
        endLimit.setHours(0, 0, 0, 0);

        if (today > endLimit) {
          try {
            setSaving(true);
            await dbService.updateAmazonReturn(currentReturn.id, { status: 'Event Ended' });
            showToast(`Event ended! Updated status of "${currentReturn.product_name}" to "Event Ended".`, 'info');
            onRefresh();
          } catch (e: any) {
            console.error('Failed auto-updating status to Event Ended:', e);
          } finally {
            setSaving(false);
          }
        }
      }
    };
    checkEventEnded();
  }, [currentReturn.status, currentReturn.event_end_date, currentReturn.last_date_of_return]);

  // Helper: Estimate remaining delivery time
  const getRemainingDeliveryText = () => {
    if (!currentReturn.expected_delivery_date) return 'Delivery Date Pending';
    const today = new Date();
    const delivery = new Date(currentReturn.expected_delivery_date);
    today.setHours(0, 0, 0, 0);
    delivery.setHours(0, 0, 0, 0);

    const diffTime = delivery.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return `Overdue by ${Math.abs(diffDays)} Day${Math.abs(diffDays) !== 1 ? 's' : ''}`;
    } else if (diffDays === 0) {
      return 'Arriving Today';
    } else if (diffDays === 1) {
      return '1 Day remaining';
    } else {
      return `${diffDays} Days remaining`;
    }
  };

  // Helper: Map status to step index (0-7)
  const getStepIndex = (status: AmazonReturn['status']): number => {
    switch (status) {
      case 'Assigned': return 0;
      case 'Ordered': return 1;
      case 'Delivered': return 2;
      case 'Event Ended': return 3;
      case 'Arrived Back':
      case 'Label Pending': return 4;
      case 'Label Generated': return 5;
      case 'Returned Processing': return 6;
      case 'Payment Received':
      case 'Payment not received':
      case 'Return Declined': return 7;
      default: return 0;
    }
  };

  const currentStep = getStepIndex(currentReturn.status);

  // Status transitions
  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderAmount || !orderedDate || !expectedDeliveryDate) {
      showToast('Amount, Ordered, and Expected Delivery dates are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      await dbService.updateAmazonReturn(currentReturn.id, {
        amount: parseFloat(orderAmount),
        ordered_date: orderedDate,
        expected_delivery_date: expectedDeliveryDate,
        delivery_location: deliveryLocation,
        status: 'Ordered'
      });
      showToast('Order confirmed successfully!', 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e.message || 'Action failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelivered = async () => {
    setSaving(true);
    try {
      await dbService.updateAmazonReturn(currentReturn.id, { status: 'Delivered' });
      showToast('Package marked as delivered at location!', 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e.message || 'Action failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveReturnDeadline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnDeadlineInput) {
      showToast('Return window deadline date is required.', 'error');
      return;
    }
    setSaving(true);
    try {
      await dbService.updateAmazonReturn(currentReturn.id, {
        last_date_of_return: returnDeadlineInput
      });
      showToast('Return window deadline date saved successfully!', 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e.message || 'Action failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkArrivedBack = async () => {
    setSaving(true);
    try {
      // Transitioning directly to 'Label Pending' as per flow logic: "once arrived back, show status as Label Pending"
      await dbService.updateAmazonReturn(currentReturn.id, { status: 'Label Pending' });
      showToast('Package marked as Arrived Back. Awaiting label upload.', 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e.message || 'Action failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadLabel = async (file: File) => {
    setSaving(true);
    try {
      const fileExt = file.name.split('.').pop() || 'pdf';
      const filePath = `returns/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from('hcc-media')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('hcc-media')
        .getPublicUrl(filePath);

      await dbService.updateAmazonReturn(currentReturn.id, {
        return_label_url: publicUrl,
        status: 'Label Generated'
      });
      showToast('Return label uploaded and saved to storage!', 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e.message || 'Label upload failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveShippingDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingDetails.trim()) {
      showToast('Carrier and tracking details are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      await dbService.updateAmazonReturn(currentReturn.id, {
        tracking_details: trackingDetails.trim(),
        status: 'Returned Processing'
      });
      showToast('Shipping tracking details saved!', 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e.message || 'Action failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReconcileRefund = async () => {
    setSaving(true);
    try {
      await dbService.updateAmazonReturn(currentReturn.id, {
        status: 'Payment Received',
        payment_confirmed_at: new Date().toISOString()
      });
      confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
      showToast('Successfully reconciled payment refund!', 'success');
      onRefresh();
    } catch (e: any) {
      showToast(e.message || 'Action failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeclineReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!declineReason.trim()) {
      showToast('Decline reason required.', 'error');
      return;
    }
    setSaving(true);
    try {
      await dbService.updateAmazonReturn(currentReturn.id, {
        status: 'Return Declined',
        decline_reason: declineReason.trim()
      });
      showToast('Return request declined.', 'info');
      onRefresh();
    } catch (e: any) {
      showToast(e.message || 'Action failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Helper: Steps Definition
  const steps = [
    {
      title: 'Order Assigned',
      desc: 'Buyer is assigned to make the purchase.',
      renderContent: () => {
        if (currentReturn.status !== 'Assigned') {
          return (
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              Assigned to <strong>{currentReturn.user_name || 'Unknown Buyer'}</strong>
            </div>
          );
        }

        if (!canEdit && !isOwner) {
          return (
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              Awaiting buyer to place the order.
            </div>
          );
        }

        return (
          <form onSubmit={handlePlaceOrder} style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px', background: 'rgba(255, 255, 255, 0.02)', padding: '12px', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div>
                <label style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)' }}>Price Amount ($) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="e.g. 49.99"
                  value={orderAmount}
                  onChange={(e) => setOrderAmount(e.target.value)}
                  style={{ width: '100%', padding: '6px 8px', background: 'var(--input-bg)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '12px', outline: 'none' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)' }}>Delivery Location</label>
                <input
                  type="text"
                  placeholder="e.g. London Room 4"
                  value={deliveryLocation}
                  onChange={(e) => setDeliveryLocation(e.target.value)}
                  style={{ width: '100%', padding: '6px 8px', background: 'var(--input-bg)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '12px', outline: 'none' }}
                />
              </div>
            </div>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div>
                <label style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)' }}>Ordered Date *</label>
                <input
                  type="date"
                  required
                  value={orderedDate}
                  onChange={(e) => setOrderedDate(e.target.value)}
                  style={{ width: '100%', padding: '6px 8px', background: 'var(--input-bg)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '12px', outline: 'none' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)' }}>Expected Delivery *</label>
                <input
                  type="date"
                  required
                  value={expectedDeliveryDate}
                  onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                  style={{ width: '100%', padding: '6px 8px', background: 'var(--input-bg)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '12px', outline: 'none' }}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              style={{
                background: 'var(--primary-gradient)', color: 'var(--accent-text)', border: 'none',
                borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                transition: 'all 0.2s', marginTop: '4px', textAlign: 'center'
              }}
            >
              Confirm Order Placed
            </button>
          </form>
        );
      }
    },
    {
      title: 'Ordered',
      desc: 'Item purchased, shipping transit underway.',
      renderContent: () => {
        if (currentStep < 1) return null;
        
        if (currentReturn.status === 'Ordered') {
          return (
            <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                Ordered Date: <strong>{formatDate(currentReturn.ordered_date)}</strong>
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                Expected Arrival: <strong>{formatDate(currentReturn.expected_delivery_date)}</strong>
              </div>
              
              {(canEdit || isOwner) && (
                <button
                  onClick={handleConfirmDelivered}
                  disabled={saving}
                  style={{
                    background: 'var(--primary-gradient)', color: 'var(--accent-text)', border: 'none',
                    borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                    transition: 'all 0.2s', marginTop: '4px', width: 'fit-content'
                  }}
                >
                  Confirm Delivered
                </button>
              )}
            </div>
          );
        }

        return (
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
            Ordered on {formatDate(currentReturn.ordered_date)}
          </div>
        );
      }
    },
    {
      title: 'Delivered',
      desc: 'Package arrived at venue location.',
      renderContent: () => {
        if (currentStep < 2) return null;
        
        if (currentReturn.status === 'Delivered') {
          if (!currentReturn.last_date_of_return) {
            // Ask return deadline date here AFTER delivered, rather than at start
            if (!canEdit && !isOwner) {
              return (
                <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--status-danger)', fontWeight: 600 }}>
                  Awaiting buyer to enter the return window deadline.
                </div>
              );
            }

            return (
              <form onSubmit={handleSaveReturnDeadline} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px', background: 'rgba(255, 255, 255, 0.02)', padding: '10px', borderRadius: '10px', border: '1px solid var(--glass-border)' }}>
                <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--status-danger)' }}>Return Window Deadline Date *</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="date"
                    required
                    value={returnDeadlineInput}
                    onChange={(e) => setReturnDeadlineInput(e.target.value)}
                    style={{ flexGrow: 1, padding: '6px 8px', background: 'var(--input-bg)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '12px', outline: 'none' }}
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    style={{
                      background: 'var(--primary-gradient)', color: 'var(--accent-text)', border: 'none',
                      borderRadius: '8px', padding: '6px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer'
                    }}
                  >
                    Save
                  </button>
                </div>
              </form>
            );
          }

          return (
            <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--text-secondary)' }}>
              <div>Arrived at: <strong>{currentReturn.delivery_location || 'Venue'}</strong></div>
              <div style={{ color: 'var(--status-danger)', fontWeight: 600, marginTop: '2px' }}>
                Return Deadline: <strong>{formatDate(currentReturn.last_date_of_return)}</strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--primary-accent)', fontWeight: 600, marginTop: '4px' }}>
                <AlertCircle size={12} />
                <span>Awaiting end of Seva Event ({formatDate(currentReturn.event_end_date)})</span>
              </div>
            </div>
          );
        }

        return (
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
            Arrived at location on {formatDate(currentReturn.expected_delivery_date)}
            {currentReturn.last_date_of_return && ` (Deadline: ${formatDate(currentReturn.last_date_of_return)})`}
          </div>
        );
      }
    },
    {
      title: 'Event Ended',
      desc: 'Seva Event date completed, return cycle active.',
      renderContent: () => {
        if (currentStep < 3) return null;

        if (currentReturn.status === 'Event Ended') {
          return (
            <div style={{ marginTop: '8px' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '8px' }}>
                Event "{currentReturn.event_title}" ended on {formatDate(currentReturn.event_end_date)}.
              </div>
              {(canEdit || isOwner) && (
                <button
                  onClick={handleMarkArrivedBack}
                  disabled={saving}
                  style={{
                    background: 'var(--primary-gradient)', color: 'var(--accent-text)', border: 'none',
                    borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  Mark Package as Arrived Back
                </button>
              )}
            </div>
          );
        }

        return (
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
            Event ended, package returned to depot.
          </div>
        );
      }
    },
    {
      title: 'Label Pending',
      desc: 'Buyer must upload the return shipping label.',
      renderContent: () => {
        if (currentStep < 4) return null;

        if (currentReturn.status === 'Label Pending' || currentReturn.status === 'Arrived Back') {
          if (!canEdit && !isOwner) {
            return (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Awaiting buyer to upload return label.
              </div>
            );
          }

          return (
            <div style={{ marginTop: '8px' }}>
              <div
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={async (e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files[0];
                  if (file) {
                    handleUploadLabel(file);
                  }
                }}
                onClick={() => {
                  const el = document.getElementById('tracking-modal-label-file');
                  if (el) el.click();
                }}
                className={`drag-drop-area ${isDragging ? 'dragging' : ''}`}
                style={{
                  border: '2px dashed var(--glass-border)',
                  borderRadius: '12px',
                  padding: '16px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  background: 'rgba(255, 255, 255, 0.02)',
                  transition: 'all 0.2s ease',
                }}
              >
                <UploadCloud size={24} color="var(--primary-accent)" style={{ margin: '0 auto 6px auto', display: 'block' }} />
                <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>Click or Drag return label here</div>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>PNG, JPG or PDF format (saved to storage)</div>
                <input
                  id="tracking-modal-label-file"
                  type="file"
                  accept="image/*,application/pdf"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      handleUploadLabel(file);
                    }
                  }}
                />
              </div>
            </div>
          );
        }

        return (
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>Label uploaded.</span>
            {currentReturn.return_label_url && (
              <a
                href={currentReturn.return_label_url}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--primary-accent)', fontWeight: 600, textDecoration: 'none' }}
              >
                [View Label]
              </a>
            )}
          </div>
        );
      }
    },
    {
      title: 'Label Generated',
      desc: 'Return shipping label is active. Enter tracking.',
      renderContent: () => {
        if (currentStep < 5) return null;

        if (currentReturn.status === 'Label Generated') {
          if (!canEdit && !isOwner) {
            return (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Awaiting shipment tracking details.
              </div>
            );
          }

          return (
            <form onSubmit={handleSaveShippingDetails} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
              <div>
                <label style={{ fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)' }}>Carrier / Tracking details *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. UPS 1Z99999999999"
                  value={trackingDetails}
                  onChange={(e) => setTrackingDetails(e.target.value)}
                  style={{ width: '100%', padding: '6px 8px', background: 'var(--input-bg)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', borderRadius: '8px', fontSize: '12px', outline: 'none' }}
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                style={{
                  background: 'var(--primary-gradient)', color: 'var(--accent-text)', border: 'none',
                  borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                  width: 'fit-content'
                }}
              >
                Save Tracking & Ship Package
              </button>
            </form>
          );
        }

        return (
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
            Shipped tracking details: <strong>{currentReturn.tracking_details}</strong>
          </div>
        );
      }
    },
    {
      title: 'Return Processing',
      desc: 'Package shipping back to Amazon. Settlement pending.',
      renderContent: () => {
        if (currentStep < 6) return null;

        if (currentReturn.status === 'Returned Processing') {
          if (!canEdit && !isOwner) {
            return (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Awaiting payment/refund settlement confirmation.
              </div>
            );
          }

          return (
            <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <button
                  type="button"
                  onClick={handleReconcileRefund}
                  disabled={saving}
                  style={{
                    background: 'linear-gradient(135deg, #28c76f 0%, #1e9d52 100%)',
                    border: 'none', color: 'white', fontWeight: 700, borderRadius: '10px',
                    padding: '10px', fontSize: '12px', cursor: 'pointer',
                    boxShadow: '0 4px 10px rgba(40, 199, 111, 0.2)'
                  }}
                >
                  Payment Received (Paid)
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeclineForm(true)}
                  disabled={saving}
                  style={{
                    background: 'var(--status-danger-bg)',
                    border: '1px solid rgba(234, 84, 85, 0.2)',
                    color: 'var(--status-danger)',
                    fontWeight: 700, borderRadius: '10px',
                    padding: '10px', fontSize: '12px', cursor: 'pointer'
                  }}
                >
                  Decline Return Order
                </button>
              </div>

              {showDeclineForm && (
                <form onSubmit={handleDeclineReturn} className="glass-panel" style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px', border: '1px solid rgba(234, 84, 85, 0.3)' }}>
                  <label style={{ fontSize: '11px', fontWeight: 700 }}>Reason for declining return:</label>
                  <textarea
                    required
                    placeholder="e.g. Return window expired, item damaged..."
                    value={declineReason}
                    onChange={(e) => setDeclineReason(e.target.value)}
                    style={{
                      width: '100%', height: '50px', background: 'var(--input-bg)', border: '1px solid var(--glass-border)',
                      color: 'var(--text-primary)', borderRadius: '8px', padding: '6px', fontSize: '12px', outline: 'none', resize: 'none'
                    }}
                  />
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={() => setShowDeclineForm(false)}
                      style={{ background: 'var(--input-bg)', border: '1px solid var(--glass-border)', borderRadius: '6px', padding: '4px 10px', fontSize: '11px', cursor: 'pointer' }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      style={{ background: 'var(--status-danger)', color: 'white', border: 'none', borderRadius: '6px', padding: '4px 10px', fontSize: '11px', cursor: 'pointer', fontWeight: 600 }}
                    >
                      Decline Return
                    </button>
                  </div>
                </form>
              )}
            </div>
          );
        }

        return null;
      }
    },
    {
      title: 'Settlement Status',
      desc: 'Final status of the return payment.',
      renderContent: () => {
        if (currentStep < 7) return null;

        if (currentReturn.status === 'Payment Received') {
          return (
            <div style={{
              marginTop: '8px', padding: '10px', borderRadius: '10px',
              background: 'rgba(40, 199, 111, 0.1)', border: '1px solid rgba(40, 199, 111, 0.3)',
              display: 'flex', alignItems: 'center', gap: '8px', color: '#28c76f'
            }}>
              <CheckCircle2 size={16} />
              <span style={{ fontSize: '12px', fontWeight: 700 }}>Refund Reconciled successfully!</span>
            </div>
          );
        }

        if (currentReturn.status === 'Return Declined') {
          return (
            <div style={{
              marginTop: '8px', padding: '10px', borderRadius: '10px',
              background: 'rgba(234, 84, 85, 0.1)', border: '1px solid rgba(234, 84, 85, 0.3)',
              color: 'var(--status-danger)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '12px' }}>
                <AlertCircle size={16} />
                <span>Return Declined</span>
              </div>
              <div style={{ fontSize: '11px', marginTop: '4px', color: 'var(--text-secondary)' }}>
                Reason: {currentReturn.decline_reason}
              </div>
            </div>
          );
        }

        return null;
      }
    }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', paddingBottom: '20px' }}>
      
      {/* Navigation Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
        <button
          type="button"
          onClick={() => setIsDrawerOpen(false)}
          style={{
            width: '38px', height: '38px', borderRadius: '50%',
            background: 'var(--input-bg)', border: '1px solid var(--glass-border)',
            color: 'var(--text-primary)', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: 'var(--glass-shadow)', transition: 'all 0.15s ease'
          }}
        >
          <ArrowLeft size={18} />
        </button>
        <h3 style={{ fontSize: '18px', fontWeight: 800, fontFamily: 'var(--font-heading)', margin: 0, color: 'var(--text-primary)' }}>
          Tracking Details
        </h3>
        {!viewOnly && (canEdit || isOwner) ? (
          <button
            type="button"
            onClick={() => setDrawerMode('form')}
            style={{
              width: '38px', height: '38px', borderRadius: '50%',
              background: 'var(--input-bg)', border: '1px solid var(--glass-border)',
              color: 'var(--text-primary)', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: 'var(--glass-shadow)'
            }}
            title="Edit return details anytime"
          >
            <FilePenLine size={18} />
          </button>
        ) : (
          <div style={{ width: '38px', height: '38px' }}></div>
        )}
      </div>

      {/* Product Image Card */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '4px 0' }}>
        <div style={{
          width: '100px', height: '100px', borderRadius: '24px',
          overflow: 'hidden', background: 'var(--input-bg)',
          border: '1px solid var(--glass-border)',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.08)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          marginBottom: '12px'
        }}>
          <span style={{ fontSize: '48px' }}>📦</span>
        </div>
        <h2 style={{ fontSize: '18px', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--text-primary)', textAlign: 'center', margin: '0 0 6px 0' }}>
          {currentReturn.product_name}
        </h2>
        
        {/* Specs Metadata Row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'center', fontSize: '12px', color: 'var(--text-muted)' }}>
          <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
            ${currentReturn.amount ? currentReturn.amount.toFixed(2) : '0.00'}
          </span>
          <span style={{ color: 'var(--glass-border)' }}>|</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
            <MapPin size={12} />
            {currentReturn.delivery_location || 'Venue'}
          </span>
          <span style={{ color: 'var(--glass-border)' }}>|</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
            <User size={12} />
            To {currentReturn.user_name || 'Buyer'}
          </span>
        </div>
      </div>

      {/* Estimated Delivery Box */}
      {currentReturn.status === 'Ordered' && (
        <div style={{
          background: 'rgba(99, 102, 241, 0.08)',
          border: '1px solid rgba(99, 102, 241, 0.2)',
          borderRadius: '16px',
          padding: '12px 16px',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          fontSize: '13px',
          color: '#a5b4fc',
          fontFamily: 'var(--font-heading)'
        }}>
          <span>Estimated delivery time: <strong style={{ color: '#818cf8', fontWeight: 700 }}>{getRemainingDeliveryText()}</strong></span>
        </div>
      )}

      {/* Stepper Timeline */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginTop: '10px', position: 'relative', paddingLeft: '8px' }}>
        
        {/* Vertical Track Line */}
        <div style={{
          position: 'absolute',
          top: '12px',
          bottom: '12px',
          left: '17px',
          width: '2px',
          background: 'var(--glass-border)',
          zIndex: 1
        }} />

        {/* Steps */}
        {steps.map((step, idx) => {
          const isCompleted = idx < currentStep;
          const isActive = idx === currentStep;
          
          let circleBg = 'var(--body-bg)';
          let borderStyle = '2px solid var(--glass-border)';
          let glowStyle = {};

          if (isCompleted) {
            circleBg = 'var(--primary-accent)';
            borderStyle = '2px solid var(--primary-accent)';
          } else if (isActive) {
            circleBg = 'var(--body-bg)';
            borderStyle = '2.5px solid var(--primary-accent)';
            glowStyle = {
              boxShadow: '0 0 0 4px rgba(99, 102, 241, 0.25)',
              animation: 'pulse 2s infinite'
            };
          }

          return (
            <div key={idx} style={{ display: 'flex', gap: '16px', zIndex: 2 }}>
              
              {/* Stepper Node Icon */}
              <div style={{
                width: '20px',
                height: '20px',
                borderRadius: '50%',
                background: circleBg,
                border: borderStyle,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                marginTop: '3px',
                ...glowStyle
              }}>
                {isCompleted ? (
                  <Check size={10} style={{ strokeWidth: 4, color: 'white' }} />
                ) : (
                  <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: isActive ? 'var(--primary-accent)' : 'transparent' }} />
                )}
              </div>

              {/* Step Content */}
              <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
                <span style={{
                  fontSize: '14px',
                  fontWeight: isActive ? 800 : 600,
                  color: isActive ? 'var(--text-primary)' : isCompleted ? 'var(--text-primary)' : 'var(--text-muted)'
                }}>
                  {step.title}
                </span>
                
                {/* Expand subtext / inline fields only if active or completed */}
                {(isActive || isCompleted) && (
                  <span style={{ fontSize: '11px', color: isActive ? 'var(--text-secondary)' : 'var(--text-muted)', marginTop: '2px', lineHeight: '1.4' }}>
                    {step.desc}
                  </span>
                )}

                {/* Inline form or control buttons */}
                {step.renderContent()}
              </div>

            </div>
          );
        })}
      </div>

    </div>
  );
};
