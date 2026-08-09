import { useState, useEffect, useRef } from 'react';
import { Home, Package, Scan, Users2, CheckCircle2, AlertCircle, Info, X, LogOut } from 'lucide-react';
import { Splash } from './components/Splash';
import { Auth } from './components/Auth';
import { Dashboard } from './components/Dashboard';
import { Inventory } from './components/Inventory';
import { Scanner } from './components/Scanner';
import { UsersPage } from './components/Users';
import { Settings } from './components/Settings';
import { restoreSession } from './lib/auth';
import { supabase, getItemStatus, getInitials, ROLE_COLORS, ROLE_LABELS } from './lib/supabase';
import type { Profile, KitchenInventoryItem, KitchenCategory, KitchenShelf } from './lib/supabase';

function App() {
  const [view, setView] = useState<'splash' | 'login' | 'register' | 'app'>('splash');
  const [currentTab, setCurrentTab] = useState<'home' | 'inventory' | 'scan' | 'users' | 'settings'>('home');
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [userProfile, setUserProfile] = useState<Profile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Live Inventory Items State
  const [items, setItems] = useState<KitchenInventoryItem[]>([]);
  const [categories, setCategories] = useState<KitchenCategory[]>([]);
  const [shelves, setShelves] = useState<KitchenShelf[]>([]);

  // Toast Notification State
  interface ToastMessage {
    id: string;
    message: string;
    type: 'success' | 'error' | 'info';
  }
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Math.random().toString(36).substring(7);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3500);
  };

  // Track navbar width for SVG curve calculation
  const [navWidth, setNavWidth] = useState(286);
  const navRef = useRef<HTMLDivElement>(null);

  // ─── Restore session on mount ───────────────────────────────────────────────
  useEffect(() => {
    restoreSession().then((profile) => {
      if (profile) {
        setUserProfile(profile);
        setView('app');
      }
      setAuthLoading(false);
    });
  }, []);

  // ─── Fetch inventory when user is in app ────────────────────────────────────
  useEffect(() => {
    if (view === 'app' && userProfile) {
      fetchInventory();
      fetchCategories();
      fetchShelves();
    }
  }, [view, userProfile]);

  const fetchInventory = async () => {
    const { data } = await supabase
      .from('kitchen_inventory_items')
      .select('*')
      .order('created_at', { ascending: false });
    if (data) setItems(data as KitchenInventoryItem[]);
  };

  const fetchCategories = async () => {
    const { data } = await supabase
      .from('kitchen_categories')
      .select('*')
      .order('name');
    if (data) setCategories(data as KitchenCategory[]);
  };

  const fetchShelves = async () => {
    const { data } = await supabase
      .from('kitchen_shelves')
      .select('*')
      .order('name');
    if (data) setShelves(data as KitchenShelf[]);
  };

  // ─── Navbar resize observer ─────────────────────────────────────────────────
  useEffect(() => {
    if (!navRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setNavWidth(entry.contentRect.width);
      }
    });
    observer.observe(navRef.current);
    return () => observer.disconnect();
  }, []);

  // ─── Sync theme ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (isDarkMode) {
      document.body.classList.add('dark-theme');
    } else {
      document.body.classList.remove('dark-theme');
    }
  }, [isDarkMode]);

  // ─── Auth handlers ──────────────────────────────────────────────────────────
  const handleAuthSuccess = (profile: Profile) => {
    setUserProfile(profile);
    setView('app');
    setCurrentTab('home');
  };

  const handleLogout = () => {
    setUserProfile(null);
    setItems([]);
    setView('splash');
    setCurrentTab('home');
  };

  // ─── Inventory helpers ──────────────────────────────────────────────────────
  const handleAddItem = async (newItem: Omit<KitchenInventoryItem, 'id' | 'created_at' | 'updated_at'>) => {
    const { data, error } = await supabase
      .from('kitchen_inventory_items')
      .insert([{
        ...newItem,
        created_by: userProfile?.id,
        status: getItemStatus(newItem.quantity),
      }])
      .select()
      .single();
    if (!error && data) {
      setItems([data as KitchenInventoryItem, ...items]);
      showToast(`Product "${newItem.name}" added successfully!`, 'success');
    } else {
      showToast(error?.message || 'Failed to add product', 'error');
    }
  };

  const handleEditItem = async (id: string, updatedFields: Partial<KitchenInventoryItem>) => {
    const existing = items.find(i => i.id === id);
    const newQty = updatedFields.quantity ?? existing?.quantity ?? 0;
    const merged = { ...updatedFields, status: getItemStatus(newQty) };

    const { data, error } = await supabase
      .from('kitchen_inventory_items')
      .update(merged)
      .eq('id', id)
      .select()
      .single();
    if (!error && data) {
      setItems(items.map(i => i.id === id ? data as KitchenInventoryItem : i));
      showToast(`Product "${data.name}" updated successfully!`, 'success');
    } else {
      showToast(error?.message || 'Failed to update product', 'error');
    }
  };

  const handleDeleteItem = async (id: string) => {
    const existing = items.find(i => i.id === id);
    const { data, error } = await supabase
      .from('kitchen_inventory_items')
      .delete()
      .eq('id', id)
      .select();
    if (!error && data && data.length > 0) {
      setItems(items.filter(i => i.id !== id));
      showToast(`Product "${existing?.name || 'Item'}" deleted successfully!`, 'success');
    } else {
      showToast(error?.message || 'Deletion blocked by database security policies. Please run the RLS_setup.sql script.', 'error');
    }
  };

  // ─── Barcode scan: increment quantity + log ─────────────────────────────────
  const handleIncrementItemStock = async (barcode: string) => {
    const item = items.find(i => i.id === barcode || i.name.toLowerCase() === barcode.toLowerCase());
    if (!item) {
      showToast('Scanned item not found in inventory', 'error');
      return;
    }

    const prevQty = item.quantity;
    const newQty = prevQty + 1;

    try {
      const { error: updateError } = await supabase
        .from('kitchen_inventory_items')
        .update({ quantity: newQty, status: getItemStatus(newQty) })
        .eq('id', item.id);
      if (updateError) throw updateError;

      const { error: logError } = await supabase.from('kitchen_inventory_logs').insert([{
        item_id: item.id,
        action_type: 'scan_add',
        quantity_change: 1,
        previous_quantity: prevQty,
        new_quantity: newQty,
        comment: 'Barcode scan',
        user_id: userProfile?.id,
      }]);
      if (logError) throw logError;

      setItems(items.map(i =>
        i.id === item.id
          ? { ...i, quantity: newQty, status: getItemStatus(newQty) }
          : i
      ));
      showToast(`Incremented "${item.name}" stock by 1!`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to increment stock', 'error');
    }
  };

  // ─── Notch SVG Curve ────────────────────────────────────────────────────────
  const navHeight = 68;
  const navRadius = navHeight / 2;
  const cx = navWidth / 2;
  const notchRadius = 38;
  const shoulderWidth = 18;
  const notchDepth = 40;
  const x0 = cx - notchRadius - shoulderWidth;
  const x1 = cx - 16;
  const x2 = cx - 42;
  const x3 = cx;
  const x4 = cx + 48;
  const x5 = cx + 18;
  const x6 = cx + notchRadius + shoulderWidth;

  const notchPathD = `
    M 0,${navRadius}
    A ${navRadius},${navRadius} 0 0,1 ${navRadius},0
    L ${x0},0
    C ${x1},0 ${x2},${notchDepth} ${x3},${notchDepth}
    C ${x4},${notchDepth} ${x5},0 ${x6},0
    L ${navWidth - navRadius},0
    A ${navRadius},${navRadius} 0 0,1 ${navWidth},${navRadius}
    L ${navWidth},${navHeight - navRadius}
    A ${navRadius},${navRadius} 0 0,1 ${navWidth - navRadius},${navHeight}
    L ${navRadius},${navHeight}
    A ${navRadius},${navRadius} 0 0,1 0,${navHeight - navRadius}
    Z
  `.replace(/\s+/g, ' ').trim();

  // ─── Loading screen ─────────────────────────────────────────────────────────
  if (authLoading) {
    return (
      <div className="app-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{
            width: '56px', height: '56px', borderRadius: '50%',
            background: 'var(--primary-gradient)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 16px',
            boxShadow: 'var(--accent-glow)',
            animation: 'pulse 1.5s ease-in-out infinite'
          }}>
            <Package size={28} color="white" />
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Restoring session…</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`app-container ${isDarkMode ? 'dark-theme' : ''} ${view === 'app' ? 'app-logged-in' : 'app-auth-flow'}`}>
      {view === 'splash' && (
        <Splash
          onGetStarted={() => setView('login')}
          onNavigateToRegister={() => setView('register')}
        />
      )}

      {(view === 'login' || view === 'register') && (
        <Auth
          initialMode={view}
          onSuccess={handleAuthSuccess}
          onNavigateToSplash={() => setView('splash')}
        />
      )}

      {view === 'app' && userProfile && (
        <>
          <div className="app-main-layout">
          {/* Side Navigation Sidebar - Desktop Only */}
          <aside className="side-navigation">
            <div className="side-nav-brand">
              <div className="side-nav-logo">
                <Package size={22} color="var(--accent-text)" />
              </div>
              <span className="side-nav-title">Gostock</span>
            </div>

            <div className="side-nav-links">
              <button
                className={`side-nav-link ${currentTab === 'home' ? 'active' : ''}`}
                onClick={() => setCurrentTab('home')}
              >
                <Home size={20} style={{ minWidth: '20px' }} />
                <span>Home</span>
              </button>
              
              <button
                className={`side-nav-link ${currentTab === 'inventory' ? 'active' : ''}`}
                onClick={() => setCurrentTab('inventory')}
              >
                <Package size={20} style={{ minWidth: '20px' }} />
                <span>Inventory</span>
              </button>

              <button
                className={`side-nav-link ${currentTab === 'scan' ? 'active' : ''}`}
                onClick={() => setCurrentTab('scan')}
              >
                <Scan size={20} style={{ minWidth: '20px' }} />
                <span>Scanner</span>
              </button>

              <button
                className={`side-nav-link ${currentTab === 'users' ? 'active' : ''}`}
                onClick={() => setCurrentTab('users')}
              >
                <Users2 size={20} style={{ minWidth: '20px' }} />
                <span>Users</span>
              </button>

              <button
                className={`side-nav-link ${currentTab === 'settings' ? 'active' : ''}`}
                onClick={() => setCurrentTab('settings')}
              >
                <div style={{
                  width: '20px', height: '20px', borderRadius: '50%',
                  background: ROLE_COLORS[userProfile.role].gradient,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '9px', fontWeight: 700, color: 'white',
                  overflow: 'hidden',
                  border: '1px solid var(--text-muted)',
                  flexShrink: 0
                }}>
                  {userProfile.avatar_url ? (
                    <img src={userProfile.avatar_url} alt={userProfile.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    getInitials(userProfile.full_name)
                  )}
                </div>
                <span>Profile & Settings</span>
              </button>
            </div>

            <div className="side-nav-footer">
              <div className="side-nav-user">
                <div style={{
                  width: '38px', height: '38px', borderRadius: '50%',
                  background: ROLE_COLORS[userProfile.role].gradient,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '13px', fontWeight: 700, color: 'white',
                  overflow: 'hidden',
                  border: '1.5px solid var(--text-muted)',
                  flexShrink: 0
                }}>
                  {userProfile.avatar_url ? (
                    <img src={userProfile.avatar_url} alt={userProfile.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    getInitials(userProfile.full_name)
                  )}
                </div>
                <div className="side-nav-user-info">
                  <span className="user-name">{userProfile.full_name?.split(' ')[0]}</span>
                  <span className="user-role" style={{ color: ROLE_COLORS[userProfile.role].solid }}>
                    {ROLE_LABELS[userProfile.role]}
                  </span>
                </div>
              </div>
              <button className="side-nav-logout-btn" onClick={handleLogout}>
                <LogOut size={16} />
                <span>Log Out</span>
              </button>
            </div>
          </aside>

          {/* Main Content Area based on Tab */}
          <div className="main-content-wrapper">
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {currentTab === 'home' && (
              <Dashboard
                userProfile={userProfile}
                items={items}
                onNavigateToTab={(tab) => setCurrentTab(tab as any)}
                onRefreshItems={fetchInventory}
              />
            )}
            {currentTab === 'inventory' && (
              <Inventory
                userProfile={userProfile}
                items={items}
                categories={categories}
                shelves={shelves}
                onAddItem={handleAddItem}
                onEditItem={handleEditItem}
                onDeleteItem={handleDeleteItem}
                onRefreshItems={fetchInventory}
                onRefreshCategories={fetchCategories}
                onRefreshShelves={fetchShelves}
                showToast={showToast}
              />
            )}
            {currentTab === 'scan' && (
              <Scanner
                items={items}
                onIncrementItemStock={handleIncrementItemStock}
                onNavigateToTab={(tab) => setCurrentTab(tab as any)}
              />
            )}
            {currentTab === 'users' && (
              <UsersPage
                userProfile={userProfile}
                onUpdateProfile={(updated) => setUserProfile(updated)}
                showToast={showToast}
              />
            )}
            {currentTab === 'settings' && (
              <Settings
                userProfile={userProfile}
                isDarkMode={isDarkMode}
                onToggleTheme={() => setIsDarkMode(!isDarkMode)}
                onLogout={handleLogout}
                onUpdateProfile={(updated) => setUserProfile(updated)}
                showToast={showToast}
                onRefreshCategories={fetchCategories}
                onRefreshShelves={fetchShelves}
              />
            )}
          </div>
          </div>
          </div>

          {/* Bottom Tab Navigation Bar */}
          <nav className="tab-navigation" ref={navRef}>
            {/* SVG Background Path with shadow and border */}
            <svg
              className="tab-navigation-svg"
              style={{
                position: 'absolute',
                top: '-1px',
                left: '-1px',
                width: 'calc(100% + 2px)',
                height: 'calc(100% + 2px)',
                zIndex: -1,
                pointerEvents: 'none',
              }}
            >
              <defs>
                <clipPath id="tab-notch-clip">
                  <path d={notchPathD} />
                </clipPath>
              </defs>
              <path
                d={notchPathD}
                fill="var(--nav-bg)"
                stroke="var(--nav-border)"
                strokeWidth="1.5"
                style={{
                  filter: isDarkMode
                    ? 'drop-shadow(0px 8px 24px rgba(0, 0, 0, 0.4))'
                    : 'drop-shadow(0px 8px 24px rgba(142, 131, 106, 0.15))',
                }}
              />
            </svg>

            {/* Glass Blur Background Layer */}
            <div
              className="tab-navigation-bg-blur"
              style={{
                position: 'absolute',
                top: 0, left: 0, right: 0, bottom: 0,
                zIndex: -2,
                clipPath: 'url(#tab-notch-clip)',
                backdropFilter: 'blur(25px)',
                WebkitBackdropFilter: 'blur(25px)',
              }}
            />

            {/* Home */}
            <div
              className={`tab-item ${currentTab === 'home' ? 'active' : ''}`}
              onClick={() => setCurrentTab('home')}
            >
              <div style={{
                width: currentTab === 'home' ? '46px' : '24px',
                height: currentTab === 'home' ? '46px' : '24px',
                borderRadius: '50%',
                background: currentTab === 'home' ? 'var(--primary-gradient)' : 'none',
                color: currentTab === 'home' ? 'var(--accent-text)' : 'var(--text-muted)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: currentTab === 'home' ? 'var(--accent-glow)' : 'none',
                transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
              }}>
                <Home size={currentTab === 'home' ? 22 : 20} />
              </div>
            </div>

            {/* Inventory */}
            <div
              className={`tab-item ${currentTab === 'inventory' ? 'active' : ''}`}
              onClick={() => setCurrentTab('inventory')}
            >
              <div style={{
                width: currentTab === 'inventory' ? '46px' : '24px',
                height: currentTab === 'inventory' ? '46px' : '24px',
                borderRadius: '50%',
                background: currentTab === 'inventory' ? 'var(--primary-gradient)' : 'none',
                color: currentTab === 'inventory' ? 'var(--accent-text)' : 'var(--text-muted)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: currentTab === 'inventory' ? 'var(--accent-glow)' : 'none',
                transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
              }}>
                <Package size={currentTab === 'inventory' ? 22 : 20} />
              </div>
            </div>

            {/* Floating Scan Button */}
            <div
              className="tab-item-scan"
              onClick={() => setCurrentTab('scan')}
              style={{
                boxShadow: currentTab === 'scan' ? '0 0 15px var(--primary-accent)' : 'var(--accent-glow)',
              }}
            >
              <Scan size={24} />
            </div>

            {/* Users — visible to all, filtered by role */}
            <div
              className={`tab-item ${currentTab === 'users' ? 'active' : ''}`}
              onClick={() => setCurrentTab('users')}
            >
              <div style={{
                width: currentTab === 'users' ? '46px' : '24px',
                height: currentTab === 'users' ? '46px' : '24px',
                borderRadius: '50%',
                background: currentTab === 'users' ? 'var(--primary-gradient)' : 'none',
                color: currentTab === 'users' ? 'var(--accent-text)' : 'var(--text-muted)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: currentTab === 'users' ? 'var(--accent-glow)' : 'none',
                transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
              }}>
                <Users2 size={currentTab === 'users' ? 22 : 20} />
              </div>
            </div>

            {/* Profile / Settings */}
            <div
              className={`tab-item ${currentTab === 'settings' ? 'active' : ''}`}
              onClick={() => setCurrentTab('settings')}
            >
              <div style={{
                width: currentTab === 'settings' ? '46px' : '24px',
                height: currentTab === 'settings' ? '46px' : '24px',
                borderRadius: '50%',
                background: currentTab === 'settings' ? 'var(--primary-gradient)' : 'none',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: currentTab === 'settings' ? 'var(--accent-glow)' : 'none',
                transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                padding: currentTab === 'settings' ? '2.5px' : '0'
              }}>
                <div style={{
                  width: '100%', height: '100%', borderRadius: '50%',
                  background: ROLE_COLORS[userProfile.role].gradient,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '12px', fontWeight: 700, color: 'white',
                  border: currentTab === 'settings' ? '1.5px solid #fff' : '1.5px solid var(--text-muted)',
                  overflow: 'hidden',
                  padding: userProfile.avatar_url ? '0px' : (currentTab === 'settings' ? '14px' : '6px'),
                }}>
                  {userProfile.avatar_url ? (
                    <img src={userProfile.avatar_url} alt={userProfile.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    getInitials(userProfile.full_name)
                  )}
                </div>
              </div>
            </div>
          </nav>

          {/* Toast Notification Overlay */}
          <div style={{
            position: 'fixed',
            top: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 999999,
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            width: '90%',
            maxWidth: '360px',
            pointerEvents: 'none'
          }}>
            {toasts.map(toast => {
              const borderLeftColor = toast.type === 'error' ? 'var(--status-danger)' :
                                      toast.type === 'info' ? 'var(--status-info)' : 'var(--status-success)';
              const toastIcon = toast.type === 'error' ? <AlertCircle size={16} color="var(--status-danger)" /> :
                                toast.type === 'info' ? <Info size={16} color="var(--status-info)" /> :
                                                        <CheckCircle2 size={16} color="var(--status-success)" />;
              return (
                <div
                  key={toast.id}
                  style={{
                    background: 'var(--glass-bg)',
                    backdropFilter: 'blur(20px)',
                    WebkitBackdropFilter: 'blur(20px)',
                    border: '1px solid var(--glass-border)',
                    borderLeft: `4px solid ${borderLeftColor}`,
                    borderRadius: '14px',
                    padding: '12px 16px',
                    boxShadow: 'var(--glass-shadow), 0 8px 30px rgba(0, 0, 0, 0.08)',
                    color: 'var(--text-primary)',
                    fontSize: '13px',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    animation: 'toastSlideIn 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
                    pointerEvents: 'auto',
                    width: '100%',
                    boxSizing: 'border-box',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                    {toastIcon}
                  </div>
                  <span style={{
                    lineHeight: '1.4',
                    fontFamily: 'var(--font-sans)',
                    flex: 1,
                    userSelect: 'text'
                  }}>
                    {toast.message}
                  </span>
                  <button
                    onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: '4px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--text-muted)',
                      opacity: 0.6,
                      transition: 'opacity 0.2s',
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.opacity = '1'}
                    onMouseLeave={(e) => e.currentTarget.style.opacity = '0.6'}
                  >
                    <X size={14} />
                  </button>
                </div>
              );
            })}
          </div>

          <style>{`
            @keyframes toastSlideIn {
              from { transform: translateY(-20px); opacity: 0; }
              to { transform: translateY(0); opacity: 1; }
            }
          `}</style>
        </>
      )}
    </div>
  );
}

export default App;
