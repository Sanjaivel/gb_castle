import { useEffect, useState } from 'react';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { AppState, Platform } from 'react-native';
import { supabase } from './supabase';

export function useBookingPush(userId: string | undefined, openBookings: () => void) {
  const [error, setError] = useState('');
  const supported = !!userId && Platform.OS !== 'web' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
  useEffect(() => {
    if (!supported || !projectId) return;
    // Expo Go cannot load the native remote notification module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const push = require('expo-notifications') as typeof import('expo-notifications');
    let active = true;
    let registering = false;
    let registered = false;
    async function register() {
      if (registering || !active) return;
      registering = true;
      try {
        if (Platform.OS === 'android') {
          await push.setNotificationChannelAsync('bookings', {
            name: 'Booking confirmations', importance: push.AndroidImportance.HIGH, sound: 'default'
          });
        }
        let permission = await push.getPermissionsAsync();
        if (permission.status === 'undetermined' && active) permission = await push.requestPermissionsAsync();
        if (!active) return;
        if (!permission.granted) {
          setError('Enable notifications in phone settings for booking alerts.');
          return;
        }
        setError('');
        if (registered) return;
        const token = await push.getExpoPushTokenAsync({ projectId });
        if (!active) return;
        const result = await supabase.rpc('register_booking_device', { p_token: token.data });
        if (result.error) throw result.error;
        registered = true;
      } catch {
        if (active) setError('Booking alerts could not connect. Reopen the app to retry.');
      } finally {
        registering = false;
      }
    }
    function respond(response: import('expo-notifications').NotificationResponse | null) {
      if (response?.notification.request.content.data?.type !== 'booking') return;
      push.clearLastNotificationResponse();
      openBookings();
    }
    const taps = push.addNotificationResponseReceivedListener(respond);
    respond(push.getLastNotificationResponse());
    const tokens = push.addPushTokenListener(() => {
      registered = false;
      void register();
    });
    const resume = AppState.addEventListener('change', state => {
      if (state === 'active') void register();
    });
    void register();
    return () => {
      active = false;
      taps.remove();
      tokens.remove();
      resume.remove();
    };
  }, [userId, openBookings, supported, projectId]);
  return supported && !projectId ? 'Booking alerts require an EAS project ID.' : error;
}
