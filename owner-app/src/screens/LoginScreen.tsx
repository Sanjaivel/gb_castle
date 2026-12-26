import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Brand } from '../Brand';
import { ActionButton, InlineNotice } from '../components';
import { Text, TextInput } from '../Typography';
import { hasSupabaseConfig, loginIdentifier, supabase } from '../lib/supabase';
import { colors, space } from '../theme';

export function LoginScreen({ accessMessage }: { accessMessage: string }) {
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(accessMessage);
  const disabled = !hasSupabaseConfig || !username.trim() || !secret;

  async function submit() {
    if (busy || disabled) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: loginIdentifier(username), password: secret });
      if (error) setMessage('Could not sign in. Check your username and password.');
    } catch {
      setMessage('Could not connect. Check your internet connection, then try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Brand />
          <Text style={styles.title} accessibilityRole="header">Staff sign in</Text>
          <Text style={styles.detail}>Sign in to manage stays, rooms and prices.</Text>
          <InlineNotice message={hasSupabaseConfig ? message : accessMessage} />
          <Text style={styles.label}>Username</Text>
          <TextInput accessibilityLabel="Username" autoComplete="username" autoCapitalize="none"
            autoCorrect={false} editable={!busy} value={username} onChangeText={setUsername} style={styles.input}
            placeholder="Username or existing email" placeholderTextColor={colors.muted} />
          <Text style={styles.label}>Password</Text>
          <View style={styles.secretRow}>
            <TextInput accessibilityLabel="Password" autoComplete="current-password"
              style={styles.secret} autoCapitalize="none" autoCorrect={false} secureTextEntry={!visible}
              value={secret} onChangeText={setSecret} editable={!busy} onSubmitEditing={submit} returnKeyType="go" />
            <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'}
              style={styles.eye} onPress={() => setVisible((value) => !value)}>
              <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={21} color={colors.muted} />
            </Pressable>
          </View>
          <View style={styles.actions}>
            <ActionButton label="Sign in" icon="arrow-forward"
              onPress={submit} loading={busy} disabled={disabled} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: { width: '100%', maxWidth: 500, alignSelf: 'center', paddingHorizontal: 20, paddingVertical: space.md },
  title: { marginTop: space.xl, fontSize: 34, fontWeight: '500', letterSpacing: -1.3, color: colors.ink },
  detail: { marginTop: space.xs, color: colors.muted, fontSize: 15, lineHeight: 22 },
  label: { marginTop: space.md, marginBottom: space.xs, color: colors.ink, fontSize: 14, fontWeight: '600' },
  input: { minHeight: 52, paddingHorizontal: space.md, borderWidth: 1, borderColor: colors.line, borderRadius: 14, color: colors.ink, backgroundColor: colors.surface, fontSize: 16 },
  secretRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: colors.surface },
  secret: { flex: 1, minHeight: 52, paddingHorizontal: space.md, color: colors.ink, fontSize: 16 },
  eye: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  actions: { marginTop: space.lg, gap: space.xs }
});
