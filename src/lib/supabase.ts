import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

// ─── Database Types ───────────────────────────────────────────────────────────

export type UserRole = 'Karyakarta' | 'Leader' | 'Sevak' | 'Bhakto';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  department_id: string | null;
  pending_department_id: string | null;
  created_at: string;
  avatar_url: string | null;
}

export interface Department {
  id: string;
  name: string;
  description: string;
  leader_id: string | null;
  created_at: string;
}

export interface KitchenCategory {
  id: string;
  name: string;
  created_at: string;
  description: string | null;
  icon: string | null;
  color: string | null;
}

export interface KitchenShelf {
  id: string;
  name: string;
  created_at: string;
}

export interface KitchenInventoryItem {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  price: number;
  image_url: string | null;
  status: 'In Stock' | 'Low Stock' | 'Out of Stock';
  description: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  category_id: string | null;
  shelf_id: string | null;
}

export interface KitchenInventoryLog {
  id: string;
  item_id: string;
  action_type: 'add' | 'remove' | 'update' | 'scan_add' | 'manual_adjust';
  quantity_change: number;
  previous_quantity: number;
  new_quantity: number;
  comment: string | null;
  user_id: string | null;
  created_at: string;
}

export interface Event {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  flyer_url: string;
  comments: string;
  created_by: string;
  created_at: string;
}

// ─── Role Helpers ─────────────────────────────────────────────────────────────

export const ROLE_LABELS: Record<UserRole, string> = {
  Karyakarta: 'Super Admin',
  Leader: 'Leader',
  Sevak: 'Sevak',
  Bhakto: 'Bhakto',
};

export const ROLE_COLORS: Record<UserRole, { gradient: string; solid: string; bg: string; text: string }> = {
  Karyakarta: {
    gradient: 'linear-gradient(135deg, #f59e0b, #f97316)',
    solid: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.12)',
    text: '#92400e',
  },
  Leader: {
    gradient: 'linear-gradient(135deg, #7c3aed, #a855f7)',
    solid: '#7c3aed',
    bg: 'rgba(124, 58, 237, 0.12)',
    text: '#4c1d95',
  },
  Sevak: {
    gradient: 'linear-gradient(135deg, #0891b2, #06b6d4)',
    solid: '#0891b2',
    bg: 'rgba(8, 145, 178, 0.12)',
    text: '#164e63',
  },
  Bhakto: {
    gradient: 'linear-gradient(135deg, #059669, #10b981)',
    solid: '#059669',
    bg: 'rgba(5, 150, 105, 0.12)',
    text: '#064e3b',
  },
};

// ─── Permission Helpers ───────────────────────────────────────────────────────

export const canManageInventory = (role: UserRole) =>
  role === 'Karyakarta' || role === 'Leader' || role === 'Sevak';

export const canManageUsers = (role: UserRole) => role === 'Karyakarta';

export const canManageRoles = (role: UserRole) => role === 'Karyakarta';

export const isViewOnly = (role: UserRole) => role === 'Bhakto';

// ─── Status Calculator ────────────────────────────────────────────────────────

export const getItemStatus = (qty: number, minQty = 5): KitchenInventoryItem['status'] => {
  if (qty === 0) return 'Out of Stock';
  if (qty <= minQty) return 'Low Stock';
  return 'In Stock';
};

// ─── Initials Fallback Helper ─────────────────────────────────────────────────

export const getInitials = (name: string): string => {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    const first = parts[0].charAt(0);
    const second = parts[parts.length - 1].charAt(0);
    return (first + second).toUpperCase();
  }
  const part = parts[0];
  if (part.length >= 2) {
    return part.substring(0, 2).toUpperCase();
  }
  return part.toUpperCase();
};

