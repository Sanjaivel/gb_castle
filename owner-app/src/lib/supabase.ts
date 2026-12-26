import 'react-native-url-polyfill/auto';

import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';

const secureStorage = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key)
};

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

export const hasSupabaseConfig = Boolean(
  supabaseUrl.startsWith('https://') &&
  supabasePublishableKey.startsWith('sb_publishable_')
);

export const supabase = createClient(
  supabaseUrl || 'https://missing-config.supabase.co',
  supabasePublishableKey || 'missing-publishable-key',
  {
    auth: {
      storage: secureStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false
    }
  }
);

export type StaffRole = 'owner' | 'staff' | 'legacy';

export async function getAppAccess(): Promise<StaffRole | 'denied'> {
  const { data, error } = await supabase.rpc('app_access');
  // Existing installations can still use their original staff accounts during rollout.
  if (error?.code === 'PGRST202') {
    const legacy = await supabase.rpc('is_property_owner');
    if (legacy.error) throw legacy.error;
    return legacy.data === true ? 'legacy' : 'denied';
  }
  if (error) throw error;
  return data === 'owner' || data === 'staff' ? data : 'denied';
}

const staffSuffix = '@staff.gbcastle.invalid';

export function loginIdentifier(value: string) {
  const name = value.trim().toLowerCase();
  return name.includes('@') ? name : name + staffSuffix;
}

export function displayLogin(email: string) {
  return email.endsWith(staffSuffix) ? email.slice(0, -staffSuffix.length) : email;
}
