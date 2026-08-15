import React, { useState, useEffect, useRef } from 'react';
import {
  Search, Crown, Shield, Star, Users2 as UsersIcon,
  X, Loader, UserCheck, RefreshCw, Camera, Trash2
} from 'lucide-react';
import {
  supabase, ROLE_COLORS, ROLE_LABELS, getInitials, deleteStorageFileByUrl
} from '../lib/supabase';
import type { Profile, Department, UserRole } from '../lib/supabase';
import { CustomDropdown } from './CustomDropdown';

interface UsersPageProps {
  userProfile: Profile;
  onUpdateProfile?: (updated: Profile) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const ROLE_ICONS: Record<UserRole, React.ReactNode> = {
  Karyakarta: <Crown size={13} />,
  Leader: <Shield size={13} />,
  Sevak: <Star size={13} />,
  Bhakto: <UsersIcon size={13} />,
};

export const UsersPage: React.FC<UsersPageProps> = ({ userProfile, onUpdateProfile, showToast }) => {
  const [users, setUsers] = useState<Profile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterRole, setFilterRole] = useState<string>('All');

  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [editRole, setEditRole] = useState<UserRole>('Bhakto');
  const [editDeptId, setEditDeptId] = useState<string | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [showRemoveDeptConfirm, setShowRemoveDeptConfirm] = useState(false);

  const [selectedRequestDeptId, setSelectedRequestDeptId] = useState('');
  const [requestSaving, setRequestSaving] = useState(false);

  const modalFileInputRef = useRef<HTMLInputElement>(null);
  const [modalUploading, setModalUploading] = useState(false);

  const isSuperAdmin = userProfile.role === 'Karyakarta';
  const isLeader = userProfile.role === 'Leader';
  const isAdmin = isSuperAdmin || isLeader;

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Fetch departments first so we can compute which depts the leader manages
      const deptsRes = await supabase.from('departments').select('*').order('name');
      const allDepts = (deptsRes.data ?? []) as Department[];
      if (deptsRes.data) setDepartments(allDepts);

      // Karyakarta sees all users; Leader sees their dept + pending requests to any dept they lead
      let usersQuery = supabase.from('profiles').select('*').order('created_at', { ascending: true });

      if (!isSuperAdmin) {
        // All dept IDs this leader is responsible for (via leader_id field)
        const ledDeptIds = allDepts
          .filter(d => d.leader_id === userProfile.id)
          .map(d => d.id);

        const ownDeptId = userProfile.department_id;
        const orParts = new Set<string>();

        // Always include own assigned department's members
        if (ownDeptId) orParts.add(`department_id.eq.${ownDeptId}`);

        // Include members and pending-requesters for each led department
        ledDeptIds.forEach(id => {
          orParts.add(`department_id.eq.${id}`);
          orParts.add(`pending_department_id.eq.${id}`);
        });

        // Also include pending requests to own dept even if not the formal leader
        if (ownDeptId) orParts.add(`pending_department_id.eq.${ownDeptId}`);

        if (orParts.size > 0) {
          usersQuery = usersQuery.or(Array.from(orParts).join(','));
        } else {
          // Completely unassigned, not leading any dept
          usersQuery = usersQuery.eq('id', userProfile.id);
        }
      }

      const usersRes = await usersQuery;
      if (usersRes.data) setUsers(usersRes.data as Profile[]);

      // DEBUG: remove after confirming
      // console.log('[UsersPage] fetchData debug:', {
      //   role: userProfile.role,
      //   myId: userProfile.id,
      //   myDeptId: userProfile.department_id,
      //   ledDeptIds: allDepts.filter(d => d.leader_id === userProfile.id).map(d => ({ id: d.id, name: d.name })),
      //   usersCount: usersRes.data?.length ?? 0,
      //   usersError: usersRes.error?.message,
      //   pendingUsersInResult: usersRes.data?.filter(u => u.pending_department_id).map(u => ({ name: u.full_name, pendingDeptId: u.pending_department_id })),
      // });
    } finally {
      setLoading(false);
    }
  };

  const openEditUser = (user: Profile) => {
    setEditingUser(user);
    setEditRole(user.role);
    setEditDeptId(user.department_id);
    setEditFullName(user.full_name || '');
    setEditAvatarUrl(user.avatar_url || null);
    setSaveError('');
  };

  // Editing permissions for selected user
  const isSelf = editingUser ? editingUser.id === userProfile.id : false;
  const isLeaderOfDept = editingUser ? (userProfile.role === 'Leader' && userProfile.department_id === editingUser.department_id) : false;

  const canEditDept = isSuperAdmin;
  const canEditRole = isSuperAdmin || (userProfile.role === 'Leader' && editingUser && (editingUser.role === 'Sevak' || editingUser.role === 'Bhakto'));
  const canEditProfile = isSuperAdmin || isSelf || isLeaderOfDept || canEditRole;

  const handleModalAvatarClick = () => {
    if (modalUploading) return;
    modalFileInputRef.current?.click();
  };

  const handleModalAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingUser) return;

    setModalUploading(true);
    try {
      const fileExt = file.name.split('.').pop() || 'png';
      const filePath = `avatars/${editingUser.id}_${Date.now()}.${fileExt}`;

      // Upload file to 'hcc-media' bucket
      const { error: uploadError } = await supabase.storage
        .from('hcc-media')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('hcc-media')
        .getPublicUrl(filePath);

      setEditAvatarUrl(publicUrl);
      showToast('Profile image uploaded successfully!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to upload profile picture.', 'error');
    } finally {
      setModalUploading(false);
    }
  };

  const handleRemoveModalAvatar = async () => {
    if (!editAvatarUrl || !editingUser) return;
    if (!window.confirm("Are you sure you want to remove this profile picture?")) return;

    setModalUploading(true);
    try {
      const oldUrl = editAvatarUrl;
      setEditAvatarUrl(null);
      await deleteStorageFileByUrl(oldUrl);
      showToast('Profile picture removed from preview. Click Save Changes to commit.', 'info');
    } catch (err: any) {
      showToast(err.message || 'Failed to remove profile picture.', 'error');
    } finally {
      setModalUploading(false);
    }
  };

  const handleSaveUser = async () => {
    if (!editingUser) return;
    setSaving(true);
    setSaveError('');
    try {
      const payload: Partial<Profile> = {};
      if (canEditRole) {
        payload.role = editRole;
      }
      if (canEditDept) {
        payload.department_id = editDeptId;
      }
      if (canEditProfile) {
        payload.full_name = editFullName.trim();
        payload.avatar_url = editAvatarUrl;
      }

      if (Object.keys(payload).length === 0) {
        showToast('No changes to save.', 'info');
        setEditingUser(null);
        return;
      }

      const { data, error } = await supabase
        .from('profiles')
        .update(payload)
        .eq('id', editingUser.id)
        .select();

      if (error) throw error;

      if (!data || data.length === 0) {
        throw new Error('Update blocked by database security policies. Please run Option 1 in the RLS_setup.sql script.');
      }

      setUsers(prev =>
        prev.map(u => u.id === editingUser.id ? { ...u, ...payload } : u)
      );

      // If updating self, notify App container to update globally
      if (isSelf && onUpdateProfile) {
        onUpdateProfile({ ...userProfile, ...payload });
      }

      showToast(`Profile for "${editFullName.trim()}" updated successfully!`, 'success');
      setEditingUser(null);
    } catch (err: any) {
      showToast(err.message || 'Failed to update user', 'error');
      setSaveError(err.message ?? 'Failed to update user.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveDept = async (userId: string) => {
    if (!isSuperAdmin) return;
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update({ department_id: null })
        .eq('id', userId)
        .select();

      if (error) throw error;

      if (!data || data.length === 0) {
        throw new Error('Action blocked by database security policies. Please run Option 1 in the RLS_setup.sql script.');
      }

      setUsers(prev => prev.map(u => u.id === userId ? { ...u, department_id: null } : u));
      showToast('Department unassigned successfully!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to remove department', 'error');
    }
  };

  const handleRequestDepartment = async (deptId: string) => {
    if (!deptId) return;
    setRequestSaving(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update({ pending_department_id: deptId })
        .eq('id', userProfile.id)
        .select();

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Failed to submit request');
      }

      if (onUpdateProfile) {
        onUpdateProfile({ ...userProfile, pending_department_id: deptId });
      }
      showToast('Request sent successfully!', 'success');
      fetchData();
    } catch (err: any) {
      showToast(err.message || 'Failed to request department', 'error');
    } finally {
      setRequestSaving(false);
    }
  };

  const handleCancelRequest = async () => {
    setRequestSaving(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update({ pending_department_id: null })
        .eq('id', userProfile.id)
        .select();

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Failed to cancel request');
      }

      if (onUpdateProfile) {
        onUpdateProfile({ ...userProfile, pending_department_id: null });
      }
      showToast('Request cancelled.', 'info');
      fetchData();
    } catch (err: any) {
      showToast(err.message || 'Failed to cancel request', 'error');
    } finally {
      setRequestSaving(false);
    }
  };

  const handleApproveRequest = async (requestUser: Profile) => {
    const deptId = requestUser.pending_department_id;
    if (!deptId) return;
    setSaving(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update({ department_id: deptId, pending_department_id: null })
        .eq('id', requestUser.id)
        .select();

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Failed to approve request');
      }

      showToast(`Approved ${requestUser.full_name}'s request!`, 'success');
      if (requestUser.id === userProfile.id && onUpdateProfile) {
        onUpdateProfile({ ...userProfile, department_id: deptId, pending_department_id: null });
      }
      fetchData();
    } catch (err: any) {
      showToast(err.message || 'Failed to approve request', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRejectRequest = async (requestUser: Profile) => {
    setSaving(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update({ pending_department_id: null })
        .eq('id', requestUser.id)
        .select();

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Failed to reject request');
      }

      showToast(`Rejected ${requestUser.full_name}'s request.`, 'info');
      if (requestUser.id === userProfile.id && onUpdateProfile) {
        onUpdateProfile({ ...userProfile, pending_department_id: null });
      }
      fetchData();
    } catch (err: any) {
      showToast(err.message || 'Failed to reject request', 'error');
    } finally {
      setSaving(false);
    }
  };

  const getDeptName = (deptId: string | null) => {
    if (!deptId) return 'Unassigned';
    const cleanId = deptId.startsWith('requested:') ? deptId.split(':')[1] : deptId;
    return departments.find(d => d.id === cleanId)?.name ?? 'Unknown';
  };

  const ROLES: UserRole[] = ['Karyakarta', 'Leader', 'Sevak', 'Bhakto'];
  const ROLE_PRIORITY: Record<UserRole, number> = {
    Karyakarta: 1,
    Leader: 2,
    Sevak: 3,
    Bhakto: 4,
  };

  // const filteredUsers = users.filter(u => {
  //   // Exclude users who only have a pending request (not yet approved)
  //   if (!u.department_id && u.pending_department_id) return false;
  //   const q = searchQuery.toLowerCase();
  //   const matchSearch = !q || u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
  //   const matchRole = filterRole === 'All' || u.role === filterRole;
  //   return matchSearch && matchRole;
  // });

  const filteredUsers = users
    .filter(u => {
      // Exclude users who only have a pending request (not yet approved)
      if (!u.department_id && u.pending_department_id) return false;
      const q = searchQuery.toLowerCase();
      const matchSearch = !q || u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
      const matchRole = filterRole === 'All' || u.role === filterRole;
      return matchSearch && matchRole;
    })
    .sort((a, b) => {
      // 1. Sort by Role Priority (Karyakarta -> Leader -> Sevak -> Bhakto)
      const roleDiff = ROLE_PRIORITY[a.role] - ROLE_PRIORITY[b.role];
      if (roleDiff !== 0) return roleDiff;

      // 2. Sort chronologically by account creation date (oldest first)
      const dateA = new Date(a.created_at || 0).getTime();
      const dateB = new Date(b.created_at || 0).getTime();
      return dateA - dateB; // Change to (dateB - dateA) for newest first
    });

  // Pending request state for the currently logged-in user
  const hasPendingRequest = !!userProfile.pending_department_id;
  const requestedDeptId = userProfile.pending_department_id ?? null;

  // Find departments that the logged-in user manages.
  // A Leader manages:
  //   1. Any dept where departments.leader_id === their user ID (explicit assignment)
  //   2. The dept they are personally assigned to (userProfile.department_id) — covers the common
  //      case where leader_id is not populated in the departments table.
  const myManagedDepts = isSuperAdmin
    ? departments
    : departments.filter(d =>
      d.leader_id === userProfile.id ||
      (isLeader && userProfile.department_id && d.id === userProfile.department_id)
    );

  // A Leader who leads a dept (via leader_id OR dept assignment) should NOT see "unassigned" screen
  const isLeaderOfAnyDept = isLeader && myManagedDepts.length > 0;
  const isUnassigned = !userProfile.department_id && !userProfile.pending_department_id && userProfile.role !== 'Karyakarta' && !isLeaderOfAnyDept;

  // Find all profiles with a pending request to any department managed by this user
  const pendingRequests = users.filter(u => {
    if (!u.pending_department_id) return false;
    return myManagedDepts.some(d => d.id === u.pending_department_id);
  });

  const deptTitle = !isSuperAdmin && !hasPendingRequest
    ? (userProfile.department_id
      ? getDeptName(userProfile.department_id)
      : myManagedDepts[0]?.name ?? null)
    : null;

  return (
    <div className="app-view-container" style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', paddingBottom: '90px' }}>

      {/* Header */}
      <div style={{
        textAlign: 'center', margin: '20px 0 16px 0',
        position: 'relative',
      }}>
        <h2 style={{ fontSize: '22px', fontWeight: 800 }}>
          {isUnassigned || hasPendingRequest ? 'Department Access' : isSuperAdmin ? 'All Members' : `${deptTitle || 'My'} Team`}
        </h2>
        {deptTitle && !isSuperAdmin && (
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
            Your department's team
          </p>
        )}
        <button
          onClick={fetchData}
          style={{ position: 'absolute', right: '20px', top: '0', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {isUnassigned || hasPendingRequest ? (
        <div style={{ flex: 1, padding: '0 20px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
          <div className="glass-panel" style={{ padding: '24px', borderRadius: '24px', width: '100%', maxWidth: '380px', border: '1px solid var(--glass-border)', textAlign: 'center', boxShadow: 'var(--glass-shadow)', background: 'var(--glass-bg)' }}>

            {hasPendingRequest ? (
              <>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>⏳</div>
                <h3 style={{ fontSize: '18px', fontWeight: 800, marginBottom: '12px', color: 'var(--text-primary)' }}>Request Pending</h3>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: '1.5', marginBottom: '24px' }}>
                  You have requested to join the <strong>{departments.find(d => d.id === requestedDeptId)?.name || 'Unknown'}</strong> department. Please wait for the department leader to review and approve your request.
                </p>
                <button
                  onClick={handleCancelRequest}
                  disabled={requestSaving}
                  className="btn-primary"
                  style={{ width: '100%', background: 'var(--status-danger)', border: 'none', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                >
                  {requestSaving ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : 'Cancel Request'}
                </button>
              </>
            ) : (
              <>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>🏢</div>
                <h3 style={{ fontSize: '18px', fontWeight: 800, marginBottom: '12px', color: 'var(--text-primary)' }}>Join a Department</h3>
                <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: '1.5', marginBottom: '24px' }}>
                  You are not assigned to any department. Please select a department to request access from the department leader:
                </p>

                <div style={{ marginBottom: '20px', textAlign: 'left' }}>
                  <CustomDropdown
                    options={departments.map(d => ({ value: d.id, label: d.name }))}
                    value={selectedRequestDeptId}
                    onChange={setSelectedRequestDeptId}
                    placeholder="Select a department"
                  />
                </div>

                <button
                  onClick={() => handleRequestDepartment(selectedRequestDeptId)}
                  disabled={requestSaving || !selectedRequestDeptId}
                  className="btn-primary"
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                >
                  {requestSaving ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : 'Request to Join'}
                </button>
              </>
            )}

          </div>
        </div>
      ) : (
        <>
          {/* Pending requests block for Leaders/Karyakartas */}
          {isAdmin && pendingRequests.length > 0 && (
            <div style={{ padding: '0 20px', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                🔔 Access Requests
                <span style={{ fontSize: '11px', background: 'var(--primary-gradient)', color: 'var(--accent-text)', padding: '2px 7px', borderRadius: '12px', fontWeight: 700 }}>
                  {pendingRequests.length}
                </span>
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {pendingRequests.map(reqUser => {
                  const reqDeptId = reqUser.pending_department_id;
                  const reqDeptName = departments.find(d => d.id === reqDeptId)?.name || 'Unknown';
                  return (
                    <div
                      key={reqUser.id}
                      className="glass-panel"
                      style={{
                        padding: '12px 14px',
                        borderRadius: '16px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                        border: '1px solid rgba(233, 159, 22, 0.3)',
                        background: 'rgba(233, 159, 22, 0.04)',
                        boxShadow: 'var(--glass-shadow)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                        <div style={{
                          width: '36px', height: '36px', borderRadius: '50%',
                          background: ROLE_COLORS[reqUser.role].gradient,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: '14px', fontWeight: 700, color: 'white',
                          flexShrink: 0
                        }}>
                          {getInitials(reqUser.full_name)}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {reqUser.full_name}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                            wants to join <strong style={{ color: 'var(--primary-accent)' }}>{reqDeptName}</strong>
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                        <button
                          onClick={() => handleApproveRequest(reqUser)}
                          disabled={saving}
                          style={{
                            background: 'var(--status-success)',
                            border: 'none',
                            color: 'white',
                            padding: '6px 12px',
                            borderRadius: '10px',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            boxShadow: '0 2px 6px rgba(40, 199, 111, 0.2)'
                          }}
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleRejectRequest(reqUser)}
                          disabled={saving}
                          style={{
                            background: 'var(--status-danger)',
                            border: 'none',
                            color: 'white',
                            padding: '6px 12px',
                            borderRadius: '10px',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            boxShadow: '0 2px 6px rgba(234, 84, 85, 0.2)'
                          }}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Search */}
          <div style={{ padding: '0 20px', marginBottom: '12px' }}>
            <div className="glass-card-inset" style={{ display: 'flex', alignItems: 'center', padding: '0 16px', height: '52px' }}>
              <Search size={18} color="var(--text-muted)" style={{ marginRight: '10px' }} />
              <input
                type="text"
                placeholder="Search by name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ background: 'none', border: 'none', outline: 'none', width: '100%', fontSize: '14px', color: 'var(--text-primary)' }}
              />
            </div>
          </div>

          {/* Role Filter — only for admins */}
          {isAdmin && (
            <div style={{ padding: '0 20px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {['All', ...ROLES].map(r => {
                  const color = r !== 'All' ? ROLE_COLORS[r as UserRole] : null;
                  const isActive = filterRole === r;
                  return (
                    <button
                      key={r}
                      onClick={() => setFilterRole(r)}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '20px',
                        border: isActive ? 'none' : '1px solid var(--glass-border)',
                        background: isActive
                          ? (color ? color.gradient : 'var(--primary-gradient)')
                          : 'var(--glass-bg)',
                        color: isActive ? 'white' : 'var(--text-secondary)',
                        fontSize: '12px',
                        fontWeight: 400,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        transition: 'all 0.15s ease',
                        boxShadow: isActive ? (color ? `0 2px 10px ${color.solid}40` : 'var(--accent-glow)') : 'none',
                      }}
                    >
                      {r !== 'All' && ROLE_ICONS[r as UserRole]}
                      {r === 'All' ? 'All Roles' : ROLE_LABELS[r as UserRole]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Count */}
          <div style={{ padding: '0 20px 8px', fontSize: '12px', color: 'var(--text-muted)', fontWeight: 500 }}>
            {filteredUsers.length} member{filteredUsers.length !== 1 ? 's' : ''}
          </div>

          {/* User List */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '0 20px 20px' }}>
            {loading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
                <Loader size={24} style={{ animation: 'spin 1s linear infinite', color: 'var(--primary-accent)' }} />
              </div>
            ) : filteredUsers.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                <div style={{ fontSize: '40px', marginBottom: '12px' }}>👥</div>
                <div style={{ fontSize: '15px', fontWeight: 600 }}>No members found</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {filteredUsers.map((user) => {
                  const roleColor = ROLE_COLORS[user.role];
                  const isCurrentUser = user.id === userProfile.id;

                  return (
                    <div
                      key={user.id}
                      className="glass-panel"
                      style={{
                        padding: '16px',
                        borderRadius: '20px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '14px',
                        border: isCurrentUser ? `1.5px solid ${roleColor.solid}66` : '1px solid var(--glass-border)',
                        position: 'relative',
                        cursor: 'pointer',
                        transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                      }}
                      onClick={() => openEditUser(user)}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = 'translateY(-2px)';
                        e.currentTarget.style.boxShadow = '0 8px 20px rgba(0,0,0,0.08)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = 'translateY(0)';
                        e.currentTarget.style.boxShadow = 'var(--glass-shadow)';
                      }}
                    >
                      {/* Avatar */}
                      <div style={{
                        width: '48px', height: '48px', borderRadius: '50%',
                        background: roleColor.gradient,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '18px', fontWeight: 700, color: 'white',
                        flexShrink: 0,
                        boxShadow: `0 2px 8px ${roleColor.solid}40`,
                        overflow: 'hidden',
                      }}>
                        {user.avatar_url ? (
                          <img src={user.avatar_url} alt={user.full_name} style={{ width: '100%', height: '100%', objectFit: 'cover', padding: '4px' }} />
                        ) : (
                          getInitials(user.full_name)
                        )}
                      </div>

                      {/* Info */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {user.full_name}
                          </span>
                          {isCurrentUser && (
                            <span style={{
                              fontSize: '10px', padding: '2px 7px', borderRadius: '20px',
                              background: 'var(--status-success-bg)', color: 'var(--status-success)', fontWeight: 600
                            }}>You</span>
                          )}
                        </div>
                        {/* <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {user.email}
                        </div> */}
                        <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                          📍 {getDeptName(user.department_id)}
                        </div>
                      </div>

                      {/* Role Badge */}
                      <div style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px', flexShrink: 0,
                      }}>
                        <div style={{
                          display: 'flex', alignItems: 'center', gap: '4px',
                          padding: '4px 10px', borderRadius: '20px',
                          background: roleColor.bg, color: roleColor.solid,
                          fontSize: '11px', fontWeight: 700,
                          border: `1px solid ${roleColor.solid}33`,
                        }}>
                          {ROLE_ICONS[user.role]}
                          {ROLE_LABELS[user.role]}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* Edit User / Profile Details Modal */}
      {editingUser && (
        <div
          className="bottom-drawer-overlay"
          onClick={() => !saving && !modalUploading && setEditingUser(null)}
        >
          <div className="bottom-drawer" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', width: '100%' }}>
                {/* Large Avatar in Modal */}
                <div
                  onClick={canEditProfile ? handleModalAvatarClick : undefined}
                  style={{
                    position: 'relative',
                    width: '64px', height: '64px', borderRadius: '50%',
                    background: ROLE_COLORS[editingUser.role].gradient,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '24px', fontWeight: 700, color: 'white',
                    boxShadow: `0 4px 12px ${ROLE_COLORS[editingUser.role].solid}44`,
                    cursor: canEditProfile && !modalUploading ? 'pointer' : 'default',
                    overflow: 'hidden',
                    flexShrink: 0,
                  }}
                  onMouseEnter={(e) => {
                    if (canEditProfile) {
                      const overlay = e.currentTarget.querySelector('.modal-avatar-overlay') as HTMLElement;
                      if (overlay) overlay.style.opacity = '1';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (canEditProfile) {
                      const overlay = e.currentTarget.querySelector('.modal-avatar-overlay') as HTMLElement;
                      if (overlay) overlay.style.opacity = '0';
                    }
                  }}
                >
                  {editAvatarUrl ? (
                    <img src={editAvatarUrl} alt={editFullName} style={{ width: '100%', height: '100%', objectFit: 'cover', padding: '4px' }} />
                  ) : (
                    getInitials(editFullName)
                  )}

                  {canEditProfile && (
                    <input
                      type="file"
                      ref={modalFileInputRef}
                      onChange={handleModalAvatarChange}
                      accept="image/*"
                      style={{ display: 'none' }}
                      disabled={modalUploading}
                    />
                  )}

                  {canEditProfile && (
                    <div
                      className="modal-avatar-overlay"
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
                      {modalUploading ? (
                        <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} />
                      ) : (
                        <Camera size={18} />
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <div style={{ fontSize: '18px', fontWeight: 800 }}>{editFullName || editingUser.full_name}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{editingUser.email}</div>
                  {editAvatarUrl && canEditProfile && (
                    <button
                      onClick={handleRemoveModalAvatar}
                      disabled={modalUploading}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--status-danger)',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        marginTop: '6px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        transition: 'background 0.2s',
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(234, 84, 85, 0.08)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                    >
                      <Trash2 size={12} />
                      <span>Remove Photo</span>
                    </button>
                  )}
                </div>
              </div>
              <button
                onClick={() => !saving && !modalUploading && setEditingUser(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', flexShrink: 0 }}
              >
                <X size={20} />
              </button>
            </div>

            {saveError && (
              <div style={{
                background: 'var(--status-danger-bg)', color: 'var(--status-danger)',
                padding: '10px 14px', borderRadius: '10px',
                fontSize: '13px', marginBottom: '16px',
                border: '1px solid rgba(234,84,85,0.2)'
              }}>
                {saveError}
              </div>
            )}

            {/* Name edit field */}
            <div className="glass-input-group">
              <label className="glass-input-label">Full Name</label>
              {canEditProfile ? (
                <input
                  type="text"
                  className="glass-input"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  placeholder="Full Name"
                  disabled={saving || modalUploading}
                />
              ) : (
                <div style={{
                  background: 'var(--input-bg)',
                  border: '1px solid var(--input-border)',
                  borderRadius: '14px',
                  padding: '14px 16px',
                  fontSize: '15px',
                  color: 'var(--text-secondary)',
                }}>
                  {editFullName}
                </div>
              )}
            </div>

            {/* Role selection */}
            {canEditRole ? (
              <div className="glass-input-group">
                <label className="glass-input-label">Role</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '6px' }}>
                  {(isSuperAdmin ? ROLES : (['Sevak', 'Bhakto'] as UserRole[])).map(r => {
                    const color = ROLE_COLORS[r];
                    const isSelected = editRole === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setEditRole(r)}
                        style={{
                          padding: '8px 14px', borderRadius: '12px',
                          border: isSelected ? `2px solid ${color.solid}` : '1px solid var(--glass-border)',
                          background: isSelected ? color.bg : 'var(--input-bg)',
                          color: isSelected ? color.solid : 'var(--text-secondary)',
                          fontSize: '13px', fontWeight: 700, cursor: 'pointer',
                          display: 'flex', alignItems: 'center', gap: '6px',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        {ROLE_ICONS[r]}
                        {ROLE_LABELS[r]}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="glass-input-group">
                <label className="glass-input-label">Role</label>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '5px',
                  padding: '6px 14px', borderRadius: '20px',
                  background: ROLE_COLORS[editingUser.role].bg, color: ROLE_COLORS[editingUser.role].solid,
                  fontSize: '13px', fontWeight: 700,
                  width: 'fit-content',
                  border: `1px solid ${ROLE_COLORS[editingUser.role].solid}33`,
                }}>
                  {ROLE_ICONS[editingUser.role]}
                  {ROLE_LABELS[editingUser.role]}
                </div>
              </div>
            )}

            {/* Department selection */}
            <div className="glass-input-group">
              <label className="glass-input-label">Department</label>
              {canEditDept ? (
                <CustomDropdown
                  options={[
                    { value: '', label: '— Unassigned —' },
                    ...departments.map(d => ({ value: d.id, label: d.name }))
                  ]}
                  value={editDeptId ?? ''}
                  onChange={(val) => setEditDeptId(val || null)}
                  disabled={saving || modalUploading}
                  placeholder="Select Department"
                />
              ) : (
                <div style={{
                  background: 'var(--input-bg)',
                  border: '1px solid var(--input-border)',
                  borderRadius: '14px',
                  padding: '14px 16px',
                  fontSize: '15px',
                  color: 'var(--text-secondary)',
                }}>
                  📍 {getDeptName(editDeptId)}
                </div>
              )}
            </div>

            {/* Actions */}
            {canEditProfile ? (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '20px' }}>
                <button
                  type="button"
                  onClick={() => {
                    if (editingUser.department_id) {
                      setShowRemoveDeptConfirm(true);
                    }
                  }}
                  disabled={!editingUser.department_id || !isSuperAdmin || saving || modalUploading}
                  style={{
                    background: (editingUser.department_id && isSuperAdmin) ? 'var(--status-danger-bg)' : 'var(--glass-bg)',
                    border: '1px solid rgba(234, 84, 85, 0.2)',
                    color: (editingUser.department_id && isSuperAdmin) ? 'var(--status-danger)' : 'var(--text-muted)',
                    borderRadius: '16px',
                    padding: '14px',
                    fontWeight: 600, fontSize: '14px',
                    cursor: (editingUser.department_id && isSuperAdmin) && !saving && !modalUploading ? 'pointer' : 'not-allowed',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                    opacity: saving || modalUploading || !isSuperAdmin ? 0.6 : 1,
                  }}
                >
                  <X size={14} />
                  <span>Remove Dept</span>
                </button>

                <button
                  type="button"
                  className="btn-primary"
                  style={{ marginTop: 0 }}
                  onClick={handleSaveUser}
                  disabled={saving || modalUploading}
                >
                  {saving ? (
                    <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} />
                  ) : (
                    <>
                      <UserCheck size={16} />
                      <span>Save</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn-primary"
                style={{ width: '100%', marginTop: '20px' }}
                onClick={() => setEditingUser(null)}
              >
                Close
              </button>
            )}
          </div>
        </div>
      )}

      {/* Remove Department Confirmation Modal */}
      {showRemoveDeptConfirm && editingUser && (
        <div
          className="bottom-drawer-overlay"
          style={{ zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}
          onClick={() => setShowRemoveDeptConfirm(false)}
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
              Unassign Department?
            </h3>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.4', marginBottom: '24px' }}>
              Are you sure you want to remove <strong>"{editingUser.full_name}"</strong> from their assigned department?
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setShowRemoveDeptConfirm(false)}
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
                    await handleRemoveDept(editingUser.id);
                    setShowRemoveDeptConfirm(false);
                    setEditingUser(null);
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
                  'Remove'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
