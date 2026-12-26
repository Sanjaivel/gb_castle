import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ActionButton, IconButton, InlineNotice } from '../components';
import { TabTrack } from '../TabTrack';
import { ScreenHeading } from '../ScreenHeading';
import { Text, TextInput } from '../Typography';
import { displayLogin, supabase, type StaffRole } from '../lib/supabase';
import { colors, space } from '../theme';

type Member = {
  id: string;
  email: string;
  role: 'owner' | 'staff';
  state: 'active' | 'pending' | 'expired';
};

export function UsersScreen({ role, email, refreshKey }: { role: StaffRole; email: string; refreshKey: number }) {
  const [list, setList] = useState<{ key: string; members: Member[]; failed: boolean }>();
  const [adding, setAdding] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const key = `${refreshKey}-${attempt}`;
  const loading = list?.key !== key;
  const members = list?.members ?? [];
  const loadError = !loading && list?.failed ? 'Could not load users. Check your connection and owner access.' : '';

  useEffect(() => {
    if (role !== 'owner') return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase.rpc('list_app_users').abortSignal(controller.signal);
        if (error) throw error;
        if (active) setList({ key, members: data ?? [], failed: false });
      } catch {
        if (active) setList({ key, members: [], failed: true });
      } finally {
        clearTimeout(timeout);
      }
    })();
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [role, key]);

  function refreshList() {
    setError('');
    setAttempt(value => value + 1);
  }

  async function changeAccess(member?: Member) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      if (member) {
        const { error } = await supabase.rpc('remove_app_staff', { p_id: member.id, p_pending: member.state !== 'active' });
        if (error) {
          setError('Could not remove access. Refresh the list and try again.');
          return;
        }
        setNotice(`Removed access for ${displayLogin(member.email)}.`);
      } else {
        const name = username.trim().toLowerCase();
        if (!/^[a-z0-9][a-z0-9_-]{2,29}$/.test(name)) {
          setError('Use 3–30 letters, numbers, hyphens or underscores. Start with a letter or number.');
          return;
        }
        if (password.trim().length < 10) {
          setError('Use at least 10 characters for the password.');
          return;
        }
        if (password !== confirmation) {
          setError('The passwords don’t match.');
          return;
        }
        const { data, error } = await supabase.functions.invoke('hyper-endpoint', { body: { username: name, password } });
        if (error || data?.code !== 'created') {
          const status = error?.context?.status;
          setError(status === 409 ? 'That username is taken. Choose another.'
            : status === 404 ? 'The hyper-endpoint function is missing from Supabase.'
            : status === 401 ? 'Your session expired. Sign in again to add users.'
            : status === 403 ? 'Only the owner can add users.'
            : status === 400 ? 'Choose a stronger password, up to 72 bytes.'
            : 'Could not confirm account creation. Refresh the user list before trying again.');
          return;
        }
        setNotice(`${name} can now sign in with their username and password.`);
        setUsername('');
        setPassword('');
        setConfirmation('');
        setAdding(false);
      }
      refreshList();
    } catch {
      setError('Could not confirm the change. Refresh the list before trying again.');
    } finally {
      setBusy(false);
    }
  }

  function confirmRemoval(member: Member) {
    Alert.alert(member.state === 'active' ? 'Remove staff access?' : 'Remove pending approval?',
      `${displayLogin(member.email)} will no longer have access to GB Castle Manager. Their account and bookings will be kept.`,
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => void changeAccess(member) }]);
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ScreenHeading title="Users" detail={role === 'owner' ? 'Manage who can view bookings, change prices and block rooms.' : displayLogin(email)} />
        {role === 'legacy' ? (
          <InlineNotice tone="info" message="User management needs a database update. Run supabase/app-users.sql in the Supabase SQL Editor, then refresh." />
        ) : role === 'staff' ? (
          <InlineNotice tone="info" message="You have staff access. Only the property owner can add or remove staff." />
        ) : (
          <>
            <View style={styles.tabs}>
              <TabTrack index={adding ? 1 : 0} count={2}>
                {['App access', 'Add user'].map((label, index) => (
                  <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: adding === (index === 1) }}
                    disabled={busy} style={styles.tab} onPress={() => {
                      if (index === 0) {
                        setPassword('');
                        setConfirmation('');
                      }
                      setAdding(index === 1);
                      setError('');
                      setNotice('');
                    }}>
                    <Ionicons name={index === 0 ? 'people-outline' : 'person-add-outline'} size={17} color={colors.ink} />
                    <Text style={styles.label}>{label}</Text>
                  </Pressable>
                ))}
              </TabTrack>
            </View>
            <InlineNotice message={notice} tone="success" />
            <InlineNotice message={error || loadError} />
            {adding ? (
              <View style={styles.form}>
                <Text style={styles.label}>Username</Text>
                <TextInput style={styles.input} accessibilityLabel="Username" autoComplete="off"
                  autoCapitalize="none" autoCorrect={false} value={username} onChangeText={setUsername}
                  placeholder="e.g. frontdesk" placeholderTextColor={colors.muted} editable={!busy} maxLength={30} />
                <Text style={styles.label}>Password</Text>
                <TextInput style={styles.input} accessibilityLabel="Password" secureTextEntry autoComplete="new-password"
                  autoCapitalize="none" autoCorrect={false} value={password} onChangeText={setPassword}
                  placeholder="At least 10 characters" placeholderTextColor={colors.muted} editable={!busy} />
                <Text style={styles.label}>Confirm password</Text>
                <TextInput style={styles.input} accessibilityLabel="Confirm password" secureTextEntry autoComplete="off"
                  autoCapitalize="none" autoCorrect={false} value={confirmation} onChangeText={setConfirmation} editable={!busy} />
                <ActionButton label="Add user" icon="person-add-outline" loading={busy}
                  disabled={!username.trim() || !password || !confirmation || loading} onPress={() => void changeAccess()} />
              </View>
            ) : (
              <>
                {loading && <ActivityIndicator color={colors.ink} />}
                <View style={styles.list}>
                  {members.map((member, index) => (
                    <View key={member.id} style={[styles.member, index > 0 && styles.divider]}>
                      <Ionicons name={member.role === 'owner' ? 'shield-checkmark-outline' : 'person-outline'} size={20} color={colors.forest} />
                      <View style={styles.info}>
                        <Text style={styles.label}>{displayLogin(member.email)}</Text>
                        <Text style={[styles.detail, member.state !== 'active' && styles.pending]}>
                          {member.role === 'owner' ? 'Owner' : member.state === 'pending' ? 'Staff · Pending first sign-in'
                            : member.state === 'expired' ? 'Staff · Approval expired' : 'Staff · Active'}
                          {member.email === email ? ' · You' : ''}
                        </Text>
                      </View>
                      {member.role === 'staff' && !busy && (
                        <IconButton label={`Remove access for ${displayLogin(member.email)}`} icon="remove-circle-outline" onPress={() => confirmRemoval(member)} />
                      )}
                    </View>
                  ))}
                </View>
              </>
            )}
            {(error || loadError) && <ActionButton label="Refresh list" tone="quiet" onPress={refreshList} />}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: space.sm, paddingBottom: space.xl },
  tabs: { backgroundColor: colors.surface, padding: 4, borderRadius: 30, marginBottom: space.md },
  tab: { flex: 1, minHeight: 48, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  form: { gap: space.sm, backgroundColor: colors.surface, borderRadius: 20, padding: space.md },
  label: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  input: { minHeight: 52, paddingHorizontal: space.md, borderWidth: 1, borderColor: colors.line, borderRadius: 14, color: colors.ink, fontSize: 16 },
  list: { paddingHorizontal: space.md, backgroundColor: colors.surface, borderRadius: 20 },
  member: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 76, paddingVertical: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  info: { flex: 1, gap: space.xxs },
  detail: { fontSize: 13, lineHeight: 19, color: colors.muted },
  pending: { color: colors.amber }
});
