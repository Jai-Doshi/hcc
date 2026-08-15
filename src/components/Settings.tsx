import React, { useState, useEffect, useRef } from 'react';
import {
  LogOut, Moon, Sun, Database, Camera, Loader,
  User, SlidersHorizontal, ChevronLeft, ShieldCheck, Crown, Shield, Star, Users2, ChevronRight,
  List, Trash2, Edit, Plus, Search, Mail, Lock
} from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { ROLE_COLORS, ROLE_LABELS, supabase, getInitials, deleteStorageFileByUrl, dbService } from '../lib/supabase';
import type { Profile, Department, UserRole, KitchenCategory, Event } from '../lib/supabase';
import { signOut } from '../lib/auth';
import { CustomDropdown } from './CustomDropdown';

interface SettingsProps {
  userProfile: Profile;
  isDarkMode: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
  onUpdateProfile?: (updated: Profile) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  onRefreshCategories?: () => void;
  onRefreshShelves?: () => void;
}

export const Settings: React.FC<SettingsProps> = ({
  userProfile,
  isDarkMode,
  onToggleTheme,
  onLogout,
  onUpdateProfile,
  showToast,
  onRefreshCategories,
  onRefreshShelves,
}) => {
  const [department, setDepartment] = useState<Department | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Avatar upload UI preview state (for Personal Info Edit Page)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  // Sub-view management
  const [activeSubView, setActiveSubView] = useState<'main' | 'personal_info' | 'my_list'>('main');

  // Personal Info Form State
  const [infoName, setInfoName] = useState(userProfile.full_name);
  const [infoPassword, setInfoPassword] = useState('');
  const [infoConfirmPassword, setInfoConfirmPassword] = useState('');
  const [savingInfo, setSavingInfo] = useState(false);

  // My List Management State
  const [activeTab, setActiveTab] = useState<'departments' | 'categories' | 'shelves' | 'events'>('departments');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [categories, setCategories] = useState<KitchenCategory[]>([]);
  const [shelves, setShelves] = useState<any[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Event fields
  const [eventTitle, setEventTitle] = useState('');
  const [eventStartDate, setEventStartDate] = useState('');
  const [eventEndDate, setEventEndDate] = useState('');
  const [eventFlyerUrl, setEventFlyerUrl] = useState('');
  const [eventComments, setEventComments] = useState('');
  const [eventDeptIds, setEventDeptIds] = useState<string[]>([]);

  // Modals for CRUDS
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [savingItem, setSavingItem] = useState(false);

  // Department fields
  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [deptLeaderId, setDeptLeaderId] = useState<string | null>(null);

  // Category fields
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catIcon, setCatIcon] = useState('📦');
  const [catColor, setCatColor] = useState('#f59e0b');
  const [catDeptId, setCatDeptId] = useState<string | null>(null);

  // Shelf fields
  const [shelfName, setShelfName] = useState('');
  const [shelfNum, setShelfNum] = useState('');
  const [shelfType, setShelfType] = useState('shelf');
  const [shelfDoorsCount, setShelfDoorsCount] = useState(0);
  const [shelfHasDoors, setShelfHasDoors] = useState(true);
  const [shelfTempZone, setShelfTempZone] = useState('ambient');
  const [shelfNotes, setShelfNotes] = useState('');
  const [shelfDeptId, setShelfDeptId] = useState<string | null>(null);

  const isSuperAdmin = userProfile.role === 'Karyakarta';
  const isBhakto = userProfile.role === 'Bhakto';

  const userDeptId = userProfile.department_id;

  // Metadata suffix helpers
  const getCleanText = (text: string | null): string => {
    if (!text) return '';
    return text.replace(/\s*\[Dept ID: [^\]]+\]/, '');
  };

  const getDeptIdFromText = (text: string | null): string | null => {
    if (!text) return null;
    const match = text.match(/\[Dept ID: ([^\]]+)\]/);
    return match ? match[1] : null;
  };

  const attachDeptIdTag = (text: string, deptId: string | null): string => {
    const clean = getCleanText(text).trim();
    if (!deptId) return clean;
    return `${clean} [Dept ID: ${deptId}]`;
  };

  const renderCategoryIcon = (iconName: string | null, color?: string | null) => {
    const defaultIcon = <LucideIcons.Package size={20} style={{ color: color || 'inherit' }} />;
    if (!iconName) return defaultIcon;

    const formattedName = iconName
      .split('-')
      .map(part => part.charAt(0).toUpperCase() + part.slice(1))
      .join('');

    const IconComponent = (LucideIcons as any)[formattedName];
    if (IconComponent) {
      return <IconComponent size={20} style={{ color: color || 'inherit' }} />;
    }

    return <span style={{ fontSize: '20px', lineHeight: 1 }}>{iconName}</span>;
  };

  useEffect(() => {
    if (userProfile.department_id) {
      supabase
        .from('departments')
        .select('*')
        .eq('id', userProfile.department_id)
        .single()
        .then(({ data }) => {
          if (data) setDepartment(data as Department);
        });
    }
  }, [userProfile.department_id]);

  // Load My List data when sub-view opens
  useEffect(() => {
    if (activeSubView === 'my_list') {
      fetchListData();
    }
  }, [activeSubView]);

  const fetchListData = async () => {
    setLoadingList(true);
    try {
      const deptsRes = await supabase.from('departments').select('*').order('name');
      if (deptsRes.data) setDepartments(deptsRes.data as Department[]);

      const catsRes = await supabase.from('kitchen_categories').select('*').order('name');
      if (catsRes.data) setCategories(catsRes.data as KitchenCategory[]);

      const shelvesRes = await supabase.from('kitchen_shelves').select('*').order('name');
      if (shelvesRes.data) setShelves(shelvesRes.data);

      const profilesRes = await supabase.from('profiles').select('id, full_name, role');
      if (profilesRes.data) setProfiles(profilesRes.data as Profile[]);

      const eventsData = await dbService.getEvents();
      setEvents(eventsData);
    } catch (err: any) {
      showToast(err.message || 'Failed to retrieve list data.', 'error');
    } finally {
      setLoadingList(false);
    }
  };

  const handleAvatarClick = () => {
    if (uploading) return;
    fileInputRef.current?.click();
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const fileExt = file.name.split('.').pop() || 'png';
      const filePath = `avatars/${userProfile.id}_${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('hcc-media')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('hcc-media')
        .getPublicUrl(filePath);

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', userProfile.id);

      if (updateError) throw updateError;

      if (onUpdateProfile) {
        onUpdateProfile({ ...userProfile, avatar_url: publicUrl });
      }
      showToast('Profile picture updated successfully!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to upload profile picture.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!userProfile.avatar_url) return;
    if (!window.confirm('Are you sure you want to remove your profile picture?')) return;

    setUploading(true);
    try {
      const oldUrl = userProfile.avatar_url;
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: null })
        .eq('id', userProfile.id);

      if (updateError) throw updateError;

      await deleteStorageFileByUrl(oldUrl);

      if (onUpdateProfile) {
        onUpdateProfile({ ...userProfile, avatar_url: null });
      }
      showToast('Profile picture removed successfully!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to remove profile picture.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut();
    } catch { /* silent */ }
    onLogout();
  };

  // Personal Info Form Submission
  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!infoName.trim()) {
      showToast('Name cannot be empty', 'error');
      return;
    }

    if (infoPassword) {
      if (infoPassword.length < 6) {
        showToast('Password must be at least 6 characters long', 'error');
        return;
      }
      if (infoPassword !== infoConfirmPassword) {
        showToast('Passwords do not match', 'error');
        return;
      }
    }

    setSavingInfo(true);
    try {
      // 1. Update Profile Full Name
      const { error: nameError } = await supabase
        .from('profiles')
        .update({ full_name: infoName.trim() })
        .eq('id', userProfile.id);

      if (nameError) throw nameError;

      // 2. Update Password if entered
      if (infoPassword) {
        const { error: passwordError } = await supabase.auth.updateUser({
          password: infoPassword
        });
        if (passwordError) throw passwordError;
      }

      if (onUpdateProfile) {
        onUpdateProfile({ ...userProfile, full_name: infoName.trim() });
      }

      showToast('Personal information updated successfully!', 'success');
      setInfoPassword('');
      setInfoConfirmPassword('');
      setActiveSubView('main');
    } catch (err: any) {
      showToast(err.message || 'Failed to update personal information.', 'error');
    } finally {
      setSavingInfo(false);
    }
  };

  // --- RBAC Permission Checkers ---
  const canManageDept = (dept?: Department) => {
    if (isSuperAdmin) return true;
    if (isBhakto) return false;

    // Admins and Sevaks can create departments (automatically set as leader),
    // and can update/delete departments they lead, or which is their assigned department
    if (!dept) return true; // Can create
    return dept.leader_id === userProfile.id || dept.id === userDeptId;
  };

  const canManageCategory = (_cat?: KitchenCategory) => {
    if (isSuperAdmin) return true;
    if (isBhakto) return false;

    // Leaders and Sevaks can create, update, and delete categories
    return true;
  };

  const canManageShelf = (shelf?: any) => {
    if (isSuperAdmin) return true;
    if (isBhakto) return false;

    // Admins and Sevaks can create, but only update/delete if associated with their department
    if (!shelf) return true; // Can create
    const shelfDept = getDeptIdFromText(shelf.notes);
    return shelfDept === userDeptId;
  };

  const canManageEvent = (_event?: Event) => {
    return isSuperAdmin;
  };

  // --- CRUD Save Actions ---
  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingItem(true);
    try {
      if (activeTab === 'departments') {
        if (!deptName.trim()) throw new Error('Department name is required');
        const leader = isSuperAdmin ? deptLeaderId : userProfile.id;
        const payload = {
          name: deptName.trim(),
          description: deptDesc.trim(),
          leader_id: leader || null
        };

        if (editingItem) {
          const { error } = await supabase.from('departments').update(payload).eq('id', editingItem.id);
          if (error) throw error;
          showToast(`Department "${payload.name}" updated!`, 'success');
        } else {
          const { error } = await supabase.from('departments').insert([payload]);
          if (error) throw error;
          showToast(`Department "${payload.name}" created!`, 'success');
        }
      } else if (activeTab === 'categories') {
        if (!catName.trim()) throw new Error('Category name is required');
        const payload = {
          name: catName.trim(),
          description: catDesc.trim() || null,
          icon: catIcon.trim() || '📦',
          color: catColor
        };

        if (editingItem) {
          const { error } = await supabase.from('kitchen_categories').update(payload).eq('id', editingItem.id);
          if (error) throw error;
          showToast(`Category "${payload.name}" updated!`, 'success');
        } else {
          const { error } = await supabase.from('kitchen_categories').insert([payload]);
          if (error) throw error;
          showToast(`Category "${payload.name}" created!`, 'success');
        }
        if (onRefreshCategories) onRefreshCategories();
      } else if (activeTab === 'shelves') {
        if (!shelfName.trim()) throw new Error('Shelf name is required');
        if (!shelfNum.trim()) throw new Error('Shelf number is required');

        const deptId = isSuperAdmin ? shelfDeptId : userDeptId;
        const finalNotes = attachDeptIdTag(shelfNotes, deptId);

        const payload = {
          name: shelfName.trim(),
          shelf_number: shelfNum.trim(),
          type: shelfType,
          doors_count: Number(shelfDoorsCount) || 0,
          has_doors: shelfHasDoors,
          temperature_zone: shelfTempZone,
          notes: finalNotes
        };

        if (editingItem) {
          const { error } = await supabase.from('kitchen_shelves').update(payload).eq('id', editingItem.id);
          if (error) throw error;
          showToast(`Shelf "${payload.name}" updated!`, 'success');
        } else {
          const { error } = await supabase.from('kitchen_shelves').insert([payload]);
          if (error) throw error;
          showToast(`Shelf "${payload.name}" created!`, 'success');
        }
        if (onRefreshShelves) onRefreshShelves();
      } else if (activeTab === 'events') {
        if (!eventTitle.trim()) throw new Error('Event title is required');
        if (!eventStartDate) throw new Error('Start date is required');

        if (editingItem) {
          await dbService.updateEvent(editingItem.id, eventTitle.trim(), eventStartDate, eventEndDate, eventFlyerUrl, eventComments, eventDeptIds);
          showToast(`Event "${eventTitle}" updated!`, 'success');
        } else {
          await dbService.createEvent(eventTitle.trim(), eventStartDate, eventEndDate, eventFlyerUrl, eventComments, eventDeptIds);
          showToast(`Event "${eventTitle}" created!`, 'success');
        }
      }

      setIsAddModalOpen(false);
      setEditingItem(null);
      fetchListData();
    } catch (err: any) {
      showToast(err.message || 'Failed to save item', 'error');
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteItem = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete "${name}"?`)) return;

    try {
      if (activeTab === 'departments') {
        await supabase.from('profiles').update({ role: 'Bhakto' }).eq('department_id', id);
        const { error } = await supabase.from('departments').delete().eq('id', id);
        if (error) throw error;
      } else if (activeTab === 'categories') {
        const { error } = await supabase.from('kitchen_categories').delete().eq('id', id);
        if (error) throw error;
        if (onRefreshCategories) onRefreshCategories();
      } else if (activeTab === 'shelves') {
        const { error } = await supabase.from('kitchen_shelves').delete().eq('id', id);
        if (error) throw error;
        if (onRefreshShelves) onRefreshShelves();
      } else if (activeTab === 'events') {
        await dbService.deleteEvent(id);
      }

      showToast(`Successfully deleted "${name}"`, 'success');
      fetchListData();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete item', 'error');
    }
  };

  const openAddModal = () => {
    setEditingItem(null);
    if (activeTab === 'departments') {
      setDeptName('');
      setDeptDesc('');
      setDeptLeaderId(userProfile.id);
    } else if (activeTab === 'categories') {
      setCatName('');
      setCatDesc('');
      setCatIcon('📦');
      setCatColor('#f59e0b');
      setCatDeptId(userDeptId);
    } else if (activeTab === 'shelves') {
      setShelfName('');
      setShelfNum('');
      setShelfType('shelf');
      setShelfDoorsCount(0);
      setShelfHasDoors(true);
      setShelfTempZone('ambient');
      setShelfNotes('');
      setShelfDeptId(userDeptId);
    } else if (activeTab === 'events') {
      setEventTitle('');
      setEventStartDate('');
      setEventEndDate('');
      setEventFlyerUrl('');
      setEventComments('');
      setEventDeptIds([]);
    }
    setIsAddModalOpen(true);
  };

  const openEditModal = (item: any) => {
    setEditingItem(item);
    if (activeTab === 'departments') {
      setDeptName(item.name || '');
      setDeptDesc(item.description || '');
      setDeptLeaderId(item.leader_id || '');
    } else if (activeTab === 'categories') {
      setCatName(item.name || '');
      setCatDesc(getCleanText(item.description));
      setCatIcon(item.icon || '📦');
      setCatColor(item.color || '#f59e0b');
      setCatDeptId(getDeptIdFromText(item.description) || userDeptId);
    } else if (activeTab === 'shelves') {
      setShelfName(item.name || '');
      setShelfNum(item.shelf_number || '');
      setShelfType(item.type || 'shelf');
      setShelfDoorsCount(item.doors_count || 0);
      setShelfHasDoors(item.has_doors !== false);
      setShelfTempZone(item.temperature_zone || 'ambient');
      setShelfNotes(getCleanText(item.notes));
      setShelfDeptId(getDeptIdFromText(item.notes) || userDeptId);
    } else if (activeTab === 'events') {
      setEventTitle(item.title || '');
      setEventStartDate(item.start_date?.slice(0, 10) || '');
      setEventEndDate(item.end_date?.slice(0, 10) || '');
      setEventFlyerUrl(item.flyer_url || '');
      setEventComments(item.comments || '');
      setEventDeptIds(item.department_ids || []);
    }
    setIsAddModalOpen(true);
  };

  // --- Sub-View UI Renders ---



  const renderPersonalInfoForm = () => {
    const currentAvatarUrl = avatarPreview || userProfile.avatar_url;

    return (
      <div className="scroll-view" style={{ padding: '20px', paddingBottom: '90px' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
          <button
            onClick={() => {
              setAvatarPreview(null);
              setActiveSubView('main');
            }}
            style={{
              width: '40px', height: '40px', borderRadius: '50%',
              background: 'var(--glass-bg)', border: '1px solid var(--glass-border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--text-primary)', cursor: 'pointer'
            }}
          >
            <ChevronLeft size={20} />
          </button>
          <h2 style={{ fontSize: '20px', fontWeight: 800 }}>Personal Information</h2>
        </div>

        <form onSubmit={handleSaveInfo} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="glass-panel" style={{ padding: '20px', borderRadius: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>

            {/* Profile Image Uploader Box (Inventory Drawer Style) */}
            <div className="glass-input-group">
              <label className="glass-input-label">Profile Image</label>
              <div
                onClick={() => !uploading && fileInputRef.current?.click()}
                style={{
                  height: '130px',
                  border: '2px dashed var(--glass-border)',
                  borderRadius: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: uploading ? 'not-allowed' : 'pointer',
                  overflow: 'hidden',
                  position: 'relative',
                  background: 'rgba(255, 255, 255, 0.02)',
                }}
              >
                {currentAvatarUrl ? (
                  <img
                    src={currentAvatarUrl}
                    alt={userProfile.full_name}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    <Camera size={28} style={{ marginBottom: '6px', color: 'var(--text-secondary)' }} />
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>Tap to upload profile image</div>
                    <div style={{ fontSize: '11px', marginTop: '2px' }}>PNG, JPG or WEBP formats</div>
                  </div>
                )}

                {uploading && (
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
                onChange={handleAvatarChange}
                accept="image/*"
                style={{ display: 'none' }}
                disabled={uploading}
              />

              {/* Remove Profile Image Button */}
              {currentAvatarUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  disabled={uploading}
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
                  <span>Remove Profile Image</span>
                </button>
              )}
            </div>

            <div className="glass-input-group">
              <label className="glass-input-label">Full Name</label>
              <input
                type="text"
                className="glass-input"
                value={infoName}
                onChange={(e) => setInfoName(e.target.value)}
                placeholder="Enter full name"
                disabled={savingInfo}
                required
              />
            </div>

            <div className="glass-input-group">
              <label className="glass-input-label">Email Address</label>
              <input
                type="email"
                className="glass-input"
                value={userProfile.email}
                disabled
                style={{ opacity: 0.6, cursor: 'not-allowed' }}
              />
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Mail size={12} /> Email address is managed by administrator and cannot be changed.
              </span>
            </div>

            <div style={{ borderTop: '1px solid var(--glass-border)', margin: '10px 0', paddingTop: '16px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Lock size={15} /> Update Password (Optional)
              </h3>
            </div>

            <div className="glass-input-group">
              <label className="glass-input-label">New Password</label>
              <input
                type="password"
                className="glass-input"
                value={infoPassword}
                onChange={(e) => setInfoPassword(e.target.value)}
                placeholder="Min. 6 characters"
                disabled={savingInfo}
              />
            </div>

            <div className="glass-input-group">
              <label className="glass-input-label">Confirm New Password</label>
              <input
                type="password"
                className="glass-input"
                value={infoConfirmPassword}
                onChange={(e) => setInfoConfirmPassword(e.target.value)}
                placeholder="Repeat new password"
                disabled={savingInfo}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingInfo}
            style={{
              width: '100%', padding: '14px', borderRadius: '16px',
              background: 'var(--primary-gradient)', color: 'var(--accent-text)',
              border: 'none', fontSize: '15px', fontWeight: 700,
              boxShadow: 'var(--accent-glow)', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
            }}
          >
            {savingInfo ? (
              <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
            ) : (
              'Save Changes'
            )}
          </button>
        </form>
      </div>
    );
  };

  const renderMyListForm = () => {
    // Search filtering
    const filteredDepts = departments.filter(d =>
      d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (d.description && d.description.toLowerCase().includes(searchQuery.toLowerCase()))
    );

    const filteredCats = categories.filter(c =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.description && getCleanText(c.description).toLowerCase().includes(searchQuery.toLowerCase()))
    );

    const filteredShelves = shelves.filter(s =>
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.shelf_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.notes && getCleanText(s.notes).toLowerCase().includes(searchQuery.toLowerCase()))
    );

    const getLeaderName = (dept: Department) => {
      if (dept.leader_id) {
        const directLeader = profiles.find(p => p.id === dept.leader_id);
        if (directLeader) return directLeader.full_name;
      }
      // Fallback: Find a user with role 'Leader' assigned to this department ID
      const assignedLeader = profiles.find(p => p.role === 'Leader' && p.department_id === dept.id);
      if (assignedLeader) return assignedLeader.full_name;

      // Secondary Fallback: Find a user with role 'Karyakarta' (Super Admin) assigned to this department ID
      const assignedKaryakarta = profiles.find(p => p.role === 'Karyakarta' && p.department_id === dept.id);
      if (assignedKaryakarta) return assignedKaryakarta.full_name;

      return 'No leader';
    };

    const getDeptName = (deptId: string | null) => {
      if (!deptId) return 'Global (None)';
      return departments.find(d => d.id === deptId)?.name || 'Unknown Dept';
    };

    const canAddCurrentTab = () => {
      if (activeTab === 'departments') return canManageDept();
      if (activeTab === 'categories') return canManageCategory();
      if (activeTab === 'events') return canManageEvent();
      return canManageShelf();
    };

    return (
      <div className="scroll-view" style={{ padding: '20px', paddingBottom: '90px' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
          <button
            onClick={() => setActiveSubView('main')}
            style={{
              width: '40px', height: '40px', borderRadius: '50%',
              background: 'var(--glass-bg)', border: '1px solid var(--glass-border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--text-primary)', cursor: 'pointer'
            }}
          >
            <ChevronLeft size={20} />
          </button>
          <h2 style={{ fontSize: '20px', fontWeight: 800 }}>My List</h2>
        </div>

        {/* Tab Selection */}
        <div style={{
          display: 'flex', flexWrap: 'wrap', gap: '6px',
          background: 'var(--glass-bg)', padding: '4px', borderRadius: '14px',
          border: '1px solid var(--glass-border)', marginBottom: '16px'
        }}>
          {(['departments', 'categories', 'shelves', ...(isSuperAdmin ? ['events'] : [])] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => { setActiveTab(tab as any); setSearchQuery(''); }}
              style={{
                flex: '1 1 auto', padding: '10px 4px', borderRadius: '10px', border: 'none',
                background: activeTab === tab ? 'var(--primary-gradient)' : 'transparent',
                color: activeTab === tab ? 'var(--accent-text)' : 'var(--text-secondary)',
                fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                transition: 'all 0.2s', textTransform: 'capitalize'
              }}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Search Bar + Add Button */}
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '16px' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: '14px', top: '14px' }} />
            <input
              type="text"
              className="glass-input"
              style={{ paddingLeft: '40px', marginBottom: 0 }}
              placeholder={`Search ${activeTab}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          {!isBhakto && canAddCurrentTab() && (
            <button
              onClick={openAddModal}
              style={{
                padding: '12px 16px', borderRadius: '14px',
                background: 'var(--primary-gradient)', color: 'var(--accent-text)',
                border: 'none', fontSize: '14px', fontWeight: 700,
                boxShadow: 'var(--accent-glow)', cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: '6px',
                whiteSpace: 'nowrap', minHeight: '48px'
              }}
            >
              <Plus size={16} /> Add
            </button>
          )}
        </div>

        {/* List Content */}
        {loadingList ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
            <Loader size={30} style={{ animation: 'spin 1s linear infinite', color: 'var(--primary-accent)' }} />
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {activeTab === 'departments' && (
              filteredDepts.length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px' }}>No departments found</div>
              ) : (
                filteredDepts.map(d => {
                  const allowed = canManageDept(d);
                  return (
                    <div className="glass-panel" key={d.id} style={{ padding: '16px', borderRadius: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ flex: 1, marginRight: '10px' }}>
                        <h4 style={{ fontSize: '15px', fontWeight: 700 }}>{d.name}</h4>
                        {d.description && <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>{d.description}</p>}
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '6px', fontWeight: 600 }}>
                          👑 Leader: {getLeaderName(d)}
                        </div>
                      </div>
                      {!isBhakto && allowed && (
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            onClick={() => openEditModal(d)}
                            style={{
                              width: '32px', height: '32px', borderRadius: '50%',
                              background: 'var(--input-bg)', border: 'none',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              color: 'var(--text-secondary)', cursor: 'pointer'
                            }}
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            onClick={() => handleDeleteItem(d.id, d.name)}
                            style={{
                              width: '32px', height: '32px', borderRadius: '50%',
                              background: 'var(--status-danger-bg)', border: 'none',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              color: 'var(--status-danger)', cursor: 'pointer'
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )
            )}

            {activeTab === 'categories' && (
              filteredCats.length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px' }}>No categories found</div>
              ) : (
                filteredCats.map(c => {
                  const allowed = canManageCategory(c);
                  const cleanDesc = getCleanText(c.description);
                  const taggedDeptId = getDeptIdFromText(c.description);
                  return (
                    <div className="glass-panel" key={c.id} style={{ padding: '16px', borderRadius: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, marginRight: '10px' }}>
                        <div style={{
                          width: '42px', height: '42px', borderRadius: '12px',
                          background: c.color ? `${c.color}22` : 'var(--input-bg)',
                          border: `1px solid ${c.color || 'var(--glass-border)'}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: '20px', color: c.color || 'inherit'
                        }}>
                          {renderCategoryIcon(c.icon, c.color)}
                        </div>
                        <div>
                          <h4 style={{ fontSize: '15px', fontWeight: 700 }}>{c.name}</h4>
                          {cleanDesc && <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>{cleanDesc}</p>}
                          {taggedDeptId && (
                            <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '4px', fontWeight: 600 }}>
                              📍 Dept: {getDeptName(taggedDeptId)}
                            </div>
                          )}
                        </div>
                      </div>
                      {!isBhakto && allowed && (
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            onClick={() => openEditModal(c)}
                            style={{
                              width: '32px', height: '32px', borderRadius: '50%',
                              background: 'var(--input-bg)', border: 'none',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              color: 'var(--text-secondary)', cursor: 'pointer'
                            }}
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            onClick={() => handleDeleteItem(c.id, c.name)}
                            style={{
                              width: '32px', height: '32px', borderRadius: '50%',
                              background: 'var(--status-danger-bg)', border: 'none',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              color: 'var(--status-danger)', cursor: 'pointer'
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )
            )}

            {activeTab === 'shelves' && (
              filteredShelves.length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px' }}>No shelves found</div>
              ) : (
                filteredShelves.map(s => {
                  const allowed = canManageShelf(s);
                  const cleanNotes = getCleanText(s.notes);
                  const taggedDeptId = getDeptIdFromText(s.notes);
                  return (
                    <div className="glass-panel" key={s.id} style={{ padding: '16px', borderRadius: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ flex: 1, marginRight: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <h4 style={{ fontSize: '15px', fontWeight: 700 }}>{s.name}</h4>
                          <span style={{
                            fontSize: '10px', padding: '2px 6px', borderRadius: '6px',
                            background: 'var(--input-bg)', border: '1px solid var(--glass-border)',
                            color: 'var(--text-secondary)', fontWeight: 700
                          }}>
                            # {s.shelf_number}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                          <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Type: <strong>{s.type || 'shelf'}</strong></span>
                          <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Zone: <strong>{s.temperature_zone || 'ambient'}</strong></span>
                          {s.has_doors && <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Doors: <strong>{s.doors_count}</strong></span>}
                        </div>
                        {cleanNotes && <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>{cleanNotes}</p>}
                        {taggedDeptId && (
                          <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '4px', fontWeight: 600 }}>
                            📍 Dept: {getDeptName(taggedDeptId)}
                          </div>
                        )}
                      </div>
                      {!isBhakto && allowed && (
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            onClick={() => openEditModal(s)}
                            style={{
                              width: '32px', height: '32px', borderRadius: '50%',
                              background: 'var(--input-bg)', border: 'none',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              color: 'var(--text-secondary)', cursor: 'pointer'
                            }}
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            onClick={() => handleDeleteItem(s.id, s.name)}
                            style={{
                              width: '32px', height: '32px', borderRadius: '50%',
                              background: 'var(--status-danger-bg)', border: 'none',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              color: 'var(--status-danger)', cursor: 'pointer'
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )
            )}

            {activeTab === 'events' && (
              events.filter(ev => !searchQuery || ev.title.toLowerCase().includes(searchQuery.toLowerCase())).length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px' }}>No events found</div>
              ) : (
                events.filter(ev => !searchQuery || ev.title.toLowerCase().includes(searchQuery.toLowerCase())).map(ev => {
                  const allowed = canManageEvent(ev);
                  return (
                    <div className="glass-panel" key={ev.id} style={{ padding: '16px', borderRadius: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ flex: 1, marginRight: '10px' }}>
                        <h4 style={{ fontSize: '15px', fontWeight: 700 }}>{ev.title}</h4>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                          📅 {ev.start_date?.slice(0, 10) || 'TBD'} — {ev.end_date?.slice(0, 10) || 'TBD'}
                        </div>
                        {ev.comments && (
                          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                            {ev.comments.slice(0, 80)}{ev.comments.length > 80 ? '…' : ''}
                          </div>
                        )}
                      </div>
                      {allowed && (
                        <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                          <button
                            onClick={() => openEditModal(ev)}
                            style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)', cursor: 'pointer' }}
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            onClick={() => handleDeleteItem(ev.id, ev.title)}
                            style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--status-danger-bg)', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--status-danger)', cursor: 'pointer' }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )
            )}

            {/* Add Button removed from bottom */}
          </div>
        )}
      </div>
    );
  };

  // --- Render Modals ---

  const renderAddEditModal = () => {
    if (!isAddModalOpen) return null;

    const leaderOptions = [
      { value: '', label: '— No leader —' },
      ...profiles
        .filter(p => p.role === 'Leader' || p.role === 'Karyakarta')
        .map(p => ({ value: p.id, label: p.full_name }))
    ];

    const departmentOptions = [
      { value: '', label: '— Global (No Dept) —' },
      ...departments.map(d => ({ value: d.id, label: d.name }))
    ];

    return (
      <div style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        background: 'rgba(0, 0, 0, 0.45)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 9999, padding: '20px',
        backdropFilter: 'blur(5px)',
      }}>
        <div className="glass-panel" style={{
          width: '100%', maxWidth: '380px',
          borderRadius: '24px', padding: '24px',
          background: 'var(--bg-main)',
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.3)',
          maxHeight: '90vh', overflowY: 'auto'
        }}>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
            <h3 style={{ fontSize: '17px', fontWeight: 800 }}>
              {editingItem ? 'Edit' : 'Add New'} {activeTab === 'departments' ? 'Department' : activeTab === 'categories' ? 'Category' : activeTab === 'events' ? 'Event' : 'Shelf'}
            </h3>
            <button
              onClick={() => { setIsAddModalOpen(false); setEditingItem(null); }}
              style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '20px' }}
            >
              &times;
            </button>
          </div>

          <form onSubmit={handleSaveItem} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

            {/* Department Fields */}
            {activeTab === 'departments' && (
              <>
                <div className="glass-input-group">
                  <label className="glass-input-label">Department Name *</label>
                  <input
                    type="text"
                    className="glass-input"
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    placeholder="Enter name"
                    required
                    disabled={savingItem}
                  />
                </div>
                <div className="glass-input-group">
                  <label className="glass-input-label">Description</label>
                  <textarea
                    className="glass-input"
                    style={{ minHeight: '80px', resize: 'vertical' }}
                    value={deptDesc}
                    onChange={(e) => setDeptDesc(e.target.value)}
                    placeholder="Enter description"
                    disabled={savingItem}
                  />
                </div>
                {isSuperAdmin && (
                  <div className="glass-input-group">
                    <label className="glass-input-label">Leader</label>
                    <CustomDropdown
                      options={leaderOptions}
                      value={deptLeaderId || ''}
                      onChange={(val) => setDeptLeaderId(val || null)}
                      placeholder="Select a Leader"
                      disabled={savingItem}
                    />
                  </div>
                )}
              </>
            )}

            {/* Category Fields */}
            {activeTab === 'categories' && (
              <>
                <div className="glass-input-group">
                  <label className="glass-input-label">Category Name *</label>
                  <input
                    type="text"
                    className="glass-input"
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Enter name"
                    required
                    disabled={savingItem}
                  />
                </div>
                <div className="glass-input-group">
                  <label className="glass-input-label">Description</label>
                  <textarea
                    className="glass-input"
                    style={{ minHeight: '80px', resize: 'vertical' }}
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    placeholder="Enter description"
                    disabled={savingItem}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div className="glass-input-group">
                    <label className="glass-input-label">Icon</label>
                    <CustomDropdown
                      options={[
                        { value: 'package', label: '📦 Package' },
                        { value: 'utensils', label: '🍴 Utensils' },
                        { value: 'utensils-crossed', label: '🍽️ Crossed Utensils' },
                        { value: 'chef-hat', label: '🧑‍🍳 Chef Hat' },
                        { value: 'apple', label: '🍎 Apple' },
                        { value: 'citrus', label: '🍋 Citrus' },
                        { value: 'carrot', label: '🥕 Carrot' },
                        { value: 'soup', label: '🥣 Soup' },
                        { value: 'cookie', label: '🍪 Cookie' },
                        { value: 'cake', label: '🍰 Cake' },
                        { value: 'ice-cream', label: '🍦 Ice Cream' },
                        { value: 'pizza', label: '🍕 Pizza' },
                        { value: 'coffee', label: '☕ Coffee' },
                        { value: 'wine', label: '🍷 Wine' },
                        { value: 'flame', label: '🔥 Flame' },
                        { value: 'refrigerator', label: '❄️ Refrigerator' }
                      ]}
                      value={catIcon || 'package'}
                      onChange={(val) => setCatIcon(val)}
                      placeholder="Select Icon"
                      disabled={savingItem}
                    />
                  </div>
                  <div className="glass-input-group">
                    <label className="glass-input-label">Theme Color</label>
                    <input
                      type="color"
                      className="glass-input"
                      style={{ padding: '6px 8px', height: '48px', cursor: 'pointer' }}
                      value={catColor}
                      onChange={(e) => setCatColor(e.target.value)}
                      disabled={savingItem}
                    />
                  </div>
                </div>
                {isSuperAdmin && (
                  <div className="glass-input-group">
                    <label className="glass-input-label">Department Assignment</label>
                    <CustomDropdown
                      options={departmentOptions}
                      value={catDeptId || ''}
                      onChange={(val) => setCatDeptId(val || null)}
                      placeholder="Select Department"
                      disabled={savingItem}
                    />
                  </div>
                )}
              </>
            )}

            {/* Shelf Fields */}
            {activeTab === 'shelves' && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px' }}>
                  <div className="glass-input-group">
                    <label className="glass-input-label">Shelf Name *</label>
                    <input
                      type="text"
                      className="glass-input"
                      value={shelfName}
                      onChange={(e) => setShelfName(e.target.value)}
                      placeholder="e.g. Rack A"
                      required
                      disabled={savingItem}
                    />
                  </div>
                  <div className="glass-input-group">
                    <label className="glass-input-label">Number *</label>
                    <input
                      type="text"
                      className="glass-input"
                      value={shelfNum}
                      onChange={(e) => setShelfNum(e.target.value)}
                      placeholder="e.g. 1"
                      required
                      disabled={savingItem}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div className="glass-input-group">
                    <label className="glass-input-label">Type</label>
                    <CustomDropdown
                      options={[
                        { value: 'shelf', label: 'Shelf' },
                        { value: 'fridge', label: 'Fridge' },
                        { value: 'freezer', label: 'Freezer' },
                        { value: 'pantry', label: 'Pantry' },
                        { value: 'cabinet', label: 'Cabinet' }
                      ]}
                      value={shelfType}
                      onChange={(val) => setShelfType(val)}
                      disabled={savingItem}
                    />
                  </div>
                  <div className="glass-input-group">
                    <label className="glass-input-label">Temp Zone</label>
                    <CustomDropdown
                      options={[
                        { value: 'ambient', label: 'Ambient' },
                        { value: 'chilled', label: 'Chilled' },
                        { value: 'frozen', label: 'Frozen' }
                      ]}
                      value={shelfTempZone}
                      onChange={(val) => setShelfTempZone(val)}
                      disabled={savingItem}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '20px', padding: '4px 0' }}>
                  <label className="glass-input-label" style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', margin: 0 }}>
                    <input
                      type="checkbox"
                      checked={shelfHasDoors}
                      onChange={(e) => setShelfHasDoors(e.target.checked)}
                      disabled={savingItem}
                      style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                    />
                    Has Doors
                  </label>

                  {shelfHasDoors && (
                    <div className="glass-input-group" style={{ flex: 1, marginBottom: 0 }}>
                      <input
                        type="number"
                        className="glass-input"
                        style={{ padding: '8px 12px', minHeight: 'auto' }}
                        value={shelfDoorsCount}
                        onChange={(e) => setShelfDoorsCount(Number(e.target.value))}
                        placeholder="Doors count"
                        disabled={savingItem}
                        min="0"
                      />
                    </div>
                  )}
                </div>

                <div className="glass-input-group">
                  <label className="glass-input-label">Notes</label>
                  <textarea
                    className="glass-input"
                    style={{ minHeight: '80px', resize: 'vertical' }}
                    value={shelfNotes}
                    onChange={(e) => setShelfNotes(e.target.value)}
                    placeholder="Enter notes"
                    disabled={savingItem}
                  />
                </div>

                {isSuperAdmin && (
                  <div className="glass-input-group">
                    <label className="glass-input-label">Department Assignment</label>
                    <CustomDropdown
                      options={departmentOptions}
                      value={shelfDeptId || ''}
                      onChange={(val) => setShelfDeptId(val || null)}
                      placeholder="Select Department"
                      disabled={savingItem}
                    />
                  </div>
                )}
              </>
            )}

            {/* Event Fields */}
            {activeTab === 'events' && (
              <>
                <div className="glass-input-group">
                  <label className="glass-input-label">Event Title *</label>
                  <input
                    type="text"
                    className="glass-input"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    placeholder="e.g. Annual Gathering 2025"
                    required
                    disabled={savingItem}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div className="glass-input-group">
                    <label className="glass-input-label">Start Date *</label>
                    <input
                      type="date"
                      className="glass-input"
                      value={eventStartDate}
                      onChange={(e) => setEventStartDate(e.target.value)}
                      required
                      disabled={savingItem}
                    />
                  </div>
                  <div className="glass-input-group">
                    <label className="glass-input-label">End Date</label>
                    <input
                      type="date"
                      className="glass-input"
                      value={eventEndDate}
                      onChange={(e) => setEventEndDate(e.target.value)}
                      disabled={savingItem}
                    />
                  </div>
                </div>
                <div className="glass-input-group">
                  <label className="glass-input-label">Flyer URL (optional)</label>
                  <input
                    type="url"
                    className="glass-input"
                    value={eventFlyerUrl}
                    onChange={(e) => setEventFlyerUrl(e.target.value)}
                    placeholder="https://..."
                    disabled={savingItem}
                  />
                </div>
                <div className="glass-input-group">
                  <label className="glass-input-label">Comments / Description</label>
                  <textarea
                    className="glass-input"
                    rows={3}
                    value={eventComments}
                    onChange={(e) => setEventComments(e.target.value)}
                    placeholder="Event notes..."
                    disabled={savingItem}
                    style={{ resize: 'vertical', minHeight: '70px' }}
                  />
                </div>
                <div className="glass-input-group">
                  <label className="glass-input-label">Link to Departments</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
                    {departments.map(dept => (
                      <label key={dept.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px' }}>
                        <input
                          type="checkbox"
                          checked={eventDeptIds.includes(dept.id)}
                          onChange={(e) => {
                            if (e.target.checked) setEventDeptIds(prev => [...prev, dept.id]);
                            else setEventDeptIds(prev => prev.filter(id => id !== dept.id));
                          }}
                          disabled={savingItem}
                          style={{ width: '16px', height: '16px' }}
                        />
                        {dept.name}
                      </label>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Actions */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '10px' }}>
              <button
                type="button"
                onClick={() => { setIsAddModalOpen(false); setEditingItem(null); }}
                style={{
                  padding: '12px', borderRadius: '14px',
                  background: 'var(--glass-bg)', color: 'var(--text-secondary)',
                  border: '1px solid var(--glass-border)', fontWeight: 600, cursor: 'pointer'
                }}
                disabled={savingItem}
              >
                Cancel
              </button>
              <button
                type="submit"
                style={{
                  padding: '12px', borderRadius: '14px',
                  background: 'var(--primary-gradient)', color: 'var(--accent-text)',
                  border: 'none', fontWeight: 700, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}
                disabled={savingItem}
              >
                {savingItem ? (
                  <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} />
                ) : (
                  'Save'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  if (activeSubView === 'personal_info') {
    return renderPersonalInfoForm();
  }

  if (activeSubView === 'my_list') {
    return (
      <>
        {renderMyListForm()}
        {renderAddEditModal()}
      </>
    );
  }

  // --- Main Settings View ---

  const ROLE_ICONS: Record<UserRole, React.ReactNode> = {
    Karyakarta: <Crown size={16} />,
    Leader: <Shield size={16} />,
    Sevak: <Star size={16} />,
    Bhakto: <Users2 size={16} />,
  };

  const ROLE_WAVE_GRADIENTS: Record<UserRole, { from: string; to: string }> = {
    Karyakarta: { from: '#ffe682', to: '#ffa733' },
    Leader: { from: '#a855f7', to: '#7c3aed' },
    Sevak: { from: '#06b6d4', to: '#0891b2' },
    Bhakto: { from: '#10b981', to: '#059669' },
  };

  const role = userProfile.role;
  const roleColor = ROLE_COLORS[role];
  const waveGradient = ROLE_WAVE_GRADIENTS[role];
  const gradId = `profileWaveGradient_${role}`;

  const menuItemStyle: React.CSSProperties = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 0',
    cursor: 'pointer',
  };

  const iconWrapStyle: React.CSSProperties = {
    width: '38px', height: '38px',
    borderRadius: '50%',
    background: 'var(--input-bg)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    color: 'var(--text-secondary)',
  };

  return (
    <div className="scroll-view" style={{ padding: 0, position: 'relative', paddingBottom: '90px' }}>

      {/* Curved Header Background Wave — role-tinted */}
      <svg
        viewBox="0 0 430 220"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{
          position: 'absolute', top: 0, left: 0,
          width: '100%', height: '220px',
          zIndex: 0, pointerEvents: 'none'
        }}
      >
        <path d="M0 0H430V150C300 120, 200 220, 0 190Z" fill={`url(#${gradId})`} />
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="430" y2="220" gradientUnits="userSpaceOnUse">
            <stop stopColor={waveGradient.from} />
            <stop offset="1" stopColor={waveGradient.to} />
          </linearGradient>
        </defs>
      </svg>

      {/* Top Header Buttons Overlay */}
      <div style={{
        position: 'relative', zIndex: 10,
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '20px 20px 0 20px', height: '64px'
      }}>
        <button
          style={{
            width: '44px', height: '44px', borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.4)', border: 'none',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#2c2518', cursor: 'pointer', backdropFilter: 'blur(5px)'
          }}
        >
          <ChevronLeft size={20} />
        </button>

        <h3 style={{ fontSize: '17px', fontWeight: 700, color: '#2c2518', fontFamily: 'var(--font-heading)' }}>
          Profile
        </h3>

        <button
          style={{
            width: '44px', height: '44px', borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.4)', border: 'none',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#2c2518', cursor: 'pointer', backdropFilter: 'blur(5px)'
          }}
        >
          <SlidersHorizontal size={18} />
        </button>
      </div>

      {/* Profile Info */}
      <div style={{
        position: 'relative', zIndex: 5,
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        marginTop: '50px', marginBottom: '24px'
      }}>
        {/* Avatar */}
        <div
          onClick={handleAvatarClick}
          style={{
            position: 'relative',
            width: '106px', height: '106px', borderRadius: '50%',
            border: `4px solid white`,
            boxShadow: `0 8px 24px ${roleColor.solid}44, 0 0 0 4px ${roleColor.solid}22`,
            background: roleColor.gradient,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '40px', fontWeight: 700, color: 'white',
            marginBottom: '14px',
            cursor: uploading ? 'not-allowed' : 'pointer',
            overflow: 'hidden',
            transition: 'box-shadow 0.3s ease',
          }}
          onMouseEnter={(e) => {
            const overlay = e.currentTarget.querySelector('.avatar-edit-overlay') as HTMLElement;
            if (overlay) overlay.style.opacity = '1';
          }}
          onMouseLeave={(e) => {
            const overlay = e.currentTarget.querySelector('.avatar-edit-overlay') as HTMLElement;
            if (overlay) overlay.style.opacity = '0';
          }}
        >
          {userProfile.avatar_url ? (
            <img
              src={userProfile.avatar_url}
              alt={userProfile.full_name}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            getInitials(userProfile.full_name)
          )}

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleAvatarChange}
            accept="image/*"
            style={{ display: 'none' }}
            disabled={uploading}
          />

          <div
            className="avatar-edit-overlay"
            style={{
              position: 'absolute',
              top: 0, left: 0, right: 0, bottom: 0,
              background: 'rgba(0, 0, 0, 0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: 0,
              transition: 'opacity 0.2s ease',
              color: 'white',
            }}
          >
            {uploading ? (
              <Loader size={20} style={{ animation: 'spin 1s linear infinite' }} />
            ) : (
              <Camera size={22} />
            )}
          </div>
        </div>

        {/* Name */}
        <h3 style={{
          fontSize: '21px', fontWeight: 700,
          color: 'var(--text-primary)',
          fontFamily: 'var(--font-heading)', lineHeight: 1.2
        }}>
          {userProfile.full_name}
        </h3>

        {/* Email */}
        <span style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px', fontWeight: 500 }}>
          {userProfile.email}
        </span>

        {/* {userProfile.avatar_url && (
          <button
            onClick={handleRemoveAvatar}
            disabled={uploading}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--status-danger)',
              fontSize: '11px',
              fontWeight: 700,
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
            <Trash2 size={12} />
            <span>Remove Photo</span>
          </button>
        )} */}

        {/* Role + Verified Row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
          {/* Role Badge */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: '5px',
            padding: '5px 12px', borderRadius: '20px',
            background: roleColor.bg, color: roleColor.solid,
            fontSize: '12px', fontWeight: 700,
            border: `1px solid ${roleColor.solid}44`,
          }}>
            {ROLE_ICONS[role]}
            {ROLE_LABELS[role]}
          </div>

          <div style={{
            display: 'flex', alignItems: 'center', gap: '4px',
            color: '#4cd137', fontSize: '12px', fontWeight: 600
          }}>
            <ShieldCheck size={18} fill="#4cd137" color="#fff" />
          </div>
        </div>
      </div>

      {/* Settings Body */}
      <div style={{ padding: '0 20px' }}>

        {/* Quick Stats Row */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginBottom: '20px'
        }}>
          {[
            { label: 'Role', value: ROLE_LABELS[role], icon: ROLE_ICONS[role], color: roleColor.solid },
            { label: 'Department', value: department?.name ?? 'None', icon: '📍', color: 'var(--text-secondary)' },
            { label: 'Member Since', value: new Date(userProfile.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }), icon: '📅', color: 'var(--text-secondary)' },
          ].map(({ label, value, icon, color }) => (
            <div key={label} style={{
              background: 'var(--glass-bg)', border: '1px solid var(--glass-border)',
              borderRadius: '16px', padding: '12px 10px', textAlign: 'center',
            }}>
              <div style={{ fontSize: '18px', marginBottom: '4px', display: 'flex', justifyContent: 'center', color }}>{icon}</div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</div>
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '1px' }}>{label}</div>
            </div>
          ))}
        </div>

        {/* Menu Group 1: Profile */}
        <div className="glass-panel" style={{
          display: 'flex', flexDirection: 'column', padding: '8px 16px',
          gap: '4px', borderRadius: '24px', marginBottom: '16px'
        }}>
          <div onClick={() => { setInfoName(userProfile.full_name); setActiveSubView('personal_info'); }} style={{ ...menuItemStyle, borderBottom: '1px solid var(--glass-border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={iconWrapStyle}><User size={18} /></div>
              <span style={{ fontSize: '15px', fontWeight: 600 }}>Personal Information</span>
            </div>
            <ChevronRight size={18} color="var(--text-muted)" />
          </div>

          <div onClick={() => setActiveSubView('my_list')} style={menuItemStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={iconWrapStyle}><List size={18} /></div>
              <span style={{ fontSize: '15px', fontWeight: 600 }}>My List</span>
            </div>
            <ChevronRight size={18} color="var(--text-muted)" />
          </div>
        </div>

        {/* Menu Group 2: System */}
        <div className="glass-panel" style={{
          display: 'flex', flexDirection: 'column', padding: '8px 16px',
          gap: '4px', borderRadius: '24px', marginBottom: '16px'
        }}>
          <div style={{ ...menuItemStyle, borderBottom: '1px solid var(--glass-border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={iconWrapStyle}>{isDarkMode ? <Moon size={18} /> : <Sun size={18} />}</div>
              <div>
                <span style={{ fontSize: '15px', fontWeight: 600, display: 'block' }}>Dark Mode</span>
              </div>
            </div>
            <label className="switch">
              <input type="checkbox" checked={isDarkMode} onChange={onToggleTheme} />
              <span className="slider"></span>
            </label>
          </div>

          <div style={menuItemStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={iconWrapStyle}><Database size={18} /></div>
              <span style={{ fontSize: '15px', fontWeight: 600 }}>Database</span>
            </div>
            <div style={{
              fontSize: '11px', padding: '3px 8px', borderRadius: '10px',
              background: 'var(--status-success-bg)', color: 'var(--status-success)', fontWeight: 600,
            }}>
              Connected
            </div>
          </div>
        </div>

        {/* Log Out */}
        <button
          onClick={handleLogout}
          style={{
            width: '100%', padding: '14px', borderRadius: '16px',
            background: 'var(--status-danger-bg)',
            border: '1px solid rgba(234, 84, 85, 0.2)',
            color: 'var(--status-danger)',
            fontSize: '15px', fontWeight: 600,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: '8px', cursor: 'pointer', marginBottom: '10px'
          }}
        >
          <LogOut size={16} />
          <span>Log Out</span>
        </button>

        {/* App info */}
        <div style={{ textAlign: 'center', fontSize: '11px', color: 'var(--text-muted)', paddingTop: '4px' }}>
          HCC Kitchen Inventory v1.0 · Powered by Supabase
        </div>
      </div>
    </div>
  );
};
