import { useState, useEffect, useRef } from 'react';
import { Home, Package, Users2, CheckCircle2, AlertCircle, Info, X, LogOut } from 'lucide-react';
import { Splash } from './components/Splash';
import { Auth } from './components/Auth';
import { Dashboard } from './components/Dashboard';
import { Inventory } from './components/Inventory';

import { UsersPage } from './components/Users';
import { Settings } from './components/Settings';
import { restoreSession } from './lib/auth';
import { supabase, getItemStatus, getInitials, ROLE_COLORS, ROLE_LABELS } from './lib/supabase';
import type { Profile, KitchenInventoryItem, KitchenCategory, Department } from './lib/supabase';

const getDeptLogo = (deptName: string) => {
  const lower = deptName.toLowerCase();
  if (lower.includes('amazon') || lower.includes('return')) {
    return '/AR.png';
  }
  if (lower.includes('kitchen') || lower.includes('food') || lower.includes('cook')) {
    return '/KI.png';
  }
  return '/logo.png'; // default fallback
};

function App() {
  const [view, setView] = useState<'splash' | 'login' | 'register' | 'app'>('splash');
  const [currentTab, setCurrentTab] = useState<'home' | 'inventory' | 'scan' | 'users' | 'settings'>('home');
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [userProfile, setUserProfile] = useState<Profile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Multiple Department Integration States
  const [departments, setDepartments] = useState<Department[]>([]);
  const [activeDepartment, setActiveDepartment] = useState<Department | null>(null);

  // Department Switcher States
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

  // Live Inventory Items State
  const [items, setItems] = useState<KitchenInventoryItem[]>([]);
  const [categories, setCategories] = useState<KitchenCategory[]>([]);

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

  // Fetch departments and set active department
  useEffect(() => {
    if (view === 'app' && userProfile) {
      supabase.from('departments').select('*').order('name').then(({ data }) => {
        if (data) {
          const depts = data as Department[];
          setDepartments(depts);

          // Resolve active department
          const savedDeptId = localStorage.getItem('hcc_active_department_id');
          const userDeptId = userProfile.department_id;

          let defaultActive: Department | null = null;
          if (userProfile.role === 'Karyakarta') {
            defaultActive = depts.find(d => d.id === savedDeptId) || depts.find(d => d.name.toLowerCase().includes('kitchen')) || depts[0] || null;
          } else {
            defaultActive = depts.find(d => d.id === userDeptId) || null;
          }
          setActiveDepartment(defaultActive);
        }
      });
    }
  }, [view, userProfile]);

  // ─── Fetch inventory when user is in app and active department is Kitchen ───
  useEffect(() => {
    const isKitchen = activeDepartment ? activeDepartment.name.toLowerCase().includes('kitchen') : true;
    if (view === 'app' && userProfile && isKitchen) {
      fetchInventory();
      fetchCategories();
    }
  }, [view, userProfile, activeDepartment]);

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

  const isAmazon = activeDepartment ? activeDepartment.name.toLowerCase().includes('amazon') : false;

  const getThemeStyles = () => {
    if (isAmazon) {
      return {
        '--primary-accent': '#10b981',
        '--primary-gradient': 'linear-gradient(135deg, #10b981 0%, #047857 100%)',
        '--accent-glow': isDarkMode ? '0 4px 20px rgba(16, 185, 129, 0.25)' : '0 4px 15px rgba(16, 185, 129, 0.4)',
        '--active-tab-indicator': '#10b981',
        '--accent-text': '#ffffff',
      } as React.CSSProperties;
    }
    return {} as React.CSSProperties;
  };

  return (
    <div 
      className={`app-container ${isDarkMode ? 'dark-theme' : ''} ${view === 'app' ? 'app-logged-in' : 'app-auth-flow'}`}
      style={getThemeStyles()}
    >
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

      {view === 'app' && userProfile && (() => {
        const isAmazon = activeDepartment ? activeDepartment.name.toLowerCase().includes('amazon') : false;

        return (
          <>
            <div className="app-main-layout">
              {/* Side Navigation Sidebar - Desktop Only */}
              <aside className="side-navigation">
                <div 
                  ref={userProfile.role === 'Karyakarta' ? deptDropdownRef : undefined}
                  style={{ position: 'relative', marginBottom: '32px' }}
                >
                  <div 
                    className="side-nav-brand"
                    onClick={() => {
                      if (userProfile.role === 'Karyakarta') {
                        setIsDeptDropdownOpen(!isDeptDropdownOpen);
                      }
                    }}
                    style={{ 
                      cursor: userProfile.role === 'Karyakarta' ? 'pointer' : 'default',
                      userSelect: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '8px',
                      borderRadius: '16px',
                      background: isDeptDropdownOpen ? 'rgba(255,255,255,0.06)' : 'transparent',
                      transition: 'background 0.2s',
                      marginBottom: 0
                    }}
                    onMouseEnter={(e) => {
                      if (userProfile.role === 'Karyakarta') {
                        e.currentTarget.style.background = 'rgba(255,255,255,0.04)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (userProfile.role === 'Karyakarta' && !isDeptDropdownOpen) {
                        e.currentTarget.style.background = 'transparent';
                      }
                    }}
                  >
                    <div 
                      className="side-nav-logo" 
                      style={{ 
                        overflow: 'hidden', 
                        padding: 0,
                        width: '40px',
                        height: '40px',
                        borderRadius: '12px',
                        background: 'none',
                        flexShrink: 0,
                        border: '1px solid var(--glass-border)'
                      }}
                    >
                      <img 
                        src={getDeptLogo(activeDepartment?.name || '')} 
                        alt={activeDepartment?.name || 'Logo'} 
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
                      <span 
                        className="side-nav-title" 
                        style={{ 
                          fontSize: '16px', 
                          fontWeight: 800,
                          color: 'var(--text-primary)',
                          whiteSpace: 'nowrap', 
                          overflow: 'hidden', 
                          textOverflow: 'ellipsis',
                          lineHeight: '1.2'
                        }}
                      >
                        {activeDepartment?.name || 'Gostock'}
                      </span>
                      {userProfile.role === 'Karyakarta' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '2px', marginTop: '2px' }}>
                          <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 500 }}>
                            Switch department
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Dropdown Menu */}
                  {isDeptDropdownOpen && userProfile.role === 'Karyakarta' && (
                    <div style={{
                      position: 'absolute',
                      top: '105%',
                      left: '0',
                      width: '240px',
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
                            setActiveDepartment(dept);
                            localStorage.setItem('hcc_active_department_id', dept.id);
                            setIsDeptDropdownOpen(false);
                            const isKitchenOrAmazon = dept.name.toLowerCase().includes('kitchen') || dept.name.toLowerCase().includes('amazon');
                            if (currentTab === 'scan' && isKitchenOrAmazon) setCurrentTab('home');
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
                    <span>{isAmazon ? 'Returns' : 'Inventory'}</span>
                  </button>

                  {/* {showScanTab && (
                    <button
                      className={`side-nav-link ${currentTab === 'scan' ? 'active' : ''}`}
                      onClick={() => setCurrentTab('scan')}
                    >
                      <Scan size={20} style={{ minWidth: '20px' }} />
                      <span>Scanner</span>
                    </button>
                  )} */}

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
                      activeDepartment={activeDepartment}
                      departments={departments}
                      setActiveDepartment={setActiveDepartment}
                      currentTab={currentTab}
                      setCurrentTab={setCurrentTab}
                    />
                  )}
                  {currentTab === 'inventory' && (
                    <Inventory
                      userProfile={userProfile}
                      items={items}
                      categories={categories}
                      onAddItem={handleAddItem}
                      onEditItem={handleEditItem}
                      onDeleteItem={handleDeleteItem}
                      onRefreshItems={fetchInventory}
                      onRefreshCategories={fetchCategories}
                      showToast={showToast}
                      activeDepartment={activeDepartment}
                      departments={departments}
                    />
                  )}
                  {/* {currentTab === 'scan' && showScanTab && (
                    <Scanner
                      items={items}
                      onIncrementItemStock={handleIncrementItemStock}
                      onNavigateToTab={(tab) => setCurrentTab(tab as any)}
                    />
                  )} */}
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
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Clean Horizontal Tab Navigation Bar */}
            <nav
              className="tab-navigation"
              ref={navRef}
              style={{
                position: 'fixed',
                bottom: '16px',
                left: '50%',
                transform: 'translateX(-50%)',
                height: '60px',
                background: 'var(--nav-bg)',
                border: '1px solid var(--nav-border)',
                borderRadius: '30px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-around',
                padding: '0 12px',
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
                boxShadow: isDarkMode
                  ? '0px 8px 24px rgba(0, 0, 0, 0.4)'
                  : '0px 8px 24px rgba(142, 131, 106, 0.15)',
                zIndex: 1000,
                width: 'calc(100% - 32px)',
                maxWidth: '210px',
              }}
            >
              {/* Home */}
              <div
                className={`tab-item ${currentTab === 'home' ? 'active' : ''}`}
                onClick={() => setCurrentTab('home')}
                style={{ cursor: 'pointer' }}
              >
                <div style={{
                  width: currentTab === 'home' ? '42px' : '24px',
                  height: currentTab === 'home' ? '42px' : '24px',
                  borderRadius: '50%',
                  background: currentTab === 'home' ? 'var(--primary-gradient)' : 'none',
                  color: currentTab === 'home' ? 'var(--accent-text)' : 'var(--text-muted)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: currentTab === 'home' ? 'var(--accent-glow)' : 'none',
                  transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
                }}>
                  <Home size={currentTab === 'home' ? 20 : 18} />
                </div>
              </div>

              {/* Inventory */}
              <div
                className={`tab-item ${currentTab === 'inventory' ? 'active' : ''}`}
                onClick={() => setCurrentTab('inventory')}
                style={{ cursor: 'pointer' }}
              >
                <div style={{
                  width: currentTab === 'inventory' ? '42px' : '24px',
                  height: currentTab === 'inventory' ? '42px' : '24px',
                  borderRadius: '50%',
                  background: currentTab === 'inventory' ? 'var(--primary-gradient)' : 'none',
                  color: currentTab === 'inventory' ? 'var(--accent-text)' : 'var(--text-muted)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: currentTab === 'inventory' ? 'var(--accent-glow)' : 'none',
                  transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
                }}>
                  <Package size={currentTab === 'inventory' ? 20 : 18} />
                </div>
              </div>

              {/* Scanner */}
              {/* {showScanTab && (
                <div
                  className={`tab-item ${currentTab === 'scan' ? 'active' : ''}`}
                  onClick={() => setCurrentTab('scan')}
                  style={{ cursor: 'pointer' }}
                >
                  <div style={{
                    width: currentTab === 'scan' ? '42px' : '24px',
                    height: currentTab === 'scan' ? '42px' : '24px',
                    borderRadius: '50%',
                    background: currentTab === 'scan' ? 'var(--primary-gradient)' : 'none',
                    color: currentTab === 'scan' ? 'var(--accent-text)' : 'var(--text-muted)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    boxShadow: currentTab === 'scan' ? 'var(--accent-glow)' : 'none',
                    transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
                  }}>
                    <Scan size={currentTab === 'scan' ? 20 : 18} />
                  </div>
                </div>
              )} */}

              {/* Users */}
              <div
                className={`tab-item ${currentTab === 'users' ? 'active' : ''}`}
                onClick={() => setCurrentTab('users')}
                style={{ cursor: 'pointer' }}
              >
                <div style={{
                  width: currentTab === 'users' ? '42px' : '24px',
                  height: currentTab === 'users' ? '42px' : '24px',
                  borderRadius: '50%',
                  background: currentTab === 'users' ? 'var(--primary-gradient)' : 'none',
                  color: currentTab === 'users' ? 'var(--accent-text)' : 'var(--text-muted)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: currentTab === 'users' ? 'var(--accent-glow)' : 'none',
                  transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
                }}>
                  <Users2 size={currentTab === 'users' ? 20 : 18} />
                </div>
              </div>

              {/* Profile / Settings */}
              <div
                className={`tab-item ${currentTab === 'settings' ? 'active' : ''}`}
                onClick={() => setCurrentTab('settings')}
                style={{ cursor: 'pointer' }}
              >
                <div style={{
                  width: currentTab === 'settings' ? '42px' : '24px',
                  height: currentTab === 'settings' ? '42px' : '24px',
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
        );
      })()}
    </div>
  );
}

export default App;