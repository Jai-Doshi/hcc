import React, { useState, useEffect, useRef } from 'react';
import * as LucideIcons from 'lucide-react';
import {
  Search, SlidersHorizontal, Plus, Trash2, X,
  Package, RefreshCw, Loader, Calendar, UploadCloud,
  Camera, UserPlus, FolderPlus, Layers, ChevronRight,
  ShieldAlert, ShieldCheck, FilePenLine, Users2,
  LayoutGrid, LayoutList
} from 'lucide-react';
import { canManageInventory, isViewOnly, supabase, dbService, formatDate, deleteStorageFileByUrl } from '../lib/supabase';
import type { Profile, KitchenInventoryItem, KitchenCategory, Department, UserRole, AmazonReturn, Event } from '../lib/supabase';
import { CustomDropdown } from './CustomDropdown';
import { LiveTrackingModal } from './LiveTrackingModal';

interface InventoryProps {
  userProfile: Profile;
  items: KitchenInventoryItem[];
  categories: KitchenCategory[];
  onAddItem: (item: Omit<KitchenInventoryItem, 'id' | 'created_at' | 'updated_at'>) => Promise<void>;
  onEditItem: (id: string, updatedFields: Partial<KitchenInventoryItem>) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onRefreshItems: () => void;
  onRefreshCategories: () => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  activeDepartment?: Department | null;
  departments?: Department[];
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
  onAddItem,
  onEditItem,
  onDeleteItem,
  onRefreshItems,
  onRefreshCategories,
  showToast,
  activeDepartment,
  departments = [],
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
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Amazon Return Integration States
  const [returns, setReturns] = useState<AmazonReturn[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loadingReturns, setLoadingReturns] = useState(false);
  const [editingReturn, setEditingReturn] = useState<AmazonReturn | null>(null);

  // Return Form States
  const [returnEventId, setReturnEventId] = useState('');
  const [returnProductName, setReturnProductName] = useState('');
  const [returnAmount, setReturnAmount] = useState<string | number>('');
  const [returnLocation, setReturnLocation] = useState('');
  const [returnDescription, setReturnDescription] = useState('');
  const [returnOrderedDate, setReturnOrderedDate] = useState('');
  const [returnExpectedDeliveryDate, setReturnExpectedDeliveryDate] = useState('');
  const [returnDeadlineDate, setReturnDeadlineDate] = useState('');
  const [returnStatus, setReturnStatus] = useState<AmazonReturn['status']>('Assigned');
  const [returnUserId, setReturnUserId] = useState('');
  const [returnTrackingDetails, setReturnTrackingDetails] = useState('');


  // File Upload states
  const [labelFileBase64, setLabelFileBase64] = useState<string>('');
  const [labelFileName, setLabelFileName] = useState<string>('');
  const [labelFileSize, setLabelFileSize] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);

  const isAmazonMode = activeDepartment ? activeDepartment.name.toLowerCase().includes('amazon') : false;

  // Drawer state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<KitchenInventoryItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<KitchenInventoryItem | null>(null);
  const [drawerMode, setDrawerMode] = useState<'details' | 'form'>('details');
  const [descExpanded, setDescExpanded] = useState(false);

  const fetchAmazonData = async () => {
    if (!isAmazonMode) return;
    setLoadingReturns(true);
    try {
      const rets = await dbService.getAmazonReturns();
      setReturns(rets);
      const evs = await dbService.getEvents();
      setEvents(evs);
      const prfs = await dbService.getProfiles();
      setProfiles(prfs);
    } catch (e) {
      console.error('Failed to fetch Amazon Return data in Inventory', e);
    } finally {
      setLoadingReturns(false);
    }
  };

  useEffect(() => {
    fetchAmazonData();
  }, [isAmazonMode]);



  const handleRefresh = () => {
    if (isAmazonMode) {
      fetchAmazonData();
    } else {
      onRefreshItems();
    }
  };

  const currentItem = editingItem ? items.find(i => i.id === editingItem.id) || editingItem : null;
  const currentReturn = editingReturn ? returns.find(r => r.id === editingReturn.id) || editingReturn : null;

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
  const [formDescription, setFormDescription] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formCategoryId, setFormCategoryId] = useState('');
  const [formShelfLocation, setFormShelfLocation] = useState('');
  const [packDistribution, setPackDistribution] = useState<{ count: number; size: number; unit: string }[]>([]);
  const [formStatus, setFormStatus] = useState<KitchenInventoryItem['status']>('In Stock');

  // Automatically calculate total quantity from pack distribution
  useEffect(() => {
    if (packDistribution && packDistribution.length > 0) {
      let total = 0;
      packDistribution.forEach(pack => {
        const count = pack.count || 0;
        const size = pack.size || 0;
        const packUnit = (pack.unit || '').trim().toLowerCase();
        const targetUnit = (formUnit || '').trim().toLowerCase();

        let value = count * size;

        // Auto convert standard units
        if (packUnit !== targetUnit) {
          if ((packUnit === 'grams' || packUnit === 'g') && targetUnit === 'kg') {
            value = value / 1000;
          } else if (packUnit === 'ml' && (targetUnit === 'liters' || targetUnit === 'l')) {
            value = value / 1000;
          } else if (packUnit === 'kg' && (targetUnit === 'grams' || targetUnit === 'g')) {
            value = value * 1000;
          } else if ((packUnit === 'liters' || packUnit === 'l') && targetUnit === 'ml') {
            value = value * 1000;
          }
        }
        total += value;
      });
      setFormQuantity(parseFloat(total.toFixed(3)));
    }
  }, [packDistribution, formUnit]);

  // Add Options drawer & forms state
  const [activeModal, setActiveModal] = useState<'user' | 'department' | 'category' | 'product_choices' | null>(null);

  // Category form state
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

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

  const openAddDrawer = () => {
    if (!isAmazonMode && !canEdit) return;
    setEditingItem(null);
    setEditingReturn(null);

    setFormName('');
    setFormUnit('kg');
    setFormQuantity(0);
    setFormDescription('');
    setFormImageUrl('');
    setFormCategoryId('');
    setFormShelfLocation('');
    setPackDistribution([]);
    setFormStatus('In Stock');
    setProductImageFile(null);
    setProductImagePreview(null);

    // Reset return form states
    setReturnProductName('');
    setReturnDescription('');
    setReturnAmount('');
    setReturnLocation('');
    setReturnOrderedDate('');
    setReturnExpectedDeliveryDate('');
    setReturnDeadlineDate('');
    setReturnStatus('Assigned');
    setReturnUserId(userProfile.id);
    setReturnEventId(events[0]?.id || '');
    setReturnTrackingDetails('');

    setLabelFileBase64('');
    setLabelFileName('');
    setLabelFileSize('');

    setDrawerMode('form');
    setIsDrawerOpen(true);
  };

  const openEditReturnDrawer = (ret: AmazonReturn) => {
    setEditingReturn(ret);
    setReturnProductName(ret.product_name || '');
    setReturnDescription(ret.description || '');
    setReturnAmount(ret.amount ?? '');
    setReturnLocation(ret.delivery_location || '');
    setReturnOrderedDate(ret.ordered_date || '');
    setReturnExpectedDeliveryDate(ret.expected_delivery_date || '');
    setReturnDeadlineDate(ret.last_date_of_return || '');
    setReturnStatus(ret.status || 'Assigned');
    setReturnUserId(ret.user_id || '');
    setReturnEventId(ret.event_id || '');
    setReturnTrackingDetails(ret.tracking_details || '');

    setLabelFileBase64('');
    setLabelFileName('');
    setLabelFileSize('');
    setDrawerMode('details');
    setDescExpanded(false);
    setIsDrawerOpen(true);
  };

  const openEditDrawer = (item: KitchenInventoryItem) => {
    setEditingItem(item);
    setFormName(item.name);
    setFormUnit(item.unit);
    setFormQuantity(item.quantity);
    setFormDescription(item.description ?? '');
    setFormImageUrl(item.image_url ?? '');
    setFormCategoryId(item.category_id ?? '');
    setFormShelfLocation(item.shelf_location ?? '');
    setPackDistribution(item.pack_distribution || []);
    setFormStatus(item.status);
    setProductImageFile(null);
    setProductImagePreview(null);
    setDrawerMode('details');
    setDescExpanded(false);
    setIsDrawerOpen(true);
  };

  const handlePlusClick = () => {
    if (isAmazonMode) {
      openAddDrawer();
    } else {
      if (!canEdit) return;
      if (role === 'Karyakarta' || role === 'Leader') {
        setActiveModal('product_choices');
      } else {
        openAddDrawer();
      }
    }
  };

  const handleProductImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProductImageFile(file);
    setProductImagePreview(URL.createObjectURL(file));
  };

  const handleRemoveProductImage = async () => {
    if (!window.confirm('Are you sure you want to remove the product image? This will delete it permanently from storage.')) return;

    setProductImageUploading(true);
    try {
      const oldUrl = formImageUrl;
      setFormImageUrl('');
      setProductImageFile(null);
      setProductImagePreview('');

      if (oldUrl) {
        await deleteStorageFileByUrl(oldUrl);
        if (editingItem) {
          const { error } = await supabase
            .from('kitchen_inventory_items')
            .update({ image_url: null })
            .eq('id', editingItem.id);
          if (error) throw error;
        }
      }
      showToast('Product image removed successfully!', 'success');
    } catch (e: any) {
      showToast(e.message || 'Failed to remove image', 'error');
    } finally {
      setProductImageUploading(false);
    }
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
        description: formDescription || null,
        image_url: finalImageUrl || null,
        category_id: formCategoryId || null,
        shelf_location: formShelfLocation || null,
        pack_distribution: packDistribution && packDistribution.length > 0 ? packDistribution : null,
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
      const { data, error } = await supabase.auth.signUp({
        email: userEmail.trim(),
        password: userPassword.trim(),
        options: { data: { full_name: userFullName.trim() } }
      });
      if (error) throw error;
      if (!data.user) throw new Error('User sign up failed.');

      await new Promise(resolve => setTimeout(resolve, 1000));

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

  const availableUnits = isAmazonMode ? [] : ['All', ...Array.from(new Set(items.map(i => i.unit)))];

  const myReturns = role === 'Bhakto' ? returns.filter(r => r.user_id === userProfile.id) : returns;

  const filteredReturns = myReturns
    .filter(ret => {
      const q = searchQuery.toLowerCase();
      const matchSearch = !q || ret.product_name.toLowerCase().includes(q) || (ret.description ?? '').toLowerCase().includes(q) || (ret.user_name ?? '').toLowerCase().includes(q);
      const matchStatus = filterStatus === 'All' || ret.status === filterStatus;
      const matchEvent = filterCategory === 'All' || ret.event_id === filterCategory;
      return matchSearch && matchStatus && matchEvent;
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.product_name.localeCompare(b.product_name);
      if (sortBy === 'price') return (b.amount ?? 0) - (a.amount ?? 0);
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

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
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });

  const activeFilterCount = isAmazonMode
    ? [filterStatus !== 'All', filterCategory !== 'All', sortBy !== 'updated'].filter(Boolean).length
    : [filterStatus !== 'All', filterUnit !== 'All', filterCategory !== 'All', sortBy !== 'updated'].filter(Boolean).length;

  if (!activeDepartment) {
    return (
      <div className="app-view-container" style={{ padding: '24px 20px', display: 'flex', flexDirection: 'column', height: '100%', overflowY: 'auto' }}>
        <div style={{ textAlign: 'center', margin: '40px 0 30px' }}>
          <div style={{
            width: '64px', height: '64px', borderRadius: '50%',
            background: 'rgba(234, 84, 85, 0.1)', border: '1px solid rgba(234, 84, 85, 0.25)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px'
          }}>
            <span style={{ fontSize: '28px' }}>🔒</span>
          </div>
          <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)' }}>Department Access Locked</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginTop: '6px', maxWidth: '300px', marginInline: 'auto', lineHeight: 1.5 }}>
            You haven't been assigned to any department yet. Ask a coordinator or Karyakarta to assign you to a department to see the active stocks.
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {departments.map((dept) => {
            const isKitchen = dept.name.toLowerCase().includes('kitchen');
            const isReturns = dept.name.toLowerCase().includes('amazon') || dept.name.toLowerCase().includes('return');

            let icon = '📁';
            let mockItems: string[] = [];
            if (isKitchen) {
              icon = '🍲';
              mockItems = ['Basmati Rice (250 kg)', 'Moong Dal (180 kg)', 'Pure Ghee (50 Liters)', 'Spices Box (12 Units)'];
            } else if (isReturns) {
              icon = '📦';
              mockItems = ['Carrier Label Pending (12)', 'In-Transit Return Items (24)', 'Awaiting Carrier Refund (8)'];
            }

            return (
              <div
                key={dept.id}
                className="glass-card"
                style={{
                  position: 'relative',
                  padding: '20px',
                  borderRadius: '20px',
                  overflow: 'hidden',
                  background: 'var(--card-bg)',
                  border: '1px solid var(--glass-border)',
                  boxShadow: 'var(--glass-shadow)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '22px' }}>{icon}</span>
                    <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>{dept.name}</h3>
                  </div>
                  <span style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    color: 'var(--text-muted)',
                    background: 'rgba(255, 255, 255, 0.05)',
                    padding: '4px 10px',
                    borderRadius: '10px'
                  }}>
                    LOCKED
                  </span>
                </div>

                <div style={{ filter: 'blur(3px)', opacity: 0.35, userSelect: 'none', pointerEvents: 'none' }}>
                  <p style={{ fontSize: '13px', margin: '0 0 10px 0', lineHeight: 1.4 }}>
                    {dept.description || 'Department stock and operation tracking interface.'}
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {mockItems.map((mi, idx) => (
                      <span key={idx} style={{
                        fontSize: '11px',
                        padding: '4px 8px',
                        background: 'rgba(255, 255, 255, 0.05)',
                        borderRadius: '6px',
                        color: 'var(--text-secondary)'
                      }}>
                        {mi}
                      </span>
                    ))}
                  </div>
                </div>

                <div style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(0, 0, 0, 0.02)',
                  pointerEvents: 'none'
                }}>
                  <div style={{
                    background: 'rgba(255, 255, 255, 0.06)',
                    backdropFilter: 'blur(10px)',
                    WebkitBackdropFilter: 'blur(10px)',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    borderRadius: '12px',
                    padding: '8px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 4px 15px rgba(0, 0, 0, 0.1)'
                  }}>
                    <span style={{ fontSize: '12px' }}>🔒</span>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>Locked Department</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="app-view-container" style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', paddingBottom: '90px' }}>

      {/* Header */}
      <div style={{ textAlign: 'center', margin: '20px 0 16px 0', position: 'relative' }}>
        <h2 style={{ fontSize: '22px', fontWeight: 800 }}>
          {isAmazonMode ? 'Amazon Return Orders' : (viewOnly ? 'Stock Overview' : 'Inventory')}
        </h2>
        <button
          onClick={handleRefresh}
          style={{
            position: 'absolute', right: '20px', top: '0',
            background: 'none', border: 'none', color: 'var(--text-muted)',
            cursor: 'pointer', padding: '4px',
          }}
        >
          <RefreshCw size={16} className={loadingReturns ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Search Bar + Filter */}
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
            placeholder={isAmazonMode ? "Search returns..." : "Search items..."}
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

        {/* Filter Panel with CustomDropdown Components */}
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
            {/* Status Dropdown */}
            <CustomDropdown
              label="Status"
              options={isAmazonMode ? [
                'All', 'Assigned', 'Ordered', 'Delivered', 'Event Ended', 'Arrived Back',
                'Return Label', 'Label Generated', 'Returned Processing', 'Payment Received',
                'Payment not received', 'Return Declined', 'Label Pending'
              ] : ['All', ...STATUS_OPTIONS]}
              value={filterStatus}
              onChange={setFilterStatus}
              placeholder="Select Status"
            />

            {/* Unit Dropdown - Only in Kitchen mode */}
            {!isAmazonMode && (
              <CustomDropdown
                label="Unit"
                options={availableUnits}
                value={filterUnit}
                onChange={setFilterUnit}
                placeholder="Select Unit"
              />
            )}

            {/* Category / Seva Event Dropdown */}
            <CustomDropdown
              label={isAmazonMode ? 'Seva Event' : 'Category'}
              options={isAmazonMode ? [
                { value: 'All', label: 'All Events' },
                ...events.map(e => ({ value: e.id, label: e.title }))
              ] : [
                { value: 'All', label: 'All Categories' },
                ...categories.map(c => ({ value: c.id, label: c.name }))
              ]}
              value={filterCategory}
              onChange={setFilterCategory}
              placeholder={isAmazonMode ? 'Select Event' : 'Select Category'}
            />

            {/* Sort By Dropdown */}
            <CustomDropdown
              label="Sort By"
              options={isAmazonMode ? [
                { value: 'updated', label: 'Latest' },
                { value: 'name', label: 'Name' },
                { value: 'price', label: 'Amount' }
              ] : [
                { value: 'updated', label: 'Latest' },
                { value: 'name', label: 'Name' },
                { value: 'quantity', label: 'Quantity' }
              ]}
              value={sortBy}
              onChange={(val) => setSortBy(val as any)}
              placeholder="Sort By"
            />

            {/* Clear button */}
            {activeFilterCount > 0 && (
              <button
                onClick={() => { setFilterStatus('All'); setFilterUnit('All'); setFilterCategory('All'); setSortBy('updated'); }}
                style={{
                  background: 'none', border: '1px solid var(--glass-border)',
                  color: 'var(--text-secondary)', borderRadius: '10px',
                  padding: '8px', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                  textAlign: 'center', marginTop: '4px'
                }}
              >
                Clear All Filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Items Count & Grid/List View Toggle */}
      <div style={{ padding: '10px 20px 6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
          {isAmazonMode ? filteredReturns.length : filteredItems.length} order{(isAmazonMode ? filteredReturns.length : filteredItems.length) !== 1 ? 's' : ''}
          {activeFilterCount > 0 ? ' (filtered)' : ''}
        </span>

        <div style={{ display: 'flex', gap: '4px', background: 'var(--glass-bg)', borderRadius: '10px', padding: '3px', border: '1px solid var(--glass-border)' }}>
          <button
            onClick={() => setViewMode('grid')}
            style={{ padding: '4px 8px', borderRadius: '7px', border: 'none', background: viewMode === 'grid' ? 'var(--primary-gradient)' : 'transparent', color: viewMode === 'grid' ? 'var(--accent-text)' : 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
          >
            <LayoutGrid size={14} />
          </button>
          <button
            onClick={() => setViewMode('list')}
            style={{ padding: '4px 8px', borderRadius: '7px', border: 'none', background: viewMode === 'list' ? 'var(--primary-gradient)' : 'transparent', color: viewMode === 'list' ? 'var(--accent-text)' : 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
          >
            <LayoutList size={14} />
          </button>
        </div>
      </div>

      {/* Scrollable Container */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '6px 20px 20px 20px' }}>
        <div className={viewMode === 'grid' ? 'inventory-grid' : 'inventory-list'}>
          {isAmazonMode ? (
            /* AMAZON RETURN ORDERS */
            filteredReturns.map((ret) => {
              const isReconciled = ret.status === 'Payment Received';
              const limitDate = ret.last_date_of_return ? new Date(ret.last_date_of_return) : null;
              const isOverdue = limitDate && limitDate < new Date() && !isReconciled;
              const statusColors: Record<string, string> = {
                'Payment Received': 'rgba(40, 199, 111, 0.9)',
                'Ordered': 'rgba(59, 130, 246, 0.9)',
                'Returned Processing': 'rgba(59, 130, 246, 0.9)',
                'Label Generated': 'rgba(59, 130, 246, 0.9)',
                'Arrived Back': 'rgba(255, 159, 67, 0.9)',
                'Label Pending': 'rgba(255, 159, 67, 0.9)',
                'Return Label': 'rgba(168, 85, 247, 0.9)',
                'Return Declined': 'rgba(234, 84, 85, 0.9)',
              };
              const badgeBg = statusColors[ret.status] || 'rgba(100, 116, 139, 0.9)';

              if (viewMode === 'grid') {
                /* AMAZON - GRID VIEW */
                return (
                  <div
                    key={ret.id}
                    className="glass-panel"
                    onClick={() => openEditReturnDrawer(ret)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      padding: '10px',
                      borderRadius: '24px',
                      position: 'relative',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      transition: 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.3s ease',
                      border: isOverdue ? '1.5px solid var(--status-danger)' : '1px solid var(--glass-border)'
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
                    <div style={{
                      position: 'relative',
                      width: '100%',
                      aspectRatio: '1',
                      borderRadius: '18px',
                      overflow: 'hidden',
                      background: 'var(--input-bg)',
                      border: '1px solid var(--glass-border)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      <span style={{ fontSize: '48px' }}>📦</span>
                      <div style={{
                        position: 'absolute', bottom: 0, left: 0, width: '100%', height: '40%',
                        background: 'linear-gradient(to top, rgba(0, 0, 0, 0.35) 0%, transparent 100%)',
                        pointerEvents: 'none'
                      }} />
                      <div style={{
                        position: 'absolute', top: '8px', left: '8px',
                        padding: '3px 8px', borderRadius: '20px',
                        fontSize: '10px', fontWeight: 700,
                        background: badgeBg,
                        color: 'white',
                      }}>
                        {ret.status}
                      </div>
                    </div>

                    <div style={{ marginTop: '10px', padding: '0 4px', display: 'flex', flexDirection: 'column', gap: '3px', paddingBottom: '32px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', minHeight: '22px' }}>
                        <span style={{ color: isOverdue ? 'var(--status-danger)' : 'var(--text-muted)', fontSize: '11px', fontWeight: 700, fontFamily: 'var(--font-heading)' }}>
                          Return window: {formatDate(ret.last_date_of_return)}
                        </span>

                        {ret.event_title && (
                          <div style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '2px 8px',
                            borderRadius: '20px',
                            background: 'rgba(99, 102, 241, 0.15)',
                            border: '1px solid rgba(99, 102, 241, 0.3)',
                            color: '#a5b4fc',
                            fontSize: '9px',
                            fontWeight: 700,
                          }}>
                            <span style={{ display: 'flex', alignItems: 'center' }}><Calendar size={9} /></span>
                            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '80px' }}>
                              {ret.event_title}
                            </span>
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '3px', color: 'var(--text-muted)', fontSize: '10px', marginTop: '2px' }}>
                        <span>📍</span>
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '120px' }}>
                          {ret.delivery_location || 'Venue'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-secondary)', fontSize: '11px' }}>
                        <Users2 size={10} />
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '120px' }}>
                          {ret.user_name}
                        </span>
                      </div>

                      <h4 style={{
                        fontSize: '14px', fontWeight: 700,
                        color: 'var(--text-primary)',
                        fontFamily: 'var(--font-heading)',
                        lineHeight: '1.2', marginTop: '2px',
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                      }}>
                        {ret.product_name}
                      </h4>
                    </div>

                    <div style={{
                      position: 'absolute', bottom: '0', right: '0',
                      background: 'var(--primary-gradient)',
                      color: 'var(--accent-text)',
                      padding: '8px 16px',
                      borderRadius: '16px 0 24px 0',
                      fontSize: '13px', fontWeight: 700,
                      boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.4)'
                    }}>
                      ${ret.amount ? ret.amount.toFixed(2) : '0.00'}
                    </div>
                  </div>
                );
              } else {
                /* AMAZON - LIST VIEW */
                return (
                  <div
                    key={ret.id}
                    className="glass-panel"
                    onClick={() => openEditReturnDrawer(ret)}
                    style={{
                      display: 'flex',
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '12px 14px',
                      borderRadius: '18px',
                      cursor: 'pointer',
                      transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                      border: isOverdue ? '1.5px solid var(--status-danger)' : '1px solid var(--glass-border)'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'translateX(4px)';
                      e.currentTarget.style.boxShadow = '0 8px 20px rgba(142, 131, 106, 0.1)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'translateX(0)';
                      e.currentTarget.style.boxShadow = 'var(--glass-shadow)';
                    }}
                  >
                    <div style={{
                      width: '52px', height: '52px', borderRadius: '14px',
                      overflow: 'hidden', flexShrink: 0,
                      background: 'var(--input-bg)', border: '1px solid var(--glass-border)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      <span style={{ fontSize: '24px' }}>📦</span>
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h4 style={{ fontSize: '14px', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {ret.product_name}
                      </h4>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '3px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600 }}>
                          👤 {ret.user_name}
                        </span>
                        {ret.delivery_location && (
                          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>📍 {ret.delivery_location}</span>
                        )}
                        {ret.event_title && (
                          <span style={{ fontSize: '10px', color: '#a5b4fc', background: 'rgba(99, 102, 241, 0.15)', padding: '1px 6px', borderRadius: '8px', fontWeight: 600 }}>
                            {ret.event_title}
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px', flexShrink: 0 }}>
                      <span style={{
                        fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '12px',
                        background: badgeBg, color: 'white'
                      }}>
                        {ret.status}
                      </span>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        ${ret.amount ? ret.amount.toFixed(2) : '0.00'}
                      </span>
                    </div>
                  </div>
                );
              }
            })
          ) : viewMode === 'grid' ? (
            /* KITCHEN - GRID VIEW */
            filteredItems.map((item) => (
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

                  <div style={{
                    position: 'absolute', bottom: 0, left: 0, width: '100%', height: '40%',
                    background: 'linear-gradient(to top, rgba(0, 0, 0, 0.35) 0%, transparent 100%)',
                    pointerEvents: 'none'
                  }} />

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
                </div>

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

                  {item.shelf_location && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '3px', color: 'var(--text-muted)', fontSize: '10px', marginTop: '2px' }}>
                      <span>📍</span>
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '120px' }}>
                        {item.shelf_location}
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

                <div style={{
                  position: 'absolute', bottom: '0', right: '0',
                  background: 'var(--primary-gradient)',
                  color: 'var(--accent-text)',
                  padding: '8px 16px',
                  borderRadius: '16px 0 24px 0',
                  fontSize: '13px', fontWeight: 700,
                  boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.4)'
                }}>
                  {item.quantity} {item.unit}
                </div>
              </div>
            ))
          ) : (
            /* KITCHEN - LIST VIEW */
            filteredItems.map((item) => {
              const cat = categories.find(c => c.id === item.category_id);
              return (
                <div
                  key={item.id}
                  className="glass-panel"
                  onClick={() => openEditDrawer(item)}
                  style={{
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '12px 14px',
                    borderRadius: '18px',
                    cursor: 'pointer',
                    transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                    border: '1px solid var(--glass-border)'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateX(4px)';
                    e.currentTarget.style.boxShadow = '0 8px 20px rgba(142, 131, 106, 0.1)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateX(0)';
                    e.currentTarget.style.boxShadow = 'var(--glass-shadow)';
                  }}
                >
                  <div style={{
                    width: '52px', height: '52px', borderRadius: '14px',
                    overflow: 'hidden', flexShrink: 0,
                    background: 'var(--input-bg)', border: '1px solid var(--glass-border)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}>
                    {item.image_url ? (
                      <img src={item.image_url} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <span style={{ fontSize: '24px' }}>📦</span>
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h4 style={{ fontSize: '14px', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.name}
                    </h4>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '3px', flexWrap: 'wrap' }}>
                      <span style={{
                        fontSize: '11px', fontWeight: 600,
                        color: item.status === 'Out of Stock' ? 'var(--status-danger)' : item.status === 'Low Stock' ? 'var(--status-warning)' : 'var(--status-success)'
                      }}>
                        {item.quantity} {item.unit}
                      </span>
                      {cat && (
                        <span style={{
                          fontSize: '10px', padding: '1px 6px', borderRadius: '8px',
                          background: `${cat.color || '#f59e0b'}20`, color: cat.color || '#f59e0b', fontWeight: 600
                        }}>
                          {cat.name}
                        </span>
                      )}
                      {item.shelf_location && (
                        <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>📍 {item.shelf_location}</span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px', flexShrink: 0 }}>
                    <span style={{
                      fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '12px',
                      background: item.status === 'Out of Stock' ? 'rgba(234, 84, 85, 0.15)' :
                        item.status === 'Low Stock' ? 'rgba(255, 159, 67, 0.15)' : 'rgba(40, 199, 111, 0.15)',
                      color: item.status === 'Out of Stock' ? 'var(--status-danger)' :
                        item.status === 'Low Stock' ? 'var(--status-warning)' : 'var(--status-success)'
                    }}>
                      {item.status === 'In Stock' ? '✓ In Stock' : item.status === 'Low Stock' ? '⚠ Low' : '✕ Out'}
                    </span>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>{item.quantity} {item.unit}</span>
                  </div>
                </div>
              );
            })
          )}

          {((isAmazonMode ? filteredReturns.length : filteredItems.length) === 0) && (
            <div style={{
              gridColumn: 'span 2', textAlign: 'center',
              padding: '40px 20px', color: 'var(--text-muted)',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px',
            }}>
              <div style={{ fontSize: '48px' }}>📦</div>
              <div style={{ fontSize: '15px', fontWeight: 600 }}>
                {searchQuery || activeFilterCount > 0 ? 'No items match your filter' : 'No items yet'}
              </div>
              {((isAmazonMode ? true : canEdit)) && !searchQuery && activeFilterCount === 0 && (
                <div style={{ fontSize: '12px' }}>
                  {isAmazonMode ? 'Tap the + button to register your first return order' : 'Tap the + button to add your first item'}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Floating Add Button */}
      {((isAmazonMode ? true : canEdit)) && (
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

      {/* Drawer Modes & Modals */}
      {isDrawerOpen && (
        <div className="bottom-drawer-overlay" onClick={() => !saving && setIsDrawerOpen(false)}>
          <div className="bottom-drawer" onClick={(e) => e.stopPropagation()}>
            {isAmazonMode ? (
              drawerMode === 'details' && currentReturn ? (
                <LiveTrackingModal
                  currentReturn={currentReturn}
                  userProfile={userProfile}
                  onRefresh={fetchAmazonData}
                  setIsDrawerOpen={setIsDrawerOpen}
                  setDrawerMode={setDrawerMode}
                  showToast={showToast}
                  viewOnly={viewOnly}
                />
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                    <h3 style={{ fontSize: '18px', fontWeight: 700, fontFamily: 'var(--font-heading)' }}>
                      {editingReturn ? 'Edit Return Details' : 'Register Purchase Return'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingReturn) {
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

                  <form onSubmit={async (e) => {
                    e.preventDefault();
                    if (!returnProductName.trim() || !returnAmount) {
                      showToast('Product name and amount are required', 'error');
                      return;
                    }
                    setSaving(true);
                    try {
                      if (editingReturn) {
                        const payload = {
                          event_id: returnEventId,
                          product_name: returnProductName.trim(),
                          description: returnDescription.trim(),
                          amount: parseFloat(String(returnAmount)),
                          delivery_location: returnLocation.trim(),
                          ordered_date: returnOrderedDate || undefined,
                          expected_delivery_date: returnExpectedDeliveryDate || undefined,
                          last_date_of_return: returnDeadlineDate || undefined,
                          status: returnStatus,
                          user_id: returnUserId || userProfile.id,
                          return_label_url: labelFileBase64 || editingReturn.return_label_url || undefined,
                          tracking_details: returnTrackingDetails.trim()
                        };
                        await dbService.updateAmazonReturn(editingReturn.id, payload);
                        showToast('Return order updated successfully!', 'success');
                      } else {
                        await dbService.createAmazonReturn(
                          returnProductName.trim(),
                          returnDescription.trim(),
                          returnOrderedDate,
                          returnExpectedDeliveryDate,
                          returnDeadlineDate,
                          returnLocation.trim(),
                          returnEventId,
                          returnUserId || userProfile.id,
                          parseFloat(String(returnAmount)),
                          labelFileBase64 || undefined
                        );
                        showToast('Return order registered successfully!', 'success');
                      }
                      fetchAmazonData();
                      setIsDrawerOpen(false);
                    } catch (err: any) {
                      showToast(err.message || 'Failed to save return order', 'error');
                    } finally {
                      setSaving(false);
                    }
                  }}>
                    <div className="glass-input-group">
                      <CustomDropdown
                        label="Seva Event *"
                        options={events.map(ev => ({ value: ev.id, label: ev.title }))}
                        value={returnEventId}
                        onChange={setReturnEventId}
                        disabled={saving}
                        placeholder="Select Event..."
                      />
                    </div>

                    <div className="glass-input-group">
                      <label className="glass-input-label">Product Name *</label>
                      <input
                        type="text"
                        className="glass-input"
                        placeholder="e.g. AmazonBasics AA Batteries"
                        required
                        value={returnProductName}
                        onChange={(e) => setReturnProductName(e.target.value)}
                        disabled={saving}
                      />
                    </div>

                    <div className="glass-input-group">
                      <label className="glass-input-label">Notes / Description</label>
                      <textarea
                        className="glass-input"
                        placeholder="e.g. Return reason, item status, barcode links..."
                        value={returnDescription}
                        onChange={(e) => setReturnDescription(e.target.value)}
                        disabled={saving}
                        style={{ height: '70px', resize: 'none' }}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                      <div className="glass-input-group">
                        <label className="glass-input-label">Price / Amount ($)</label>
                        <input
                          type="number"
                          step="0.01"
                          className="glass-input"
                          placeholder="e.g. 49.99"
                          required
                          value={returnAmount}
                          onChange={(e) => setReturnAmount(e.target.value)}
                          disabled={saving}
                        />
                      </div>
                      <div className="glass-input-group">
                        <label className="glass-input-label">Delivery Location</label>
                        <input
                          type="text"
                          className="glass-input"
                          placeholder="e.g. London Room 4"
                          value={returnLocation}
                          onChange={(e) => setReturnLocation(e.target.value)}
                          disabled={saving}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                      <div className="glass-input-group">
                        <label className="glass-input-label">Ordered Date</label>
                        <input
                          type="date"
                          className="glass-input"
                          value={returnOrderedDate}
                          onChange={(e) => setReturnOrderedDate(e.target.value)}
                          disabled={saving}
                        />
                      </div>
                      <div className="glass-input-group">
                        <label className="glass-input-label">Expected Delivery</label>
                        <input
                          type="date"
                          className="glass-input"
                          value={returnExpectedDeliveryDate}
                          onChange={(e) => setReturnExpectedDeliveryDate(e.target.value)}
                          disabled={saving}
                        />
                      </div>
                    </div>

                    <div className="glass-input-group">
                      <label className="glass-input-label" style={{ color: 'var(--status-danger)' }}>Return Window Deadline *</label>
                      <input
                        type="date"
                        className="glass-input"
                        required
                        value={returnDeadlineDate}
                        onChange={(e) => setReturnDeadlineDate(e.target.value)}
                        disabled={saving}
                      />
                    </div>

                    {['Karyakarta', 'Leader', 'Sevak'].includes(role) && (
                      <>
                        <div className="glass-input-group">
                          <label className="glass-input-label">Return Status</label>
                          <select
                            className="glass-input"
                            value={returnStatus}
                            onChange={(e) => setReturnStatus(e.target.value as any)}
                            disabled={saving}
                          >
                            {['Assigned', 'Ordered', 'Delivered', 'Event Ended', 'Arrived Back', 'Return Label', 'Label Generated', 'Returned Processing', 'Payment Received', 'Payment not received', 'Return Declined', 'Label Pending'].map(st => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </div>

                        <div className="glass-input-group">
                          <label className="glass-input-label">Buyer Assignment</label>
                          <select
                            className="glass-input"
                            value={returnUserId}
                            onChange={(e) => setReturnUserId(e.target.value)}
                            disabled={saving}
                          >
                            {profiles.map(p => (
                              <option key={p.id} value={p.id}>{p.full_name} ({p.role})</option>
                            ))}
                          </select>
                        </div>

                        <div className="glass-input-group">
                          <label className="glass-input-label">Tracking / Carrier details</label>
                          <input
                            type="text"
                            className="glass-input"
                            placeholder="e.g. UPS 1Z99999999999"
                            value={returnTrackingDetails}
                            onChange={(e) => setReturnTrackingDetails(e.target.value)}
                            disabled={saving}
                          />
                        </div>
                      </>
                    )}

                    <div className="glass-input-group">
                      <label className="glass-input-label">Return Shipping Label File</label>
                      <div
                        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={async (e) => {
                          e.preventDefault();
                          setIsDragging(false);
                          const file = e.dataTransfer.files[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = () => {
                              setLabelFileBase64(reader.result as string);
                              setLabelFileName(file.name);
                              setLabelFileSize((file.size / 1024).toFixed(1) + ' KB');
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                        onClick={() => {
                          const el = document.getElementById('return-label-upload-file');
                          if (el) el.click();
                        }}
                        className={`drag-drop-area ${isDragging ? 'dragging' : ''}`}
                        style={{
                          border: '2px dashed var(--glass-border)',
                          borderRadius: '16px',
                          padding: '24px 16px',
                          textAlign: 'center',
                          cursor: 'pointer',
                          background: 'rgba(255, 255, 255, 0.02)',
                          transition: 'all 0.2s ease',
                          animation: isDragging ? 'pulse 1s infinite' : 'none'
                        }}
                      >
                        <UploadCloud size={32} color="var(--primary-accent)" style={{ margin: '0 auto 10px auto', display: 'block' }} />
                        {labelFileName ? (
                          <div>
                            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--primary-accent)' }}>{labelFileName}</div>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>{labelFileSize}</div>
                          </div>
                        ) : (
                          <div>
                            <div style={{ fontSize: '13px', fontWeight: 600 }}>Drag & Drop Shipping Label file here</div>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>PNG, JPG or PDF format (max 5MB)</div>
                          </div>
                        )}
                        <input
                          id="return-label-upload-file"
                          type="file"
                          accept="image/*,application/pdf"
                          style={{ display: 'none' }}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = () => {
                                setLabelFileBase64(reader.result as string);
                                setLabelFileName(file.name);
                                setLabelFileSize((file.size / 1024).toFixed(1) + ' KB');
                              };
                              reader.readAsDataURL(file);
                            }
                          }}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '20px' }}>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingReturn) {
                            setDrawerMode('details');
                          } else {
                            setIsDrawerOpen(false);
                          }
                        }}
                        style={{
                          background: 'var(--input-bg)',
                          border: '1px solid var(--glass-border)',
                          color: 'var(--text-primary)',
                          borderRadius: '16px',
                          padding: '14px',
                          cursor: 'pointer',
                          fontWeight: 700
                        }}
                      >
                        Cancel
                      </button>
                      <button type="submit" className="btn-primary" style={{ marginTop: 0 }} disabled={saving}>
                        {saving ? <Loader size={16} className="animate-spin" /> : (editingReturn ? 'Save Changes' : 'Register Order')}
                      </button>
                    </div>
                  </form>
                </>
              )
            ) : (
              drawerMode === 'details' && currentItem ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', paddingBottom: '20px' }}>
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
                    ) : (<div style={{ width: '38px', height: '38px' }}></div>)}
                  </div>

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
                  ) : <></>}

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
                  </div>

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
                        ? `In Stock${currentItem.shelf_location ? ` • Located at ${currentItem.shelf_location}` : ''}`
                        : currentItem.status === 'Low Stock'
                          ? `Low Stock (${currentItem.quantity} ${currentItem.unit} left)`
                          : `Out of Stock`
                      }
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '22px', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--text-primary)' }}>
                        {currentItem.quantity} {currentItem.unit}
                      </span>
                    </div>
                  </div>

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

                  {currentItem.pack_distribution && currentItem.pack_distribution.length > 0 && (
                    <div style={{ margin: '14px 0' }}>
                      <h4 style={{ fontSize: '15px', fontWeight: 700, fontFamily: 'var(--font-heading)', marginBottom: '6px', color: 'var(--text-primary)' }}>
                        Pack Breakdown
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {currentItem.pack_distribution.map((pack: any, idx: number) => (
                          <div key={idx} style={{
                            display: 'flex', justifyContent: 'space-between',
                            background: 'var(--input-bg)', border: '1px solid var(--glass-border)',
                            borderRadius: '10px', padding: '8px 12px', fontSize: '12px', color: 'var(--text-secondary)'
                          }}>
                            <span>📦 {pack.count} {pack.count === 1 ? 'pack' : 'packs'}</span>
                            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{pack.size} {pack.unit} each</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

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
                </div>
              ) : (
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
                          <input
                            type="number"
                            className="glass-input"
                            required
                            min="0"
                            value={formQuantity}
                            onChange={(e) => setFormQuantity(parseInt(e.target.value) || 0)}
                            disabled={saving || packDistribution.length > 0}
                            style={{ flex: 1 }}
                          />
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <button type="button" onClick={() => !saving && packDistribution.length === 0 && handleQuantityStep(1)} style={{ background: 'var(--input-bg)', border: '1px solid var(--glass-border)', borderRadius: '4px', padding: '2px 8px', fontSize: '10px', color: 'var(--text-primary)', opacity: packDistribution.length > 0 ? 0.5 : 1, cursor: packDistribution.length > 0 ? 'not-allowed' : 'pointer' }}>▲</button>
                            <button type="button" onClick={() => !saving && packDistribution.length === 0 && handleQuantityStep(-1)} style={{ background: 'var(--input-bg)', border: '1px solid var(--glass-border)', borderRadius: '4px', padding: '2px 8px', fontSize: '10px', color: 'var(--text-primary)', opacity: packDistribution.length > 0 ? 0.5 : 1, cursor: packDistribution.length > 0 ? 'not-allowed' : 'pointer' }}>▼</button>
                          </div>
                        </div>
                        {packDistribution.length > 0 && (
                          <div style={{ fontSize: '10px', color: 'var(--primary-accent)', marginTop: '4px', fontWeight: 600 }}>
                            Calculated from Pack Breakdown
                          </div>
                        )}
                      </div>

                      <div className="glass-input-group">
                        <label className="glass-input-label">Unit *</label>
                        <CustomDropdown
                          options={UNIT_OPTIONS}
                          value={formUnit}
                          onChange={setFormUnit}
                          disabled={saving}
                          placeholder="Select unit"
                        />
                      </div>
                    </div>

                    {/* Pack Breakdown Section */}
                    <div style={{
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '16px',
                      padding: '14px',
                      marginBottom: '16px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>Pack Breakdown (Optional)</span>
                        <button
                          type="button"
                          onClick={() => setPackDistribution([...packDistribution, { count: 1, size: 0, unit: formUnit }])}
                          style={{
                            padding: '4px 8px', borderRadius: '8px',
                            background: 'var(--primary-gradient)', color: 'var(--accent-text)',
                            border: 'none', fontSize: '11px', fontWeight: 700,
                            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px'
                          }}
                        >
                          <Plus size={12} /> Add Pack
                        </button>
                      </div>

                      {packDistribution.length === 0 ? (
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', padding: '6px 0' }}>
                          No pack distribution specified. Click "+ Add Pack" to define packs.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {packDistribution.map((pack, idx) => (
                            <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <input
                                type="number"
                                className="glass-input"
                                style={{ width: '60px', marginBottom: 0, padding: '6px 8px', height: '36px', textAlign: 'center' }}
                                placeholder="Qty"
                                min="1"
                                value={pack.count || ''}
                                onChange={(e) => {
                                  const updated = [...packDistribution];
                                  updated[idx].count = parseInt(e.target.value) || 0;
                                  setPackDistribution(updated);
                                }}
                                disabled={saving}
                              />
                              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>packs of</span>
                              <input
                                type="number"
                                className="glass-input"
                                style={{ width: '80px', marginBottom: 0, padding: '6px 8px', height: '36px', textAlign: 'center' }}
                                placeholder="Size"
                                min="0"
                                step="any"
                                value={pack.size || ''}
                                onChange={(e) => {
                                  const updated = [...packDistribution];
                                  updated[idx].size = parseFloat(e.target.value) || 0;
                                  setPackDistribution(updated);
                                }}
                                disabled={saving}
                              />
                              <input
                                type="text"
                                className="glass-input"
                                style={{ width: '65px', marginBottom: 0, padding: '6px 8px', height: '36px', textAlign: 'center' }}
                                placeholder="Unit"
                                value={pack.unit}
                                onChange={(e) => {
                                  const updated = [...packDistribution];
                                  updated[idx].unit = e.target.value;
                                  setPackDistribution(updated);
                                }}
                                disabled={saving}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setPackDistribution(packDistribution.filter((_, i) => i !== idx));
                                }}
                                style={{
                                  background: 'var(--status-danger-bg)', border: 'none',
                                  borderRadius: '8px', width: '36px', height: '36px',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  color: 'var(--status-danger)', cursor: 'pointer'
                                }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                      <div className="glass-input-group">
                        <label className="glass-input-label">Status *</label>
                        <CustomDropdown
                          options={STATUS_OPTIONS}
                          value={formStatus}
                          onChange={(val) => setFormStatus(val as any)}
                          disabled={saving}
                          placeholder="Select status"
                        />
                      </div>

                      <div className="glass-input-group">
                        <label className="glass-input-label">Category</label>
                        <CustomDropdown
                          options={categories.map(c => ({ value: c.id, label: c.name }))}
                          value={formCategoryId}
                          onChange={setFormCategoryId}
                          disabled={saving}
                          placeholder="Select category"
                        />
                      </div>
                    </div>

                    <div className="glass-input-group">
                      <label className="glass-input-label">Shelf Location</label>
                      <input
                        type="text"
                        className="glass-input"
                        placeholder="e.g. Shelf A, Cold Storage Room, Pantry Rack 3"
                        value={formShelfLocation}
                        onChange={(e) => setFormShelfLocation(e.target.value)}
                        disabled={saving}
                      />
                    </div>

                    <div className="glass-input-group" style={{ marginBottom: '20px' }}>
                      <label className="glass-input-label">Product Image</label>
                      <div
                        onClick={() => !saving && fileInputRef.current?.click()}
                        style={{
                          height: '110px',
                          border: '2px dashed var(--glass-border)',
                          borderRadius: '16px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          overflow: 'hidden',
                          position: 'relative',
                          background: 'rgba(255, 255, 255, 0.02)',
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
                      {(productImagePreview || formImageUrl) && (
                        <button
                          type="button"
                          onClick={handleRemoveProductImage}
                          disabled={saving || productImageUploading}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--status-danger)',
                            fontSize: '12px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            marginTop: '8px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 8px',
                            borderRadius: '6px',
                            transition: 'background 0.2s',
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(234, 84, 85, 0.08)'}
                          onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                        >
                          <Trash2 size={13} />
                          <span>Remove Product Image</span>
                        </button>
                      )}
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
                </>
              )
            )}
          </div>
        </div>
      )}

      {/* Choices drawer for plus click */}
      {activeModal === 'product_choices' && (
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

              {role === 'Leader' && (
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
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Category Drawer */}
      {activeModal === 'category' && (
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
      )}



      {/* Add Department Drawer */}
      {activeModal === 'department' && (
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
      )}

      {/* Add User Drawer */}
      {activeModal === 'user' && (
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
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmItem && (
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
      )}
    </div>
  );
};