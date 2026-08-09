import React, { useState, useEffect, useRef } from 'react';
import * as LucideIcons from 'lucide-react';
import {
  Search, SlidersHorizontal, Plus, Trash2, X, DollarSign,
  Package, Share2, RefreshCw, Loader,
  Camera, UserPlus, FolderPlus, Layers, MapPin, ChevronRight,
  Star, ShieldAlert, ShieldCheck, FilePenLine
} from 'lucide-react';
import { canManageInventory, isViewOnly, supabase } from '../lib/supabase';
import type { Profile, KitchenInventoryItem, KitchenCategory, KitchenShelf, Department, UserRole } from '../lib/supabase';
import { CustomDropdown } from './CustomDropdown';

interface InventoryProps {
  userProfile: Profile;
  items: KitchenInventoryItem[];
  categories: KitchenCategory[];
  shelves: KitchenShelf[];
  onAddItem: (item: Omit<KitchenInventoryItem, 'id' | 'created_at' | 'updated_at'>) => Promise<void>;
  onEditItem: (id: string, updatedFields: Partial<KitchenInventoryItem>) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onRefreshItems: () => void;
  onRefreshCategories: () => void;
  onRefreshShelves: () => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const UNIT_OPTIONS = ['kg', 'grams', 'liters', 'ml', 'pcs', 'boxes', 'packets', 'bottles', 'cans'];
const STATUS_OPTIONS: KitchenInventoryItem['status'][] = ['In Stock', 'Low Stock', 'Out of Stock'];

const renderCategoryIcon = (iconName: string | null) => {
  if (!iconName) return '📁';
  const IconComp = (LucideIcons as any)[iconName];
  if (IconComp) {
    return <IconComp size={13} style={{ strokeWidth: 2.5 }} />;
  }
  return iconName;
};

export const Inventory: React.FC<InventoryProps> = ({
  userProfile,
  items,
  categories,
  shelves,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onRefreshItems,
  onRefreshCategories,
  onRefreshShelves,
  showToast,
}) => {
  const role = userProfile.role;
  const canEdit = canManageInventory(role);
  const viewOnly = isViewOnly(role);

  const [searchQuery, setSearchQuery] = useState('');
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [filterUnit, setFilterUnit] = useState<string>('All');
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'name' | 'quantity' | 'price' | 'updated'>('updated');

  // Drawer state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<KitchenInventoryItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<KitchenInventoryItem | null>(null);
  const [drawerMode, setDrawerMode] = useState<'details' | 'form'>('details');
  const [descExpanded, setDescExpanded] = useState(false);
  // const [favorites, setFavorites] = useState<string[]>(() => {
  //   try {
  //     const saved = localStorage.getItem('hcc_favorites');
  //     return saved ? JSON.parse(saved) : [];
  //   } catch {
  //     return [];
  //   }
  // });

  // const toggleFavorite = (id: string) => {
  //   setFavorites(prev => {
  //     const updated = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id];
  //     localStorage.setItem('hcc_favorites', JSON.stringify(updated));
  //     return updated;
  //   });
  // };

  const currentItem = editingItem ? items.find(i => i.id === editingItem.id) || editingItem : null;

  const handleQuantityStepDetails = async (step: number) => {
    if (!currentItem) return;
    const newQty = Math.max(0, currentItem.quantity + step);
    setFormQuantity(newQty);
    try {
      await onEditItem(currentItem.id, { quantity: newQty });
    } catch (err: any) {
      showToast(err.message || 'Failed to update quantity', 'error');
    }
  };

  // Form fields
  const [formName, setFormName] = useState('');
  const [formUnit, setFormUnit] = useState('kg');
  const [formQuantity, setFormQuantity] = useState<number>(0);
  const [formPrice, setFormPrice] = useState<number>(0);
  const [formDescription, setFormDescription] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formCategoryId, setFormCategoryId] = useState('');
  const [formShelfId, setFormShelfId] = useState('');
  const [formStatus, setFormStatus] = useState<KitchenInventoryItem['status']>('In Stock');

  // Add Options drawer & forms state
  const [activeModal, setActiveModal] = useState<'user' | 'department' | 'shelf' | 'category' | 'product_choices' | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);

  // Category form state
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  // Shelf form state
  const [shelfName, setShelfName] = useState('');

  // Department form state
  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');

  // User form state
  const [userEmail, setUserEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userFullName, setUserFullName] = useState('');
  const [userRole, setUserRole] = useState<UserRole>('Bhakto');
  const [userDeptId, setUserDeptId] = useState('');

  // Image Upload state
  const [productImageFile, setProductImageFile] = useState<File | null>(null);
  const [productImageUploading, setProductImageUploading] = useState(false);
  const [productImagePreview, setProductImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch departments when Karyakarta is adding a user
  useEffect(() => {
    if (role === 'Karyakarta') {
      supabase.from('departments').select('*').order('name').then(({ data }) => {
        if (data) setDepartments(data as Department[]);
      });
    }
  }, [role]);

  const openAddDrawer = () => {
    if (!canEdit) return;
    setEditingItem(null);
    setFormName('');
    setFormUnit('kg');
    setFormQuantity(0);
    setFormPrice(0);
    setFormDescription('');
    setFormImageUrl('');
    setFormCategoryId('');
    setFormShelfId('');
    setFormStatus('In Stock');
    setProductImageFile(null);
    setProductImagePreview(null);
    setDrawerMode('form');
    setIsDrawerOpen(true);
  };

  const openEditDrawer = (item: KitchenInventoryItem) => {
    setEditingItem(item);
    setFormName(item.name);
    setFormUnit(item.unit);
    setFormQuantity(item.quantity);
    setFormPrice(item.price);
    setFormDescription(item.description ?? '');
    setFormImageUrl(item.image_url ?? '');
    setFormCategoryId(item.category_id ?? '');
    setFormShelfId(item.shelf_id ?? '');
    setFormStatus(item.status);
    setProductImageFile(null);
    setProductImagePreview(null);
    setDrawerMode('details');
    setDescExpanded(false);
    setIsDrawerOpen(true);
  };

  const handlePlusClick = () => {
    if (!canEdit) return;
    if (role === 'Karyakarta' || role === 'Leader') {
      setActiveModal('product_choices');
    } else {
      openAddDrawer();
    }
  };

  const handleProductImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProductImageFile(file);
    setProductImagePreview(URL.createObjectURL(file));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    if (!editingItem && !productImageFile) {
      alert('Product image is required');
      return;
    }

    setSaving(true);
    try {
      let finalImageUrl = formImageUrl;

      if (productImageFile) {
        setProductImageUploading(true);
        const fileExt = productImageFile.name.split('.').pop() || 'png';
        const filePath = `products/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;

        const { error: uploadError } = await supabase.storage
          .from('hcc-media')
          .upload(filePath, productImageFile);

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
          .from('hcc-media')
          .getPublicUrl(filePath);

        finalImageUrl = publicUrl;
      }

      const payload = {
        name: formName.trim(),
        unit: formUnit,
        quantity: Number(formQuantity),
        price: Number(formPrice),
        description: formDescription || null,
        image_url: finalImageUrl || null,
        category_id: formCategoryId || null,
        shelf_id: formShelfId || null,
        status: formStatus,
        created_by: userProfile.id,
      };

      if (editingItem) {
        await onEditItem(editingItem.id, payload);
      } else {
        await onAddItem(payload);
      }
      setIsDrawerOpen(false);
      setProductImageFile(null);
      setProductImagePreview(null);
    } catch (err: any) {
      alert(err.message || 'Failed to save product');
    } finally {
      setSaving(false);
      setProductImageUploading(false);
    }
  };

  const handleAddCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('kitchen_categories')
        .insert([{
          name: catName.trim(),
          description: catDesc.trim() || null,
          icon: '📦',
          color: '#f59e0b'
        }]);
      if (error) throw error;
      onRefreshCategories();
      showToast(`Category "${catName.trim()}" added successfully!`, 'success');
      setActiveModal(null);
      setCatName('');
      setCatDesc('');
    } catch (err: any) {
      showToast(err.message || 'Failed to add category', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddShelfSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shelfName.trim()) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('kitchen_shelves')
        .insert([{ name: shelfName.trim() }]);
      if (error) throw error;
      onRefreshShelves();
      showToast(`Shelf location "${shelfName.trim()}" added successfully!`, 'success');
      setActiveModal(null);
      setShelfName('');
    } catch (err: any) {
      showToast(err.message || 'Failed to add shelf location', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddDeptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim()) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('departments')
        .insert([{ name: deptName.trim(), description: deptDesc.trim() }]);
      if (error) throw error;
      showToast(`Department "${deptName.trim()}" added successfully!`, 'success');
      setActiveModal(null);
      setDeptName('');
      setDeptDesc('');
    } catch (err: any) {
      showToast(err.message || 'Failed to add department', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userEmail.trim() || !userPassword.trim() || !userFullName.trim()) return;
    setSaving(true);
    try {
      // 1. Sign up user via supabase auth
      const { data, error } = await supabase.auth.signUp({
        email: userEmail.trim(),
        password: userPassword.trim(),
        options: { data: { full_name: userFullName.trim() } }
      });
      if (error) throw error;
      if (!data.user) throw new Error('User sign up failed.');

      // Allow profile trigger to run, then update
      await new Promise(resolve => setTimeout(resolve, 1000));

      // 2. Elevate/Update profile role and department
      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          role: userRole,
          department_id: userDeptId || null
        })
        .eq('id', data.user.id);

      if (updateError) throw updateError;

      showToast(`User "${userFullName.trim()}" created successfully!`, 'success');
      setActiveModal(null);
      setUserEmail('');
      setUserPassword('');
      setUserFullName('');
      setUserRole('Bhakto');
      setUserDeptId('');
    } catch (err: any) {
      showToast(err.message || 'Failed to add user', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editingItem) return;
    setDeleteConfirmItem(editingItem);
  };

  const handleQuantityStep = async (step: number) => {
    const newQty = Math.max(0, formQuantity + step);
    setFormQuantity(newQty);
    if (editingItem) {
      try {
        await onEditItem(editingItem.id, { quantity: newQty });
      } catch (err: any) {
        showToast(err.message || 'Failed to update quantity', 'error');
      }
    }
  };

  // Get all unique units from items
  const availableUnits = ['All', ...Array.from(new Set(items.map(i => i.unit)))];

  // Filter & sort items
  const filteredItems = items
    .filter(item => {
      const q = searchQuery.toLowerCase();
      const matchSearch = !q || item.name.toLowerCase().includes(q) || (item.description ?? '').toLowerCase().includes(q);
      const matchStatus = filterStatus === 'All' || item.status === filterStatus;
      const matchUnit = filterUnit === 'All' || item.unit === filterUnit;
      const matchCategory = filterCategory === 'All' || item.category_id === filterCategory;
      return matchSearch && matchStatus && matchUnit && matchCategory;
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'quantity') return b.quantity - a.quantity;
      if (sortBy === 'price') return b.price - a.price;
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });

  const activeFilterCount = [filterStatus !== 'All', filterUnit !== 'All', filterCategory !== 'All', sortBy !== 'updated'].filter(Boolean).length;

  return (
    <div className="app-view-container" style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', paddingBottom: '90px' }}>

      {/* Header */}
      <div style={{ textAlign: 'center', margin: '20px 0 16px 0', position: 'relative' }}>
        <h2 style={{ fontSize: '22px', fontWeight: 800 }}>
          {viewOnly ? 'Stock Overview' : 'Inventory'}
        </h2>
        <button
          onClick={onRefreshItems}
          style={{
            position: 'absolute', right: '20px', top: '0',
            background: 'none', border: 'none', color: 'var(--text-muted)',
            cursor: 'pointer', padding: '4px',
          }}
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {/* Search Bar + Filter (no horizontal scroll chips) */}
      <div style={{ padding: '0 20px', marginBottom: '0' }}>
        <div className="glass-card-inset" style={{
          display: 'flex',
          alignItems: 'center',
          padding: '0 16px',
          height: '52px',
          borderRadius: showFilterPanel ? '18px 18px 0 0' : '18px',
          transition: 'border-radius 0.2s ease',
        }}>
          <Search size={18} color="var(--text-muted)" style={{ marginRight: '10px', flexShrink: 0 }} />
          <input
            type="text"
            placeholder="Search items..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              background: 'none', border: 'none', outline: 'none',
              width: '100%', fontSize: '14px', color: 'var(--text-primary)'
            }}
          />
          <button
            onClick={() => setShowFilterPanel(!showFilterPanel)}
            style={{
              background: activeFilterCount > 0 ? 'var(--primary-gradient)' : 'none',
              border: 'none',
              color: activeFilterCount > 0 ? 'white' : 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: activeFilterCount > 0 ? '4px 10px' : '4px',
              borderRadius: '20px',
              fontSize: '12px',
              fontWeight: 600,
              flexShrink: 0,
            }}
          >
            <SlidersHorizontal size={16} />
            {activeFilterCount > 0 && <span>{activeFilterCount}</span>}
          </button>
        </div>

        {/* Slide-down Filter Panel */}
        {showFilterPanel && (
          <div style={{
            background: 'var(--glass-bg)',
            border: '1px solid var(--glass-border)',
            borderTop: 'none',
            borderRadius: '0 0 18px 18px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            animation: 'fadeIn 0.2s ease',
          }}>
            {/* Status Filter */}
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Status
              </label>
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                {['All', ...STATUS_OPTIONS].map(s => (
                  <button
                    key={s}
                    onClick={() => setFilterStatus(s)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '10px',
                      border: '1px solid var(--glass-border)',
                      background: filterStatus === s ? 'var(--primary-gradient)' : 'var(--input-bg)',
                      color: filterStatus === s ? 'var(--accent-text)' : 'var(--text-secondary)',
                      fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Unit Filter */}
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Unit
              </label>
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                {availableUnits.map(u => (
                  <button
                    key={u}
                    onClick={() => setFilterUnit(u)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '10px',
                      border: '1px solid var(--glass-border)',
                      background: filterUnit === u ? 'var(--primary-gradient)' : 'var(--input-bg)',
                      color: filterUnit === u ? 'var(--accent-text)' : 'var(--text-secondary)',
                      fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Filter */}
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Category
              </label>
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                {['All', ...categories.map(c => c.name)].map(catName => {
                  const cat = categories.find(c => c.name === catName);
                  const catId = cat ? cat.id : 'All';
                  const isActive = filterCategory === catId;
                  const catColor = cat ? (cat.color || '#f59e0b') : null;
                  return (
                    <button
                      key={catId}
                      onClick={() => setFilterCategory(catId)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '10px',
                        border: isActive
                          ? (catColor ? `1px solid ${catColor}` : '1px solid var(--primary-accent)')
                          : '1px solid var(--glass-border)',
                        background: isActive
                          ? (catColor ? `${catColor}20` : 'var(--primary-gradient)')
                          : 'var(--input-bg)',
                        color: isActive
                          ? (catColor ? catColor : 'var(--accent-text)')
                          : 'var(--text-secondary)',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        boxShadow: isActive && catColor ? `0 2px 6px ${catColor}15` : 'none'
                      }}
                    >
                      {cat && <span style={{ display: 'flex', alignItems: 'center' }}>{renderCategoryIcon(cat.icon)}</span>}
                      <span>{catName}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sort */}
            <div>
              <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Sort By
              </label>
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                {([['updated', 'Latest'], ['name', 'Name'], ['quantity', 'Quantity'], ['price', 'Price']] as const).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => setSortBy(val)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '10px',
                      border: '1px solid var(--glass-border)',
                      background: sortBy === val ? 'var(--primary-gradient)' : 'var(--input-bg)',
                      color: sortBy === val ? 'var(--accent-text)' : 'var(--text-secondary)',
                      fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Clear button */}
            {activeFilterCount > 0 && (
              <button
                onClick={() => { setFilterStatus('All'); setFilterUnit('All'); setSortBy('updated'); }}
                style={{
                  background: 'none', border: '1px solid var(--glass-border)',
                  color: 'var(--text-secondary)', borderRadius: '10px',
                  padding: '8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                  textAlign: 'center',
                }}
              >
                Clear All Filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Items Count */}
      <div style={{ padding: '10px 20px 6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
          {filteredItems.length} item{filteredItems.length !== 1 ? 's' : ''}
          {activeFilterCount > 0 ? ' (filtered)' : ''}
        </span>
      </div>

      {/* Scrollable Grid */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '6px 20px 20px 20px' }}>
        <div className="inventory-grid">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="glass-panel"
              onClick={() => openEditDrawer(item)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                padding: '10px',
                borderRadius: '24px',
                position: 'relative',
                overflow: 'hidden',
                cursor: 'pointer',
                transition: 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.3s ease',
                border: '1px solid var(--glass-border)'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-6px)';
                e.currentTarget.style.boxShadow = '0 12px 24px rgba(142, 131, 106, 0.12)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = 'var(--glass-shadow)';
              }}
            >
              {/* Image */}
              <div style={{
                position: 'relative',
                width: '100%',
                aspectRatio: '1',
                borderRadius: '18px',
                overflow: 'hidden',
                background: 'var(--input-bg)',
                border: '1px solid var(--glass-border)',
              }}>
                {item.image_url ? (
                  <img src={item.image_url} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '36px' }}>
                    📦
                  </div>
                )}

                {/* Gradient overlay */}
                <div style={{
                  position: 'absolute', bottom: 0, left: 0, width: '100%', height: '40%',
                  background: 'linear-gradient(to top, rgba(0, 0, 0, 0.35) 0%, transparent 100%)',
                  pointerEvents: 'none'
                }} />

                {/* Status Badge */}
                <div style={{
                  position: 'absolute', top: '8px', left: '8px',
                  padding: '3px 8px', borderRadius: '20px',
                  fontSize: '10px', fontWeight: 700,
                  background: item.status === 'Out of Stock' ? 'rgba(234, 84, 85, 0.9)' :
                    item.status === 'Low Stock' ? 'rgba(255, 159, 67, 0.9)' : 'rgba(40, 199, 111, 0.9)',
                  color: 'white',
                }}>
                  {item.status === 'In Stock' ? 'In Stock' : item.status === 'Low Stock' ? 'Low' : 'Out'}
                </div>

                {/* Share Button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (navigator.share) {
                      navigator.share({ title: item.name, text: `${item.name} - Qty: ${item.quantity} ${item.unit}` }).catch(() => { });
                    }
                  }}
                  style={{
                    position: 'absolute', top: '8px', right: '8px',
                    width: '30px', height: '30px', borderRadius: '50%',
                    background: 'rgba(255, 255, 255, 0.85)',
                    border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#2c2518', cursor: 'pointer',
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.12)',
                    transition: 'transform var(--transition-fast)',
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
                  onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                >
                  <Share2 size={13} />
                </button>
              </div>

              {/* Info */}
              <div style={{ marginTop: '10px', padding: '0 4px', display: 'flex', flexDirection: 'column', gap: '3px', paddingBottom: '32px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: '22px' }}>
                  <span style={{ color: '#ff6b6b', fontSize: '12px', fontWeight: 700, fontFamily: 'var(--font-heading)' }}>
                    {item.quantity === 0 ? 'Out of Stock' : `${item.quantity} ${item.unit} left`}
                  </span>

                  {item.category_id && (() => {
                    const cat = categories.find(c => c.id === item.category_id);
                    if (!cat) return null;
                    const catColor = cat.color || '#f59e0b';
                    return (
                      <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '2px 8px',
                        borderRadius: '20px',
                        background: `${catColor}15`,
                        border: `1px solid ${catColor}33`,
                        color: catColor,
                        fontSize: '9px',
                        fontWeight: 700,
                        boxShadow: `0 2px 6px ${catColor}12`
                      }}>
                        <span style={{ display: 'flex', alignItems: 'center' }}>{renderCategoryIcon(cat.icon)}</span>
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '80px' }}>
                          {cat.name}
                        </span>
                      </div>
                    );
                  })()}
                </div>

                {item.shelf_id && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '3px', color: 'var(--text-muted)', fontSize: '10px', marginTop: '2px' }}>
                    <span>📍</span>
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '120px' }}>
                      {shelves.find(s => s.id === item.shelf_id)?.name || 'Unknown Shelf'}
                    </span>
                  </div>
                )}

                {item.description && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-secondary)', fontSize: '11px' }}>
                    <Package size={10} />
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '80px' }}>
                      {item.description}
                    </span>
                  </div>
                )}

                <h4 style={{
                  fontSize: '14px', fontWeight: 700,
                  color: 'var(--text-primary)',
                  fontFamily: 'var(--font-heading)',
                  lineHeight: '1.2', marginTop: '2px',
                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                }}>
                  {item.name}
                </h4>
              </div>

              {/* Price Pill */}
              <div style={{
                position: 'absolute', bottom: '0', right: '0',
                background: 'var(--primary-gradient)',
                color: 'var(--accent-text)',
                padding: '8px 16px',
                borderRadius: '16px 0 24px 0',
                fontSize: '13px', fontWeight: 700,
                boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.4)'
              }}>
                ₹{item.price.toFixed(0)}
              </div>
            </div>
          ))}

          {filteredItems.length === 0 && (
            <div style={{
              gridColumn: 'span 2', textAlign: 'center',
              padding: '40px 20px', color: 'var(--text-muted)',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px',
            }}>
              <div style={{ fontSize: '48px' }}>📦</div>
              <div style={{ fontSize: '15px', fontWeight: 600 }}>
                {searchQuery || activeFilterCount > 0 ? 'No items match your filter' : 'No items yet'}
              </div>
              {canEdit && !searchQuery && activeFilterCount === 0 && (
                <div style={{ fontSize: '12px' }}>Tap the + button to add your first item</div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Floating Add Button — only for editors */}
      {canEdit && (
        <button
          onClick={handlePlusClick}
          style={{
            position: 'absolute',
            bottom: '100px', right: '20px',
            width: '54px', height: '54px',
            borderRadius: '50%',
            background: 'var(--primary-gradient)',
            color: 'var(--accent-text)',
            border: 'none',
            boxShadow: 'var(--accent-glow)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', zIndex: 150,
            transition: 'transform var(--transition-fast)',
          }}
          onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.05)'}
          onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
        >
          <Plus size={24} />
        </button>
      )}

      {/* Bottom Drawer (Product Add/Edit) */}
      {isDrawerOpen && (
        <div className="bottom-drawer-overlay" onClick={() => !saving && setIsDrawerOpen(false)}>
          <div className="bottom-drawer" onClick={(e) => e.stopPropagation()}>
            {drawerMode === 'details' && currentItem ? (
              /* Beautiful Product Details View Mode */
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', paddingBottom: '20px' }}>

                {/* Header Row */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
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
                    onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.6)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'var(--input-bg)'}
                  >
                    <X size={18} />
                  </button>
                  <h3 style={{ fontSize: '18px', fontWeight: 800, fontFamily: 'var(--font-heading)', margin: 0, color: 'var(--text-primary)' }}>
                    Product Details
                  </h3>
                  {!viewOnly ? (
                    <div style={{ position: 'relative' }}>
                      <button
                        type="button"
                        onClick={() => setDrawerMode('form')} style={{
                          width: '38px', height: '38px', borderRadius: '50%',
                          background: 'var(--input-bg)', border: '1px solid var(--glass-border)',
                          color: 'var(--text-primary)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          boxShadow: 'var(--glass-shadow)'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.02)'}
                        onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}>
                        <FilePenLine size={18} />
                      </button>

                      {currentItem.quantity > 0 && (
                        <span style={{
                          position: 'absolute', top: '-4px', right: '-4px',
                          background: '#e99f16', color: '#2c2518',
                          borderRadius: '50%', width: '18px', height: '18px',
                          fontSize: '10px', fontWeight: 800,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          boxShadow: '0 2px 5px rgba(0,0,0,0.15)'
                        }}>
                          {currentItem.quantity > 9 ? '9+' : currentItem.quantity}
                        </span>
                      )}
                    </div>
                  ) : (<div style={{ width: '38px', height: '38px' }}></div>)
                  }
                </div>

                {/* Product Image Center */}
                <div style={{ display: 'flex', justifyContent: 'center', margin: '8px 0' }}>
                  <div style={{
                    width: '180px', height: '180px', borderRadius: '24px',
                    overflow: 'hidden', background: 'var(--input-bg)',
                    border: '1px solid var(--glass-border)',
                    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.08)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}>
                    {currentItem.image_url ? (
                      <img
                        src={currentItem.image_url}
                        alt={currentItem.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <span style={{ fontSize: '72px' }}>📦</span>
                    )}
                  </div>
                </div>

                {/* Quantity adjuster or static value based on permissions */}
                {!viewOnly ? (
                  <div style={{ display: 'flex', justifyContent: 'center', margin: '8px 0' }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '16px',
                      background: 'var(--input-bg)',
                      border: '1px solid var(--glass-border)',
                      padding: '6px 14px',
                      borderRadius: '30px',
                      boxShadow: 'var(--glass-inset-shadow)',
                    }}>
                      <button
                        type="button"
                        onClick={() => handleQuantityStepDetails(-1)}
                        disabled={saving || currentItem.quantity <= 0}
                        style={{
                          width: '28px', height: '28px', borderRadius: '50%',
                          border: 'none', background: 'var(--glass-bg)', color: 'var(--text-primary)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          cursor: currentItem.quantity <= 0 ? 'not-allowed' : 'pointer',
                          fontSize: '16px', fontWeight: 'bold', opacity: currentItem.quantity <= 0 ? 0.5 : 1
                        }}
                      >
                        -
                      </button>
                      <span style={{ fontSize: '15px', fontWeight: 700, minWidth: '24px', textAlign: 'center', color: 'var(--text-primary)' }}>
                        {String(currentItem.quantity).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleQuantityStepDetails(1)}
                        disabled={saving}
                        style={{
                          width: '28px', height: '28px', borderRadius: '50%',
                          border: 'none', background: 'var(--text-primary)', color: 'var(--bg-main)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          cursor: 'pointer', fontSize: '16px', fontWeight: '500'
                        }}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ) : (
                  <></>
                )}

                {/* Product Name & Fav Heart */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', marginTop: '4px' }}>
                  <div style={{ display: 'flex', flexDirection: 'row', gap: '4px', flex: 1 }}>
                    <h2 style={{
                      fontSize: '20px',
                      fontWeight: 800,
                      fontFamily: 'var(--font-heading)',
                      color: 'var(--text-primary)',
                      lineHeight: '1.2',
                      margin: 0
                    }}>
                      {currentItem.name}
                    </h2>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '6px' }}>({currentItem.quantity} {currentItem.unit})</span>
                  </div>

                  {currentItem.category_id && (() => {
                    const cat = categories.find(c => c.id === currentItem.category_id);
                    if (!cat) return null;
                    const catColor = cat.color || '#f59e0b';
                    return (
                      <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 8px',
                        borderRadius: '20px',
                        background: `${catColor}15`,
                        border: `1px solid ${catColor}33`,
                        color: catColor,
                        fontSize: '12px',
                        fontWeight: 600,
                        boxShadow: `0 2px 6px ${catColor}12`
                      }}>
                        <span style={{ display: 'flex', alignItems: 'center' }}>{renderCategoryIcon(cat.icon)}</span>
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '80px' }}>
                          {cat.name}
                        </span>
                      </div>
                    );
                  })()}

                  {/* <button
                    type="button"
                    onClick={() => toggleFavorite(currentItem.id)}
                    style={{
                      width: '42px', height: '42px', borderRadius: '50%',
                      background: 'var(--glass-bg)', border: '1px solid var(--glass-border)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      cursor: 'pointer', flexShrink: 0,
                      boxShadow: 'var(--glass-shadow)',
                      transition: 'all 0.2s ease',
                      color: favorites.includes(currentItem.id) ? '#ff6b6b' : 'var(--text-muted)'
                    }}
                  >
                    <Heart
                      size={20}
                      fill={favorites.includes(currentItem.id) ? '#ff6b6b' : 'none'}
                      style={{ transition: 'transform 0.2s' }}
                    />
                  </button> */}
                </div>

                {/* Subtitle / Status row */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--text-muted)' }}>
                  <span style={{
                    width: '24px', height: '24px', borderRadius: '50%',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '10px'
                  }}>
                    {currentItem.status === 'In Stock' ? <ShieldCheck size={20} fill="#a2fa2fff" color="#fff" /> : <ShieldAlert size={20} fill="#facb2fff" color="#fff" />}
                  </span>
                  <span style={{ fontWeight: 500 }}>
                    {currentItem.status === 'In Stock'
                      ? (() => {
                        const shelf = shelves.find(s => s.id === currentItem.shelf_id);
                        return `In Stock${shelf?.name ? ` • Located at ${shelf.name}` : ''}`;
                      })()
                      : currentItem.status === 'Low Stock'
                        ? `Low Stock (${currentItem.quantity} ${currentItem.unit} left)`
                        : `Out of Stock`
                    }
                  </span>
                </div>

                {/* Price Pill and Rating */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '22px', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--text-primary)' }}>
                      ₹{currentItem.price.toFixed(2)}
                    </span>
                    {/* {currentItem.price > 0 && (
                      <>
                        <span style={{ fontSize: '14px', color: 'var(--text-muted)', textDecoration: 'line-through' }}>
                          ₹{(currentItem.price * 1.25).toFixed(0)}
                        </span>
                        <span style={{
                          background: 'var(--text-primary)',
                          color: 'var(--bg-main)',
                          fontSize: '10px',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '20px',
                        }}>
                          20% OFF
                        </span>
                      </>
                    )} */}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '13px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    <Star size={16} fill="#f4c430" color="#f4c430" />
                    <span>4.5 Rating</span>
                  </div>
                </div>

                {/* Description */}
                <div style={{ margin: '8px 0' }}>
                  <h4 style={{ fontSize: '15px', fontWeight: 700, fontFamily: 'var(--font-heading)', marginBottom: '6px', color: 'var(--text-primary)' }}>
                    Description
                  </h4>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.5', margin: 0 }}>
                    {currentItem.description ? (
                      <>
                        {descExpanded || currentItem.description.length <= 120
                          ? currentItem.description
                          : `${currentItem.description.substring(0, 120)}... `}
                        {currentItem.description.length > 120 && (
                          <button
                            type="button"
                            onClick={() => setDescExpanded(!descExpanded)}
                            style={{
                              background: 'none', border: 'none', color: 'var(--primary-accent)',
                              fontWeight: 700, cursor: 'pointer', padding: 0, marginLeft: '4px',
                              fontSize: '13px', textDecoration: 'underline'
                            }}
                          >
                            {descExpanded ? 'Read Less' : 'Read More'}
                          </button>
                        )}
                      </>
                    ) : (
                      'No description available for this item.'
                    )}
                  </p>
                </div>

                {/* Info Alert Box */}
                <div style={{
                  background: 'linear-gradient(135deg, rgba(233, 159, 22, 0.1) 0%, rgba(255, 107, 107, 0.08) 100%)',
                  border: '1px solid rgba(233, 159, 22, 0.2)',
                  borderRadius: '16px',
                  padding: '12px 16px',
                  display: 'flex',
                  gap: '10px',
                  alignItems: 'center',
                }}>
                  <span style={{ fontSize: '24px' }}><ShieldAlert size={24} fill="#facb2fff" color="#fff" /></span>
                  <p style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.4', margin: 0 }}>
                    This item is managed under <strong>{categories.find(c => c.id === currentItem.category_id)?.name || 'General'}</strong> category.
                    <br />Check shelf location before retrieval.
                  </p>
                </div>

                {/* Bottom Actions */}
                {/* {!viewOnly ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '12px', marginTop: '16px' }}>
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={saving}
                      style={{
                        background: 'var(--status-danger-bg)',
                        border: '1px solid rgba(234, 84, 85, 0.2)',
                        color: 'var(--status-danger)',
                        borderRadius: '20px',
                        padding: '14px 20px',
                        fontFamily: 'var(--font-heading)',
                        fontWeight: 700,
                        fontSize: '15px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        opacity: saving ? 0.6 : 1,
                        transition: 'all 0.15s ease'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(234, 84, 85, 0.25)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'var(--status-danger-bg)'}
                    >
                      <Trash2 size={16} />
                      <span>Delete</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDrawerMode('form')}
                      style={{
                        background: 'var(--text-primary)',
                        color: 'var(--bg-main)',
                        border: 'none',
                        borderRadius: '20px',
                        padding: '14px 20px',
                        fontFamily: 'var(--font-heading)',
                        fontWeight: 700,
                        fontSize: '15px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        boxShadow: '0 4px 15px rgba(0, 0, 0, 0.15)',
                        transition: 'all 0.15s ease'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.02)'}
                      onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                    >
                      <Edit2 size={16} />
                      <span>Edit Details</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsDrawerOpen(false)}
                    style={{
                      background: 'var(--text-primary)',
                      color: 'var(--bg-main)',
                      border: 'none',
                      borderRadius: '20px',
                      padding: '14px 20px',
                      fontFamily: 'var(--font-heading)',
                      fontWeight: 700,
                      fontSize: '15px',
                      width: '100%',
                      cursor: 'pointer',
                      marginTop: '16px',
                      boxShadow: '0 4px 15px rgba(0, 0, 0, 0.15)'
                    }}
                  >
                    Close Details
                  </button>
                )} */}
              </div>
            ) : (
              /* Edit / Add form */
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                  <h3 style={{ fontSize: '18px', fontWeight: 700 }}>
                    {editingItem ? 'Edit Item Details' : 'Add New Item'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      if (editingItem) {
                        setDrawerMode('details');
                      } else {
                        setIsDrawerOpen(false);
                      }
                    }}
                    style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
                  >
                    <X size={20} />
                  </button>
                </div>

                <form onSubmit={handleSave}>
                  <div className="glass-input-group">
                    <label className="glass-input-label">Item Name *</label>
                    <input
                      type="text"
                      className="glass-input"
                      placeholder="e.g. Basmati Rice, Milk, Tomatoes"
                      required
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      disabled={saving}
                    />
                  </div>

                  <div className="glass-input-group">
                    <label className="glass-input-label">Description / Notes</label>
                    <input
                      type="text"
                      className="glass-input"
                      placeholder="e.g. Premium quality, 5kg bags"
                      value={formDescription}
                      onChange={(e) => setFormDescription(e.target.value)}
                      disabled={saving}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                    <div className="glass-input-group">
                      <label className="glass-input-label">Quantity *</label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={() => handleQuantityStep(-1)}
                          disabled={saving || formQuantity <= 0}
                          style={{
                            width: '42px', height: '42px', borderRadius: '12px',
                            border: '1px solid var(--glass-border)',
                            background: 'var(--input-bg)',
                            color: 'var(--text-primary)',
                            fontSize: '18px', fontWeight: 'bold', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            transition: 'all 0.15s ease'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)'}
                          onMouseLeave={(e) => e.currentTarget.style.background = 'var(--input-bg)'}
                        >
                          -
                        </button>
                        <input
                          type="number"
                          className="glass-input"
                          min="0"
                          required
                          value={formQuantity}
                          onChange={async (e) => {
                            const val = Math.max(0, Number(e.target.value));
                            setFormQuantity(val);
                            if (editingItem) {
                              try {
                                await onEditItem(editingItem.id, { quantity: val });
                              } catch (err: any) {
                                showToast(err.message || 'Failed to update quantity', 'error');
                              }
                            }
                          }}
                          disabled={saving}
                          style={{ flex: 1, textAlign: 'center', margin: 0 }}
                        />
                        <button
                          type="button"
                          onClick={() => handleQuantityStep(1)}
                          disabled={saving}
                          style={{
                            width: '42px', height: '42px', borderRadius: '12px',
                            border: '1px solid var(--glass-border)',
                            background: 'var(--input-bg)',
                            color: 'var(--text-primary)',
                            fontSize: '18px', fontWeight: 'bold', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            transition: 'all 0.15s ease'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.05)'}
                          onMouseLeave={(e) => e.currentTarget.style.background = 'var(--input-bg)'}
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <CustomDropdown
                      label="Unit"
                      options={UNIT_OPTIONS}
                      value={formUnit}
                      onChange={setFormUnit}
                      disabled={saving}
                      required
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                    <div className="glass-input-group">
                      <label className="glass-input-label">Price (₹)</label>
                      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                        <DollarSign size={14} color="var(--text-secondary)" style={{ position: 'absolute', left: '12px' }} />
                        <input
                          type="number"
                          step="0.01"
                          className="glass-input"
                          min="0"
                          value={formPrice}
                          onChange={(e) => setFormPrice(Number(e.target.value))}
                          style={{ paddingLeft: '32px' }}
                          disabled={saving}
                        />
                      </div>
                    </div>

                    <CustomDropdown
                      label="Status"
                      options={STATUS_OPTIONS}
                      value={formStatus}
                      onChange={(val) => setFormStatus(val as KitchenInventoryItem['status'])}
                      disabled={saving}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                    <CustomDropdown
                      label="Category"
                      options={[
                        { value: '', label: '— Unassigned —' },
                        ...categories.map(c => ({
                          value: c.id,
                          label: c.name,
                          icon: renderCategoryIcon(c.icon),
                          color: c.color || '#f59e0b'
                        }))
                      ]}
                      value={formCategoryId}
                      onChange={setFormCategoryId}
                      disabled={saving}
                    />

                    <CustomDropdown
                      label="Shelf Location"
                      options={[
                        { value: '', label: '— Unassigned —' },
                        ...shelves.map(s => ({ value: s.id, label: s.name }))
                      ]}
                      value={formShelfId}
                      onChange={setFormShelfId}
                      disabled={saving}
                    />
                  </div>

                  {/* Product Image Upload */}
                  <div className="glass-input-group">
                    <label className="glass-input-label">Product Image {!editingItem && '*'}</label>
                    <div
                      onClick={() => !saving && fileInputRef.current?.click()}
                      style={{
                        position: 'relative',
                        width: '100%',
                        height: '140px',
                        borderRadius: '16px',
                        border: '2px dashed var(--glass-border)',
                        background: 'var(--input-bg)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: saving ? 'not-allowed' : 'pointer',
                        overflow: 'hidden',
                        marginTop: '6px'
                      }}
                    >
                      {productImagePreview || formImageUrl ? (
                        <img
                          src={productImagePreview || formImageUrl}
                          alt="Preview"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                          <Camera size={28} style={{ marginBottom: '6px', color: 'var(--text-secondary)' }} />
                          <div style={{ fontSize: '13px', fontWeight: 600 }}>Tap to upload product image</div>
                          <div style={{ fontSize: '11px', marginTop: '2px' }}>PNG, JPG or WEBP formats</div>
                        </div>
                      )}

                      {productImageUploading && (
                        <div style={{
                          position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                          background: 'rgba(0, 0, 0, 0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                          color: 'white'
                        }}>
                          <Loader size={24} style={{ animation: 'spin 1s linear infinite' }} />
                        </div>
                      )}
                    </div>
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleProductImageSelect}
                      accept="image/*"
                      style={{ display: 'none' }}
                      disabled={saving}
                    />
                  </div>

                  {editingItem ? (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '20px' }}>
                      <button
                        type="button"
                        onClick={handleDelete}
                        disabled={saving}
                        style={{
                          background: 'var(--status-danger-bg)',
                          border: '1px solid rgba(234, 84, 85, 0.2)',
                          color: 'var(--status-danger)',
                          borderRadius: '16px',
                          padding: '14px 20px',
                          fontFamily: 'var(--font-heading)',
                          fontWeight: 700,
                          fontSize: '15px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                          opacity: saving ? 0.6 : 1,
                          transition: 'all 0.15s ease'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(234, 84, 85, 0.25)'}
                        onMouseLeave={(e) => e.currentTarget.style.background = 'var(--status-danger-bg)'}
                      >
                        <Trash2 size={16} />
                        <span>Delete</span>
                      </button>
                      <button type="submit" className="btn-primary" style={{ marginTop: 0 }} disabled={saving}>
                        {saving ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : 'Save Changes'}
                      </button>
                    </div>
                  ) : (
                    <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '20px' }} disabled={saving}>
                      {saving ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : 'Add Item'}
                    </button>
                  )}
                </form>
              </>)}
          </div>
        </div>
      )
      }

      {/* Choices drawer for plus click */}
      {
        activeModal === 'product_choices' && (
          <div className="bottom-drawer-overlay" onClick={() => setActiveModal(null)}>
            <div className="bottom-drawer" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '18px', fontWeight: 700 }}>What would you like to add?</h3>
                <button
                  onClick={() => setActiveModal(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
                >
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {/* Product */}
                <div
                  className="glass-panel"
                  onClick={() => { setActiveModal(null); openAddDrawer(); }}
                  style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '16px', cursor: 'pointer' }}
                >
                  <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'var(--primary-gradient)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-text)' }}>
                    <Package size={18} />
                  </div>
                  <span style={{ fontSize: '15px', fontWeight: 600, flex: 1 }}>Product</span>
                  <ChevronRight size={18} color="var(--text-muted)" />
                </div>

                {/* Super Admin options: User, Department */}
                {role === 'Karyakarta' && (
                  <>
                    <div
                      className="glass-panel"
                      onClick={() => setActiveModal('user')}
                      style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '16px', cursor: 'pointer' }}
                    >
                      <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'rgba(124, 58, 237, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#7c3aed' }}>
                        <UserPlus size={18} />
                      </div>
                      <span style={{ fontSize: '15px', fontWeight: 600, flex: 1 }}>User</span>
                      <ChevronRight size={18} color="var(--text-muted)" />
                    </div>

                    <div
                      className="glass-panel"
                      onClick={() => setActiveModal('department')}
                      style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '16px', cursor: 'pointer' }}
                    >
                      <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'rgba(8, 145, 178, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0891b2' }}>
                        <FolderPlus size={18} />
                      </div>
                      <span style={{ fontSize: '15px', fontWeight: 600, flex: 1 }}>Department</span>
                      <ChevronRight size={18} color="var(--text-muted)" />
                    </div>
                  </>
                )}

                {/* Admin options: Shelf Location, Category */}
                {role === 'Leader' && (
                  <>
                    <div
                      className="glass-panel"
                      onClick={() => setActiveModal('shelf')}
                      style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '16px', cursor: 'pointer' }}
                    >
                      <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'rgba(8, 145, 178, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0891b2' }}>
                        <MapPin size={18} />
                      </div>
                      <span style={{ fontSize: '15px', fontWeight: 600, flex: 1 }}>Shelf Location</span>
                      <ChevronRight size={18} color="var(--text-muted)" />
                    </div>

                    <div
                      className="glass-panel"
                      onClick={() => setActiveModal('category')}
                      style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '16px', cursor: 'pointer' }}
                    >
                      <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'rgba(5, 150, 105, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669' }}>
                        <Layers size={18} />
                      </div>
                      <span style={{ fontSize: '15px', fontWeight: 600, flex: 1 }}>Category</span>
                      <ChevronRight size={18} color="var(--text-muted)" />
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )
      }

      {/* Add Category Drawer */}
      {
        activeModal === 'category' && (
          <div className="bottom-drawer-overlay" onClick={() => !saving && setActiveModal(null)}>
            <div className="bottom-drawer" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '18px', fontWeight: 700 }}>Add New Category</h3>
                <button
                  onClick={() => setActiveModal(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleAddCategorySubmit}>
                <div className="glass-input-group">
                  <label className="glass-input-label">Category Name *</label>
                  <input
                    type="text"
                    className="glass-input"
                    placeholder="e.g. Grains, Spices, Vegetables"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    disabled={saving}
                  />
                </div>
                <div className="glass-input-group">
                  <label className="glass-input-label">Description</label>
                  <input
                    type="text"
                    className="glass-input"
                    placeholder="e.g. All types of grains and cereals"
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    disabled={saving}
                  />
                </div>
                <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '20px' }} disabled={saving}>
                  {saving ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : 'Add Category'}
                </button>
              </form>
            </div>
          </div>
        )
      }

      {/* Add Shelf Drawer */}
      {
        activeModal === 'shelf' && (
          <div className="bottom-drawer-overlay" onClick={() => !saving && setActiveModal(null)}>
            <div className="bottom-drawer" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '18px', fontWeight: 700 }}>Add Shelf Location</h3>
                <button
                  onClick={() => setActiveModal(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleAddShelfSubmit}>
                <div className="glass-input-group">
                  <label className="glass-input-label">Shelf Name *</label>
                  <input
                    type="text"
                    className="glass-input"
                    placeholder="e.g. Shelf A, Cold Storage Room, Pantry Rack 3"
                    required
                    value={shelfName}
                    onChange={(e) => setShelfName(e.target.value)}
                    disabled={saving}
                  />
                </div>
                <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '20px' }} disabled={saving}>
                  {saving ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : 'Add Shelf Location'}
                </button>
              </form>
            </div>
          </div>
        )
      }

      {/* Add Department Drawer */}
      {
        activeModal === 'department' && (
          <div className="bottom-drawer-overlay" onClick={() => !saving && setActiveModal(null)}>
            <div className="bottom-drawer" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '18px', fontWeight: 700 }}>Add New Department</h3>
                <button
                  onClick={() => setActiveModal(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleAddDeptSubmit}>
                <div className="glass-input-group">
                  <label className="glass-input-label">Department Name *</label>
                  <input
                    type="text"
                    className="glass-input"
                    placeholder="e.g. Kitchen A, Main Store, Prasad Section"
                    required
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    disabled={saving}
                  />
                </div>
                <div className="glass-input-group">
                  <label className="glass-input-label">Description</label>
                  <input
                    type="text"
                    className="glass-input"
                    placeholder="e.g. Handling daily cooking and distribution"
                    value={deptDesc}
                    onChange={(e) => setDeptDesc(e.target.value)}
                    disabled={saving}
                  />
                </div>
                <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '20px' }} disabled={saving}>
                  {saving ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : 'Add Department'}
                </button>
              </form>
            </div>
          </div>
        )
      }

      {/* Add User Drawer */}
      {
        activeModal === 'user' && (
          <div className="bottom-drawer-overlay" onClick={() => !saving && setActiveModal(null)}>
            <div className="bottom-drawer" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '18px', fontWeight: 700 }}>Add New User</h3>
                <button
                  onClick={() => setActiveModal(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleAddUserSubmit}>
                <div className="glass-input-group">
                  <label className="glass-input-label">Full Name *</label>
                  <input
                    type="text"
                    className="glass-input"
                    placeholder="Full Name"
                    required
                    value={userFullName}
                    onChange={(e) => setUserFullName(e.target.value)}
                    disabled={saving}
                  />
                </div>

                <div className="glass-input-group">
                  <label className="glass-input-label">Email Address *</label>
                  <input
                    type="email"
                    className="glass-input"
                    placeholder="email@example.com"
                    required
                    value={userEmail}
                    onChange={(e) => setUserEmail(e.target.value)}
                    disabled={saving}
                  />
                </div>

                <div className="glass-input-group">
                  <label className="glass-input-label">Temporary Password *</label>
                  <input
                    type="password"
                    className="glass-input"
                    placeholder="Min 6 characters"
                    required
                    value={userPassword}
                    onChange={(e) => setUserPassword(e.target.value)}
                    disabled={saving}
                  />
                </div>

                {/* Role select */}
                <CustomDropdown
                  label="Role"
                  options={[
                    { value: 'Karyakarta', label: 'Super Admin' },
                    { value: 'Leader', label: 'Leader' },
                    { value: 'Sevak', label: 'Sevak' },
                    { value: 'Bhakto', label: 'Bhakto' }
                  ]}
                  value={userRole}
                  onChange={(val) => setUserRole(val as UserRole)}
                  disabled={saving}
                  required
                />

                {/* Department select */}
                <CustomDropdown
                  label="Department"
                  options={[
                    { value: '', label: '— Unassigned —' },
                    ...departments.map(d => ({ value: d.id, label: d.name }))
                  ]}
                  value={userDeptId}
                  onChange={setUserDeptId}
                  disabled={saving}
                />

                <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '20px' }} disabled={saving}>
                  {saving ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : 'Add User'}
                </button>
              </form>
            </div>
          </div>
        )
      }

      {/* Custom Delete Confirmation Modal */}
      {
        deleteConfirmItem && (
          <div
            className="bottom-drawer-overlay"
            style={{ zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}
            onClick={() => setDeleteConfirmItem(null)}
          >
            <div
              className="glass-panel"
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '340px',
                borderRadius: '24px',
                padding: '24px',
                textAlign: 'center',
                border: '1px solid var(--glass-border)',
                background: 'var(--glass-bg)',
                backdropFilter: 'blur(20px)',
                boxShadow: '0 10px 40px rgba(0, 0, 0, 0.2)',
                animation: 'toastSlideIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <div style={{
                width: '56px', height: '56px', borderRadius: '50%',
                background: 'rgba(234, 84, 85, 0.1)',
                color: 'var(--status-danger)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                margin: '0 auto 16px auto',
                fontSize: '24px'
              }}>
                ⚠️
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 800, marginBottom: '8px', color: 'var(--text-primary)' }}>
                Delete Item?
              </h3>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.4', marginBottom: '24px' }}>
                Are you sure you want to delete <strong>"{deleteConfirmItem.name}"</strong>? This action cannot be undone.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <button
                  type="button"
                  onClick={() => setDeleteConfirmItem(null)}
                  style={{
                    background: 'var(--input-bg)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '14px',
                    padding: '12px',
                    fontWeight: 700, fontSize: '13px',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onDeleteItem(deleteConfirmItem.id);
                      setDeleteConfirmItem(null);
                      setIsDrawerOpen(false);
                    } catch (err: any) {
                      showToast(err.message || 'Failed to delete item', 'error');
                    } finally {
                      setSaving(false);
                    }
                  }}
                  disabled={saving}
                  style={{
                    background: 'var(--status-danger)',
                    border: 'none',
                    borderRadius: '14px',
                    padding: '12px',
                    fontWeight: 700, fontSize: '13px',
                    color: 'white',
                    cursor: 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                  }}
                >
                  {saving ? (
                    <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} />
                  ) : (
                    'Delete'
                  )}
                </button>
              </div>
            </div>
          </div>
        )
      }
    </div >
  );
};
