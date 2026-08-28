import React, { useState, useEffect, useRef } from 'react';
import {
  Search, TrendingUp, TrendingDown, AlertTriangle,
  PackageOpen, LayoutGrid, ShoppingBag, Users2, Crown,
  Shield, Star
} from 'lucide-react';
import { canManageInventory, ROLE_COLORS, ROLE_LABELS, getInitials, dbService, formatDate } from '../lib/supabase';
import type { Profile, KitchenInventoryItem, Department, AmazonReturn } from '../lib/supabase';

interface DashboardProps {
  userProfile: Profile;
  items: KitchenInventoryItem[];
  onNavigateToTab: (tab: string) => void;
  activeDepartment?: Department | null;
  departments?: Department[];
  setActiveDepartment?: (dept: Department | null) => void;
  currentTab?: string;
  setCurrentTab?: (tab: any) => void;
}

const ROLE_ICONS: Record<string, React.ReactNode> = {
  Karyakarta: <Crown size={14} />,
  Leader: <Shield size={14} />,
  Sevak: <Star size={14} />,
  Bhakto: <Users2 size={14} />,
};

const getDeptLogo = (deptName: string) => {
  const lower = deptName.toLowerCase();
  if (lower.includes('amazon') || lower.includes('return')) {
    return '/AR.png';
  }
  if (lower.includes('kitchen') || lower.includes('food') || lower.includes('cook')) {
    return '/KI.png';
  }
  return '/logo.png';
};

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning,';
  if (h < 17) return 'Good afternoon,';
  return 'Good evening,';
};

export const Dashboard: React.FC<DashboardProps> = ({
  userProfile,
  items,
  onNavigateToTab,
  activeDepartment,
  departments = [],
  setActiveDepartment,
  currentTab,
  setCurrentTab,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSlide, setActiveSlide] = useState(0);
  const [returns, setReturns] = useState<AmazonReturn[]>([]);

  const [isDeptDropdownOpen, setIsDeptDropdownOpen] = useState(false);
  const deptDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (deptDropdownRef.current && !deptDropdownRef.current.contains(event.target as Node)) {
        setIsDeptDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);
  const isAmazonMode = activeDepartment ? activeDepartment.name.toLowerCase().includes('amazon') : false;
  const deptName = activeDepartment?.name ?? null;

  // Dept-aware theme accent for banner
  const deptAccent = isAmazonMode
    ? { h: '150', s: '80%', l: '45%', banner: 'linear-gradient(135deg, rgba(16, 185, 129, 0.5) 0%, rgba(4, 120, 87, 0.4) 100%)' }
    : { h: '40', s: '85%', l: '55%', banner: '' }; // empty = use CSS default

  const role = userProfile.role;
  const roleColor = ROLE_COLORS[role];

  // Fetch returns if in Amazon Return mode
  const fetchReturnsData = async () => {
    if (!isAmazonMode) return;
    try {
      const data = await dbService.getAmazonReturns();
      setReturns(data);
    } catch (e) {
      console.error('Failed to load Amazon returns for dashboard', e);
    }
  };

  useEffect(() => {
    fetchReturnsData();
  }, [isAmazonMode]);


  // Kitchen Metrics
  const outOfStockItems = items.filter(item => item.status === 'Out of Stock');
  const lowStockItems = items.filter(item => item.status === 'Low Stock');
  const totalItemsCount = items.length;

  // Amazon Return Metrics
  // Bhaktos see only their own return orders
  const myReturns = role === 'Bhakto' ? returns.filter(r => r.user_id === userProfile.id) : returns;
  const totalReturnsCount = myReturns.length;
  const actionRequiredReturns = myReturns.filter(r => ['Arrived Back', 'Label Pending', 'Return Label'].includes(r.status));
  const transitProcessingReturns = myReturns.filter(r => ['Ordered', 'Returned Processing', 'Label Generated'].includes(r.status));

  const currentMonthYear = new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

  // Slides configuration based on active mode
  const slides = isAmazonMode ? [
    {
      title: deptName || 'Amazon Returns',
      subtitle: `For ${currentMonthYear}`,
      metricNumber: totalReturnsCount.toString(),
      metricLabel1: 'ORDERS',
      metricLabel2: 'TOTAL',
      buttonText: 'View Returns',
      watermark: 'RETURNS',
      image: 'https://vnnxcmswdudbftdgvqpu.supabase.co/storage/v1/object/public/hcc-media/header/delivery1.png',
      targetTab: 'inventory',
    },
    {
      title: 'Action Pending',
      subtitle: 'Need return labels',
      metricNumber: actionRequiredReturns.length.toString(),
      metricLabel1: 'ACTION',
      metricLabel2: 'NEEDED',
      buttonText: 'Check Alerts',
      watermark: 'ALERTS',
      image: 'https://vnnxcmswdudbftdgvqpu.supabase.co/storage/v1/object/public/hcc-media/header/refund.png',
      targetTab: 'inventory',
    },
    {
      title: 'Your Team',
      subtitle: 'Members in your dept.',
      metricNumber: '3',
      metricLabel1: 'TEAM',
      metricLabel2: 'ACTIVE',
      buttonText: 'View Team',
      watermark: 'TEAM',
      image: 'https://vnnxcmswdudbftdgvqpu.supabase.co/storage/v1/object/public/hcc-media/header/box.png',
      targetTab: 'users',
    },
  ] : deptName ? [
    {
      title: deptName,
      subtitle: `For ${currentMonthYear}`,
      metricNumber: totalItemsCount.toString(),
      metricLabel1: 'ITEMS',
      metricLabel2: 'TOTAL',
      buttonText: 'View Inventory',
      watermark: 'STOCK',
      image: 'https://vnnxcmswdudbftdgvqpu.supabase.co/storage/v1/object/public/hcc-media/header/milk-removebg-preview.png',
      targetTab: 'inventory',
    },
    {
      title: 'Alerts & Notices',
      subtitle: 'Need restock',
      metricNumber: (lowStockItems.length + outOfStockItems.length).toString(),
      metricLabel1: 'ITEMS',
      metricLabel2: 'LOW',
      buttonText: 'Restock Now',
      watermark: 'ALERTS',
      image: 'https://vnnxcmswdudbftdgvqpu.supabase.co/storage/v1/object/public/hcc-media/header/images-removebg-preview.png',
      targetTab: 'inventory',
    },
    {
      title: 'Your Team',
      subtitle: 'Members in your dept.',
      metricNumber: '',
      metricLabel1: 'TEAM',
      metricLabel2: 'ACTIVE',
      buttonText: 'View Team',
      watermark: 'TEAM',
      image: 'https://vnnxcmswdudbftdgvqpu.supabase.co/storage/v1/object/public/hcc-media/header/811EmT-k8ZL-removebg-preview.png',
      targetTab: 'users',
    },
  ] : [
    {
      title: 'Welcome!',
      subtitle: 'Join a department to get started',
      metricNumber: '',
      metricLabel1: '',
      metricLabel2: '',
      buttonText: 'Browse Departments',
      watermark: 'HCC',
      image: 'https://vnnxcmswdudbftdgvqpu.supabase.co/storage/v1/object/public/hcc-media/header/811EmT-k8ZL-removebg-preview.png',
      targetTab: 'settings',
    },
  ];

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [slides.length]);

  // Filtering Recent List
  const filteredKitchenItems = items.filter(item =>
    item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (item.description ?? '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredReturnItems = myReturns.filter(ret =>
    ret.product_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (ret.description ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (ret.user_name ?? '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const firstName = userProfile.full_name?.split(' ')[0] ?? 'User';

  return (
    <div className="scroll-view">
      {/* Top Greeting Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '24px',
        marginTop: '10px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Avatar with role gradient ring */}
          <div
            onClick={() => onNavigateToTab('settings')}
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              padding: '2.5px',
              background: roleColor.gradient,
              boxShadow: `0 0 0 2px ${roleColor.solid}22`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
            <div style={{
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              background: userProfile.avatar_url ? 'none' : roleColor.gradient,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '15px',
              fontWeight: 700,
              color: 'white',
              overflow: 'hidden',
            }}>
              {userProfile.avatar_url ? (
                <img src={userProfile.avatar_url} alt={userProfile.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                getInitials(userProfile.full_name) ?? '?'
              )}
            </div>
          </div>

          <div>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 500 }}>
              {getGreeting()}
            </span>
            <h3 style={{ fontSize: '18px', fontWeight: 700, lineHeight: 1.1 }}>
              {firstName}
            </h3>
            {/* {deptName && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                <Briefcase size={10} style={{ color: 'var(--text-muted)' }} />
                <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 500 }}>{deptName}</span>
              </div>
            )} */}
          </div>
        </div>

        {/* Role Badge + Refresh Bell */}
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            padding: '5px 10px',
            borderRadius: '20px',
            background: roleColor.bg,
            color: roleColor.solid,
            fontSize: '11px',
            fontWeight: 700,
            border: `1px solid ${roleColor.solid}33`,
          }}>
            {ROLE_ICONS[role]}
            {ROLE_LABELS[role]}
          </div>
          <div 
            ref={userProfile.role === 'Karyakarta' ? deptDropdownRef : undefined}
            style={{ position: 'relative', display: 'flex', alignItems: 'center' }}
          >
            <div
              onClick={() => {
                if (userProfile.role === 'Karyakarta') {
                  setIsDeptDropdownOpen(!isDeptDropdownOpen);
                }
              }}
              style={{
                cursor: userProfile.role === 'Karyakarta' ? 'pointer' : 'default',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px',
                borderRadius: '50%',
                background: isDeptDropdownOpen ? 'rgba(255,255,255,0.1)' : 'transparent',
                transition: 'background 0.2s',
              }}
            >
              <img 
                src={getDeptLogo(activeDepartment?.name || '')} 
                alt="dept logo" 
                style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover', border: '1.5px solid var(--glass-border)' }} 
              />
            </div>

            {/* Dropdown Options */}
            {isDeptDropdownOpen && userProfile.role === 'Karyakarta' && (
              <div style={{
                position: 'absolute',
                top: '110%',
                right: '0',
                width: '220px',
                background: 'var(--bg-main)',
                border: '1px solid var(--glass-border)',
                borderRadius: '16px',
                boxShadow: 'var(--glass-shadow)',
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
                zIndex: 200,
                padding: '8px',
                animation: 'fadeIn 0.2s ease-out'
              }}>
                <div style={{ padding: '6px 12px', fontSize: '10px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Switch Department
                </div>
                {departments.map((dept) => (
                  <button
                    key={dept.id}
                    onClick={() => {
                      if (setActiveDepartment) {
                        setActiveDepartment(dept);
                        localStorage.setItem('hcc_active_department_id', dept.id);
                      }
                      setIsDeptDropdownOpen(false);
                      const isKitchenOrAmazon = dept.name.toLowerCase().includes('kitchen') || dept.name.toLowerCase().includes('amazon');
                      if (setCurrentTab && currentTab === 'scan' && isKitchenOrAmazon) {
                        setCurrentTab('home');
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      width: '100%',
                      padding: '10px 12px',
                      background: activeDepartment?.id === dept.id ? 'var(--glass-bg-hover)' : 'transparent',
                      border: 'none',
                      borderRadius: '10px',
                      color: activeDepartment?.id === dept.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: '13px',
                      fontWeight: 600,
                      transition: 'all 0.2s'
                    }}
                    onMouseEnter={(e) => {
                      if (activeDepartment?.id !== dept.id) {
                        e.currentTarget.style.background = 'var(--glass-bg-hover)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (activeDepartment?.id !== dept.id) {
                        e.currentTarget.style.background = 'transparent';
                      }
                    }}
                  >
                    <img 
                      src={getDeptLogo(dept.name)} 
                      alt={dept.name} 
                      style={{ width: '28px', height: '28px', borderRadius: '8px', objectFit: 'cover' }} 
                    />
                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {dept.name}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Promo Banner Carousel */}
      <div style={{ position: 'relative', width: '100%', height: '176px', marginBottom: '28px', overflow: 'visible' }}>
        {/* Card Background */}
        <div
          className="home-promo-banner"
          style={{
            position: 'absolute',
            top: 0, left: 0, right: 0, bottom: 0,
            borderRadius: '32px',
            overflow: 'hidden',
            zIndex: 1,
            ...(deptAccent.banner ? { background: deptAccent.banner } : {})
          }}
        >
          {/* Watermark */}
          <div
            className="home-promo-watermark"
            style={{
              position: 'absolute',
              right: '50px',
              top: '52%',
              transform: 'translateY(-50%)',
              fontSize: slides[activeSlide]?.watermark.length > 8 ? '48px' : '72px',
              fontWeight: 900,
              color: isAmazonMode ? 'rgba(16, 185, 129, 0.06)' : 'rgba(233, 159, 22, 0.05)',
              fontFamily: 'var(--font-heading)',
              letterSpacing: '0.05em',
              pointerEvents: 'none',
              userSelect: 'none',
              zIndex: 1,
              whiteSpace: 'nowrap',
              transition: 'all 0.3s ease'
            }}
          >
            {slides[activeSlide]?.watermark}
          </div>
        </div>

        {/* Bookmark Tab */}
        <div style={{
          position: 'absolute', top: 0, left: '50%',
          transform: 'translateX(-50%)',
          width: '32px', height: '18px',
          background: roleColor.solid,
          borderRadius: '0 0 8px 8px',
          zIndex: 4
        }} />

        {/* Content */}
        <div style={{
          position: 'absolute',
          top: 0, left: 0, right: 0, bottom: 0,
          padding: '22px 24px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          zIndex: 3
        }}>
          <div
            style={{
              width: '55%',
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
              zIndex: 3,
              animation: 'fadeIn 0.5s ease'
            }}
            key={activeSlide}
          >
            <h3 className="home-promo-title" style={{
              fontSize: '20px',
              fontWeight: 800,
              lineHeight: 1.1,
              fontFamily: 'var(--font-heading)',
              letterSpacing: '-0.02em',
              margin: 0
            }}>
              {slides[activeSlide]?.title}
            </h3>
            <span className="home-promo-subtitle" style={{ fontSize: '12px', fontWeight: 600 }}>
              {slides[activeSlide]?.subtitle}
            </span>

            <div style={{ display: 'flex', alignItems: 'center', marginTop: '6px' }}>
              <span style={{
                fontSize: '44px',
                fontWeight: 800,
                fontStyle: 'italic',
                color: '#ff5e5b',
                lineHeight: 1,
                fontFamily: 'var(--font-heading)'
              }}>
                {slides[activeSlide]?.metricNumber}
              </span>
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                lineHeight: 1,
                color: '#ff5e5b',
                fontWeight: 700,
                fontSize: '11px',
                marginLeft: '4px'
              }}>
                <span>{slides[activeSlide]?.metricLabel1}</span>
                <span>{slides[activeSlide]?.metricLabel2}</span>
              </div>
            </div>

            <button
              onClick={() => onNavigateToTab(slides[activeSlide]?.targetTab)}
              style={{
                background: '#fff',
                border: 'none',
                borderRadius: '16px',
                padding: '8px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                color: '#2c2518',
                fontWeight: 700,
                fontSize: '12px',
                cursor: 'pointer',
                boxShadow: '0 4px 10px rgba(0, 0, 0, 0.06)',
                width: 'fit-content',
                marginTop: '4px',
                transition: 'transform var(--transition-fast)'
              }}
              onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.05)'}
              onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
            >
              <ShoppingBag size={13} color="#2c2518" style={{ marginTop: '-1px' }} />
              <span>{slides[activeSlide]?.buttonText}</span>
            </button>
          </div>
        </div>

        {/* Right Floating Image */}
        <div style={{
          position: 'absolute',
          right: '-24px', bottom: '-12px',
          width: '200px', height: '190px',
          zIndex: 4,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none'
        }}>
          <img
            src={slides[activeSlide]?.image}
            alt="Banner"
            key={activeSlide}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              transform: 'rotate(-16deg) translateY(-8px)',
              filter: 'drop-shadow(-10px 15px 12px rgba(0, 0, 0, 0.25))',
              mixBlendMode: 'multiply',
              animation: 'slideInRight 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)'
            }}
          />
        </div>

        {/* Dots */}
        <div style={{
          position: 'absolute',
          bottom: '-14px', left: '50%',
          transform: 'translateX(-50%)',
          background: 'var(--bg-main)',
          padding: '6px 14px',
          borderRadius: '20px',
          border: '1.5px solid var(--glass-border)',
          boxShadow: 'var(--glass-shadow)',
          display: 'flex',
          gap: '6px',
          zIndex: 5
        }}>
          {slides.map((_, index) => (
            <button
              key={index}
              onClick={() => setActiveSlide(index)}
              style={{
                width: '8px', height: '8px',
                borderRadius: '50%',
                background: activeSlide === index ? 'var(--primary-accent)' : 'rgba(233, 159, 22, 0.2)',
                border: 'none', padding: 0,
                cursor: 'pointer',
                transition: 'all 0.25s ease'
              }}
            />
          ))}
        </div>
      </div>

      {/* Quick Status Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: '12px',
        marginBottom: '24px'
      }}>
        {isAmazonMode ? (
          <>
            <div className="glass-panel" style={{
              padding: '14px 10px',
              textAlign: 'center',
              borderLeft: '4px solid var(--status-danger)',
              background: 'var(--glass-bg)'
            }}>
              <div style={{ color: 'var(--status-danger)', display: 'flex', justifyContent: 'center', marginBottom: '6px' }}>
                <AlertTriangle size={18} />
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800 }}>{actionRequiredReturns.length}</div>
              <div style={{ fontSize: '10px', color: 'var(--text-secondary)', marginTop: '2px', fontWeight: 500 }}>
                Action Needed
              </div>
            </div>

            <div className="glass-panel" style={{
              padding: '14px 10px',
              textAlign: 'center',
              borderLeft: '4px solid var(--status-warning)',
              background: 'var(--glass-bg)'
            }}>
              <div style={{ color: 'var(--status-warning)', display: 'flex', justifyContent: 'center', marginBottom: '6px' }}>
                <PackageOpen size={18} />
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800 }}>{transitProcessingReturns.length}</div>
              <div style={{ fontSize: '10px', color: 'var(--text-secondary)', marginTop: '2px', fontWeight: 500 }}>
                In Transit
              </div>
            </div>

            <div className="glass-panel" style={{
              padding: '14px 10px',
              textAlign: 'center',
              borderLeft: '4px solid var(--status-success)',
              background: 'var(--glass-bg)'
            }}>
              <div style={{ color: 'var(--status-success)', display: 'flex', justifyContent: 'center', marginBottom: '6px' }}>
                <LayoutGrid size={18} />
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800 }}>{totalReturnsCount}</div>
              <div style={{ fontSize: '10px', color: 'var(--text-secondary)', marginTop: '2px', fontWeight: 500 }}>
                Total Orders
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="glass-panel" style={{
              padding: '14px 10px',
              textAlign: 'center',
              borderLeft: '4px solid var(--status-danger)',
              background: 'var(--glass-bg)'
            }}>
              <div style={{ color: 'var(--status-danger)', display: 'flex', justifyContent: 'center', marginBottom: '6px' }}>
                <AlertTriangle size={18} />
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800 }}>{outOfStockItems.length}</div>
              <div style={{ fontSize: '10px', color: 'var(--text-secondary)', marginTop: '2px', fontWeight: 500 }}>
                Out of stock
              </div>
            </div>

            <div className="glass-panel" style={{
              padding: '14px 10px',
              textAlign: 'center',
              borderLeft: '4px solid var(--status-warning)',
              background: 'var(--glass-bg)'
            }}>
              <div style={{ color: 'var(--status-warning)', display: 'flex', justifyContent: 'center', marginBottom: '6px' }}>
                <PackageOpen size={18} />
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800 }}>{lowStockItems.length}</div>
              <div style={{ fontSize: '10px', color: 'var(--text-secondary)', marginTop: '2px', fontWeight: 500 }}>
                Low Stock
              </div>
            </div>

            <div className="glass-panel" style={{
              padding: '14px 10px',
              textAlign: 'center',
              borderLeft: '4px solid var(--status-success)',
              background: 'var(--glass-bg)'
            }}>
              <div style={{ color: 'var(--status-success)', display: 'flex', justifyContent: 'center', marginBottom: '6px' }}>
                <LayoutGrid size={18} />
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800 }}>{totalItemsCount}</div>
              <div style={{ fontSize: '10px', color: 'var(--text-secondary)', marginTop: '2px', fontWeight: 500 }}>
                Total Items
              </div>
            </div>
          </>
        )}
      </div>

      {/* Role-specific info banner */}
      {role !== 'Karyakarta' && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '14px',
          background: roleColor.bg,
          border: `1px solid ${roleColor.solid}33`,
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
        }}>
          <div style={{ color: roleColor.solid, flexShrink: 0 }}>{ROLE_ICONS[role]}</div>
          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: roleColor.solid }}>
              {ROLE_LABELS[role]} Access
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '1px' }}>
              {isAmazonMode ? (
                <>
                  {role === 'Leader' && "Viewing your department's return order tracking data"}
                  {role === 'Sevak' && 'Managing return logistics workflow'}
                  {role === 'Bhakto' && 'Filing and checking your personal returns overview'}
                </>
              ) : (
                <>
                  {role === 'Leader' && "Viewing your department's inventory data"}
                  {role === 'Sevak' && 'Managing your assigned department'}
                  {role === 'Bhakto' && "Viewing your department's stock overview"}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="glass-card-inset" style={{
        display: 'flex',
        alignItems: 'center',
        padding: '0 16px',
        height: '52px',
        marginBottom: '24px'
      }}>
        <Search size={18} color="var(--text-muted)" style={{ marginRight: '10px' }} />
        <input
          type="text"
          placeholder={isAmazonMode ? "Search returns..." : "Search items..."}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            background: 'none',
            border: 'none',
            outline: 'none',
            width: '100%',
            fontSize: '14px',
            color: 'var(--text-primary)'
          }}
        />
      </div>

      {/* Recent Items / Returns list */}
      <div style={{ marginBottom: '10px' }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '16px'
        }}>
          <h3 style={{ fontSize: '18px', fontWeight: 700 }}>
            {isAmazonMode
              ? (myReturns.length === 0 ? 'Returns' : 'Recent Returns')
              : (items.length === 0 ? 'Inventory' : 'Recent Items')}
          </h3>
          <span
            onClick={() => onNavigateToTab('inventory')}
            style={{ fontSize: '13px', color: 'var(--primary-accent)', fontWeight: 600, cursor: 'pointer' }}
          >
            View All
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {isAmazonMode ? (
            /* Render Returns List */
            myReturns.length === 0 ? (
              <div style={{
                textAlign: 'center',
                padding: '40px 20px',
                background: 'var(--glass-bg)',
                borderRadius: '18px',
                border: '1px dashed var(--glass-border)'
              }}>
                <div style={{ fontSize: '36px', marginBottom: '10px' }}>📦</div>
                <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>No return orders yet</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                  Register your purchase return in the Returns tab
                </div>
              </div>
            ) : (
              filteredReturnItems.slice(0, 5).map((item) => {
                const isReconciled = item.status === 'Payment Received';
                const limitDate = item.last_date_of_return ? new Date(item.last_date_of_return) : null;
                const isOverdue = limitDate && limitDate < new Date() && !isReconciled;

                return (
                  <div
                    key={item.id}
                    className="glass-panel"
                    onClick={() => onNavigateToTab('inventory')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '14px 16px',
                      borderRadius: '18px',
                      cursor: 'pointer',
                      borderLeft: isOverdue ? '4px solid var(--status-danger)' : '1px solid var(--glass-border)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      <div style={{
                        width: '46px', height: '46px',
                        borderRadius: '14px',
                        background: 'var(--input-bg)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '22px',
                        border: '1px solid var(--glass-border)',
                        flexShrink: 0,
                      }}>
                        📦
                      </div>
                      <div>
                        <h4 style={{ fontSize: '15px', fontWeight: 600 }}>{item.product_name}</h4>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {item.user_name} · Return: {formatDate(item.last_date_of_return)}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      {isReconciled ? (
                        <TrendingUp size={18} color="var(--status-success)" />
                      ) : (
                        <TrendingDown size={18} color={isOverdue ? "var(--status-danger)" : "var(--status-warning)"} />
                      )}
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '14px', fontWeight: 700 }}>
                          ${item.amount ? item.amount.toFixed(2) : '0.00'}
                        </div>
                        <span style={{
                          fontSize: '9px',
                          padding: '2px 6px',
                          borderRadius: '8px',
                          fontWeight: 600,
                          background: isReconciled
                            ? 'var(--status-success-bg)'
                            : isOverdue
                              ? 'var(--status-danger-bg)'
                              : 'var(--status-warning-bg)',
                          color: isReconciled
                            ? 'var(--status-success)'
                            : isOverdue
                              ? 'var(--status-danger)'
                              : 'var(--status-warning)',
                        }}>
                          {item.status}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )
          ) : (
            /* Render Kitchen Inventory Items List */
            items.length === 0 ? (
              <div style={{
                textAlign: 'center',
                padding: '40px 20px',
                background: 'var(--glass-bg)',
                borderRadius: '18px',
                border: '1px dashed var(--glass-border)'
              }}>
                <div style={{ fontSize: '36px', marginBottom: '10px' }}>📦</div>
                <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>No items yet</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
                  {canManageInventory(role)
                    ? 'Add your first item in the Inventory tab'
                    : 'No inventory items have been added yet'}
                </div>
              </div>
            ) : (
              filteredKitchenItems.slice(0, 5).map((item) => {
                const isLow = item.status === 'Low Stock';
                const isOut = item.status === 'Out of Stock';

                return (
                  <div
                    key={item.id}
                    className="glass-panel"
                    onClick={() => onNavigateToTab('inventory')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '14px 16px',
                      borderRadius: '18px',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      {item.image_url ? (
                        <div style={{
                          width: '46px', height: '46px',
                          borderRadius: '14px',
                          background: 'var(--input-bg)',
                          overflow: 'hidden',
                          border: '1px solid var(--glass-border)',
                          flexShrink: 0,
                        }}>
                          <img
                            src={item.image_url}
                            alt={item.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        </div>
                      ) : (
                        <div style={{
                          width: '46px', height: '46px',
                          borderRadius: '14px',
                          background: 'var(--input-bg)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '22px',
                          border: '1px solid var(--glass-border)',
                          flexShrink: 0,
                        }}>
                          📦
                        </div>
                      )}
                      <div>
                        <h4 style={{ fontSize: '15px', fontWeight: 600 }}>{item.name}</h4>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {item.unit} · {new Date(item.updated_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      {isOut || isLow ? (
                        <TrendingDown size={18} color="var(--status-danger)" />
                      ) : (
                        <TrendingUp size={18} color="var(--status-success)" />
                      )}
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '14px', fontWeight: 700 }}>Qty: {item.quantity}</div>
                        <span style={{
                          fontSize: '9px',
                          padding: '2px 6px',
                          borderRadius: '8px',
                          fontWeight: 600,
                          background: isOut ? 'var(--status-danger-bg)' : isLow ? 'var(--status-warning-bg)' : 'var(--status-success-bg)',
                          color: isOut ? 'var(--status-danger)' : isLow ? 'var(--status-warning)' : 'var(--status-success)',
                        }}>
                          {item.status}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )
          )}
        </div>
      </div>
      <style>{`
        .animate-spin {
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};
