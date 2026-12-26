import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, useReducedMotion } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';
import { ActionButton, IconButton } from './src/components';
import { loadManagementData, untilPropertyMidnight } from './src/lib/data';
import { getAppAccess, hasSupabaseConfig, supabase, type StaffRole } from './src/lib/supabase';
import { BookingsScreen } from './src/screens/BookingsScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { UsersScreen } from './src/screens/UsersScreen';
import { OverviewScreen } from './src/screens/OverviewScreen';
import { RoomsScreen } from './src/screens/RoomsScreen';
import { TabTrack } from './src/TabTrack';
import { Brand } from './src/Brand';
import { Text, TypographyProvider } from './src/Typography';
import { colors, space } from './src/theme';
import type { ManagementData } from './src/types';

type Tab = 'overview' | 'bookings' | 'rooms' | 'users';
type Access = 'loading' | 'signedOut' | 'checking' | 'allowed' | 'unavailable';

async function readWithTimeout<T>(request: PromiseLike<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Request timed out')), 15000);
  });
  try {
    return await Promise.race([request, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

const tabs: { id: Tab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'overview', label: 'Overview', icon: 'grid-outline' },
  { id: 'bookings', label: 'Bookings', icon: 'calendar-outline' },
  { id: 'rooms', label: 'Rooms', icon: 'bed-outline' },
  { id: 'users', label: 'Users', icon: 'people-outline' }
];

const contentFade = FadeIn.duration(140).easing(Easing.bezier(0.23, 1, 0.32, 1)).withInitialValues({ opacity: 0.78 });

export default function App() {
  const reduceMotion = useReducedMotion();
  const [session, setSession] = useState<Session | null | undefined>(hasSupabaseConfig ? undefined : null);
  const [access, setAccess] = useState<Access>(hasSupabaseConfig ? 'loading' : 'signedOut');
  const [accessMessage, setAccessMessage] = useState(hasSupabaseConfig ? '' : 'The Supabase project settings are missing from owner-app/.env.local.');
  const [attempt, setAttempt] = useState(0);
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [managementData, setManagementData] = useState<ManagementData | null>(null);
  const [role, setRole] = useState<StaffRole>('legacy');
  const [usersRefresh, setUsersRefresh] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const refreshVersion = useRef(0);
  const [dataError, setDataError] = useState('');

  useEffect(() => {
    if (!hasSupabaseConfig) return;
    let mounted = true;
    let receivedSession = false;
    let userId: string | undefined;
    function receive(nextSession: Session | null) {
      if (!mounted) return;
      const nextId = nextSession?.user.id;
      setSession(nextSession);
      if (receivedSession && nextId === userId) return;
      receivedSession = true;
      userId = nextId;
      refreshVersion.current++;
      setManagementData(null);
      setActiveTab('overview');
      setAccess(nextId ? 'checking' : 'signedOut');
      if (nextId) setAccessMessage('');
    }
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      receive(nextSession);
    });
    void (async () => {
      try {
        const { data, error } = await readWithTimeout(supabase.auth.getSession());
        if (!mounted || receivedSession) return;
        receive(data.session);
        if (error) setAccessMessage('Your session expired. Please sign in again.');
      } catch {
        if (mounted && !receivedSession) {
          setAccess('unavailable');
          setAccessMessage('Could not connect to Supabase. Check your connection and try again.');
        }
      }
    })();
    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [attempt]);

  const denyAccess = useCallback(() => {
    setAccessMessage('This account does not have staff access. Ask the property owner to approve your account.');
    setAccess('signedOut');
    setManagementData(null);
    setActiveTab('overview');
    void supabase.auth.signOut({ scope: 'local' });
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void (async () => {
      try {
        const result = await readWithTimeout(getAppAccess());
        if (!active) return;
        if (result === 'denied') return denyAccess();
        setRole(result);
        setAccess('allowed');
      } catch {
        if (!active) return;
        setAccessMessage('Could not verify staff access. Check your connection and try again.');
        setAccess('unavailable');
      }
    })();
    return () => { active = false; };
  }, [userId, denyAccess]);

  const refresh = useCallback(async () => {
    if (access !== 'allowed') return;
    const version = ++refreshVersion.current;
    setRefreshing(true);
    setDataError('');
    try {
      const [result, currentRole] = await readWithTimeout(Promise.all([loadManagementData(), getAppAccess()]));
      if (version !== refreshVersion.current) return;
      if (currentRole === 'denied') return denyAccess();
      setRole(currentRole);
      setManagementData(result);
      setUsersRefresh(value => value + 1);
    } catch {
      if (version === refreshVersion.current) setDataError('Could not load property data. Check your connection and try again.');
    } finally {
      if (version === refreshVersion.current) setRefreshing(false);
    }
  }, [access, denyAccess]);

  useEffect(() => {
    if (access !== 'allowed') return;
    const initialRefresh = setTimeout(() => void refresh(), 0);
    const invalidateRefresh = () => { refreshVersion.current++; };
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    // Membership can be revoked while a phone stays on the same tab.
    let active = true;
    const accessTimer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      void readWithTimeout(getAppAccess()).then(next => {
        if (!active) return;
        if (next === 'denied') denyAccess();
        else setRole(next);
      }).catch(() => {
        if (active) setDataError('Could not check access. Refresh to reconnect.');
      });
    }, 60_000);
    let midnightTimer: ReturnType<typeof setTimeout>;
    function scheduleMidnightRefresh() {
      midnightTimer = setTimeout(() => {
        void refresh();
        scheduleMidnightRefresh();
      }, untilPropertyMidnight() + 500);
    }
    scheduleMidnightRefresh();
    return () => {
      active = false;
      clearInterval(accessTimer);
      appState.remove();
      clearTimeout(midnightTimer);
      clearTimeout(initialRefresh);
      invalidateRefresh();
    };
  }, [access, refresh, denyAccess]);

  useEffect(() => {
    if (access !== 'allowed') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refreshSoon = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void refresh(); }, 250);
    };
    const channel = supabase.channel('gb-castle-owner-updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, refreshSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_calendar' }, refreshSoon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, refreshSoon)
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [access, refresh]);

  function signOut() {
    Alert.alert('Sign out?', 'You’ll need to sign in again to manage GB Castle on this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: async () => {
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) setDataError('Could not sign out. Please try again.');
      } }
    ]);
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <TypographyProvider>
        {access === 'loading' || access === 'checking' ? (
          <SafeAreaView style={styles.loadingPage}>
            <ActivityIndicator size="large" color={colors.ink} />
            <Text style={styles.loadingText}>Loading GB Castle</Text>
          </SafeAreaView>
        ) : access === 'unavailable' ? (
          <SafeAreaView style={styles.errorState}>
            <Text style={styles.errorTitle}>Connection unavailable</Text>
            <Text style={styles.errorDetail}>{accessMessage}</Text>
            <ActionButton label="Try again" icon="refresh-outline" onPress={() => {
              setAccess('loading');
              setAccessMessage('');
              setSession(undefined);
              setAttempt(value => value + 1);
            }} />
          </SafeAreaView>
        ) : access === 'signedOut' || !session ? (
          <LoginScreen key={accessMessage} accessMessage={accessMessage} />
        ) : (
          <SafeAreaView style={styles.app} edges={['top', 'bottom']}>
            <View style={styles.header}>
              <Brand />
              <View style={styles.headerActions}>
                {refreshing ? (
                  <View accessibilityLabel="Refreshing property data" style={styles.headerRefresh}><ActivityIndicator color={colors.ink} size="small" /></View>
                ) : (
                  <IconButton label="Refresh property data" icon="refresh-outline" onPress={() => void refresh()} />
                )}
                <IconButton label="Sign out" icon="log-out-outline" onPress={signOut} />
              </View>
            </View>

            {dataError && !managementData ? (
              <View style={styles.errorState}>
                <Ionicons name="cloud-offline-outline" size={30} color={colors.red} />
                <Text style={styles.errorTitle}>Connection unavailable</Text>
                <Text style={styles.errorDetail}>{dataError}</Text>
                <ActionButton label="Try again" icon="refresh-outline" onPress={() => void refresh()} loading={refreshing} />
              </View>
            ) : managementData ? (
              <View style={styles.main}>
                <Animated.View key={activeTab} style={styles.screen} entering={reduceMotion ? undefined : contentFade}>
                  {activeTab === 'overview' ? <OverviewScreen data={managementData} onViewBookings={() => setActiveTab('bookings')} /> : null}
                  {activeTab === 'bookings' ? <BookingsScreen data={managementData} /> : null}
                  {activeTab === 'users' ? <UsersScreen role={role} email={session.user.email ?? ''} refreshKey={usersRefresh} /> : null}
                  {activeTab === 'rooms' ? <RoomsScreen data={managementData} onRefresh={refresh} /> : null}
                </Animated.View>
                {dataError ? <Text accessibilityRole="alert" style={styles.inlineError}>{dataError}</Text> : null}
                <View style={styles.tabBar}>
                  <TabTrack index={tabs.findIndex(tab => tab.id === activeTab)} count={tabs.length}>
                    {tabs.map((tab) => (
                      <Pressable
                        key={tab.id}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: activeTab === tab.id }}
                        accessibilityLabel={tab.label}
                        onPress={() => setActiveTab(tab.id)}
                        style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
                      >
                        <Ionicons name={tab.icon} size={21} color={activeTab === tab.id ? colors.ink : colors.muted} />
                        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.tabLabel, activeTab === tab.id && styles.tabLabelActive]}>{tab.label}</Text>
                      </Pressable>
                    ))}
                  </TabTrack>
                </View>
              </View>
            ) : (
              <SafeAreaView style={styles.loadingPage}>
                <ActivityIndicator size="large" color={colors.ink} />
                <Text style={styles.loadingText}>Loading property data</Text>
              </SafeAreaView>
            )}
          </SafeAreaView>
        )}
      </TypographyProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.canvas },
  header: { minHeight: 76, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  headerRefresh: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceSoft },
  main: { flex: 1 },
  screen: { flex: 1 },
  tabBar: { padding: space.xs, marginHorizontal: space.sm, marginVertical: space.xs, backgroundColor: colors.surface, borderRadius: 36 },
  tab: { flex: 1, minHeight: 56, paddingVertical: 5, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 28 },
  tabPressed: { opacity: 0.7 },
  tabLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  tabLabelActive: { color: colors.ink, fontWeight: '700' },
  inlineError: { paddingHorizontal: space.lg, paddingVertical: space.xs, color: colors.red, fontSize: 12, backgroundColor: colors.redSoft },
  loadingPage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, backgroundColor: colors.canvas },
  loadingText: { color: colors.muted, fontSize: 14 },
  errorState: { flex: 1, paddingHorizontal: space.xl, alignItems: 'center', justifyContent: 'center', gap: space.md, backgroundColor: colors.canvas },
  errorTitle: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  errorDetail: { color: colors.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' }
});
