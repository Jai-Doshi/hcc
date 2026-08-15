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
  department_ids?: string[];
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

// ─── Amazon Returns & Notifications Types ─────────────────────────────────────

export interface AmazonReturn {
  id: string;
  event_id: string;
  user_id: string; // Bhakto ID
  product_name: string;
  description: string;
  ordered_date?: string;
  expected_delivery_date?: string;
  last_date_of_return?: string;
  status:
  | 'Assigned'
  | 'Ordered'
  | 'Delivered'
  | 'Event Ended'
  | 'Arrived Back'
  | 'Return Label'
  | 'Label Generated'
  | 'Returned Processing'
  | 'Payment Received'
  | 'Payment not received'
  | 'Return Declined'
  | 'Label Pending';
  delivery_location?: string;
  amount?: number;
  return_label_url?: string;
  tracking_details?: string;
  decline_reason?: string;
  payment_confirmed_at?: string;
  created_at: string;
  // Join properties
  user_name?: string;
  event_title?: string;
  event_end_date?: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  message: string;
  type: 'info' | 'success' | 'warning';
  read: boolean;
  created_at: string;
}

export const formatDate = (dateInput: string | Date | undefined | null): string => {
  if (!dateInput) return 'N/A';
  try {
    let date: Date;
    if (typeof dateInput === 'string') {
      if (dateInput.match(/^\d{4}-\d{2}-\d{2}$/)) {
        const [year, month, day] = dateInput.split('-').map(Number);
        date = new Date(year, month - 1, day);
      } else {
        date = new Date(dateInput);
      }
    } else {
      date = dateInput;
    }

    if (isNaN(date.getTime())) return 'N/A';

    const day = String(date.getDate()).padStart(2, '0');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[date.getMonth()];
    const year = date.getFullYear();

    return `${day} ${month}, ${year}`;
  } catch (e) {
    return 'N/A';
  }
};

// ─── dbService Unified API Layer for Amazon Returns ───────────────────────────

export const dbService = {
  async getCurrentUser(): Promise<Profile | null> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single();
    return data;
  },

  async getProfiles(): Promise<Profile[]> {
    const { data } = await supabase.from('profiles').select('*').order('full_name');
    return data || [];
  },

  async getDepartments(): Promise<Department[]> {
    const { data } = await supabase.from('departments').select('*').order('name');
    return data || [];
  },

  async createDepartment(name: string, description: string): Promise<Department> {
    const { data, error } = await supabase.from('departments').insert({ name, description }).select().single();
    if (error) throw error;
    return data as Department;
  },

  async updateDepartment(id: string, name: string, description: string, leaderId?: string): Promise<Department> {
    const { data, error } = await supabase.from('departments').update({ name, description, leader_id: leaderId || null }).eq('id', id).select().single();
    if (error) throw error;
    if (leaderId) {
      await supabase.from('profiles').update({ department_id: id }).eq('id', leaderId);
    }
    return data as Department;
  },

  async deleteDepartment(id: string): Promise<void> {
    await supabase.from('profiles').update({ role: 'Bhakto' }).eq('department_id', id);
    const { error } = await supabase.from('departments').delete().eq('id', id);
    if (error) throw error;
  },

  async getEvents(): Promise<Event[]> {
    const { data, error } = await supabase.from('events').select('*, event_departments(department_id)');
    if (error) throw error;
    return (data || []).map((e: any) => ({
      ...e,
      department_ids: e.event_departments?.map((ed: any) => ed.department_id) || []
    }));
  },

  async createEvent(title: string, startDate: string, endDate: string, flyerUrl: string, comments: string, departmentIds: string[]): Promise<Event> {
    const user = await this.getCurrentUser();
    const { data, error } = await supabase.from('events').insert({
      title,
      start_date: startDate,
      end_date: endDate,
      flyer_url: flyerUrl,
      comments,
      created_by: user?.id
    }).select().single();
    if (error) throw error;

    if (departmentIds.length > 0) {
      const eventDepts = departmentIds.map(depId => ({ event_id: data.id, department_id: depId }));
      const { error: junctionError } = await supabase.from('event_departments').insert(eventDepts);
      if (junctionError) console.error('Error linking departments to event', junctionError);
    }
    return { ...data, department_ids: departmentIds };
  },

  async updateEvent(id: string, title: string, startDate: string, endDate: string, flyerUrl: string, comments: string, departmentIds: string[]): Promise<Event> {
    const { data, error } = await supabase.from('events').update({
      title,
      start_date: startDate,
      end_date: endDate,
      flyer_url: flyerUrl,
      comments
    }).eq('id', id).select().single();
    if (error) throw error;

    await supabase.from('event_departments').delete().eq('event_id', id);
    if (departmentIds.length > 0) {
      const eventDepts = departmentIds.map(depId => ({ event_id: id, department_id: depId }));
      await supabase.from('event_departments').insert(eventDepts);
    }
    return { ...data, department_ids: departmentIds };
  },

  async deleteEvent(id: string): Promise<void> {
    const { error } = await supabase.from('events').delete().eq('id', id);
    if (error) throw error;
  },

  async getAmazonReturns(eventId?: string): Promise<AmazonReturn[]> {
    let query = supabase.from('amazon_returns').select(`
      *,
      profiles:user_id(full_name),
      events:event_id(title, end_date)
    `);
    if (eventId) {
      query = query.eq('event_id', eventId);
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map((r: any) => ({
      ...r,
      user_name: r.profiles?.full_name || 'Unknown Bhakto',
      event_title: r.events?.title || 'Unknown Event',
      event_end_date: r.events?.end_date || ''
    }));
  },

  async createAmazonReturn(
    productName: string,
    description: string,
    orderedDate: string,
    expectedDeliveryDate: string,
    lastDateOfReturn: string,
    deliveryLocation: string,
    eventId: string,
    userId?: string,
    amount?: number,
    returnLabelUrl?: string
  ): Promise<AmazonReturn> {
    const user = await this.getCurrentUser();
    if (!user) throw new Error('Unauthorized');
    const targetUserId = userId || user.id;

    const { data, error } = await supabase.from('amazon_returns').insert({
      event_id: eventId,
      user_id: targetUserId,
      product_name: productName,
      description,
      ordered_date: orderedDate || null,
      expected_delivery_date: expectedDeliveryDate || null,
      last_date_of_return: lastDateOfReturn || null,
      delivery_location: deliveryLocation,
      amount: amount || null,
      status: 'Assigned',
      return_label_url: returnLabelUrl || null
    }).select().single();
    if (error) throw error;
    return data as AmazonReturn;
  },

  async updateAmazonReturn(id: string, updates: Partial<AmazonReturn>): Promise<AmazonReturn> {
    const { data, error } = await supabase.from('amazon_returns').update(updates).eq('id', id).select().single();
    if (error) throw error;

    if (updates.status === 'Arrived Back') {
      const item = await supabase.from('amazon_returns').select('user_id, product_name').eq('id', id).single();
      if (item.data) {
        await this.createNotification(
          item.data.user_id,
          `Sevak marked "${item.data.product_name}" as Arrived Back. ACTION REQUIRED: Please upload the return label.`,
          'warning'
        );
      }
    }
    return data as AmazonReturn;
  },

  async deleteAmazonReturn(id: string): Promise<void> {
    const { error } = await supabase.from('amazon_returns').delete().eq('id', id);
    if (error) throw error;
  },

  async updateUserDepartment(userId: string, departmentId: string | null): Promise<void> {
    const { error } = await supabase.from('profiles').update({ department_id: departmentId }).eq('id', userId);
    if (error) throw error;
  },

  async getNotifications(): Promise<AppNotification[]> {
    const user = await this.getCurrentUser();
    if (!user) return [];

    try {
      const { data } = await supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      return data || [];
    } catch (e) {
      console.warn('Notifications query failed. Realtime local notification simulation fallback.');
      return [];
    }
  },

  async createNotification(userId: string, message: string, type: AppNotification['type']): Promise<AppNotification> {
    try {
      const { data } = await supabase.from('notifications').insert({
        user_id: userId,
        message,
        type,
        read: false
      }).select().single();
      if (data) return data as AppNotification;
    } catch (e) {
      console.warn('Notifications table not found in Supabase. Returning simulated notification.', e);
    }
    return {
      id: 'n_' + Math.random().toString(36).substr(2, 9),
      user_id: userId,
      message,
      type,
      read: false,
      created_at: new Date().toISOString()
    };
  },

  async markNotificationRead(id: string): Promise<void> {
    try {
      await supabase.from('notifications').update({ read: true }).eq('id', id);
    } catch (e) {
      console.warn(e);
    }
  },

  async triggerCronDateEndedCheck(): Promise<number> {
    const todayStr = new Date().toISOString().split('T')[0];

    const allEvents = await this.getEvents();
    const endedEvents = allEvents.filter(e => e.end_date < todayStr);
    const endedEventIds = endedEvents.map(e => e.id);

    if (endedEventIds.length === 0) return 0;

    const { data, error } = await supabase
      .from('amazon_returns')
      .update({ status: 'Event Ended' })
      .in('event_id', endedEventIds)
      .in('status', ['Assigned', 'Ordered', 'Delivered'])
      .select();
    if (error) console.error(error);
    return data ? data.length : 0;
  }
};

export const deleteStorageFileByUrl = async (url: string | null): Promise<void> => {
  if (!url) return;
  try {
    const parts = url.split('/hcc-media/');
    if (parts.length > 1) {
      const filePath = decodeURIComponent(parts[1]);
      const { error } = await supabase.storage.from('hcc-media').remove([filePath]);
      if (error) console.error('Error removing file from storage:', error);
    }
  } catch (e) {
    console.error('Failed to delete file from storage:', e);
  }
};


