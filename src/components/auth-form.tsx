import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link } from 'expo-router';

import { AuthShell, authColors } from '@/components/auth-shell';
import { GoogleSignInButton } from '@/components/google-sign-in-button';
import { Radius } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';

type AuthFormProps = { mode: 'login' | 'register' };

export function AuthForm({ mode }: AuthFormProps) {
  const isRegister = mode === 'register';
  const { login, register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError('');
    if (isRegister && name.trim().length < 2) return setError('Enter your name (at least 2 characters).');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address.');
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    if (isRegister && password !== confirmPassword) return setError('Passwords do not match.');

    setLoading(true);
    try {
      if (isRegister) await register(name.trim(), email.trim(), password);
      else await login(email.trim(), password);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell>
      <Text style={styles.title}>{isRegister ? 'Create your account' : 'Welcome back'}</Text>
      <Text style={styles.subtitle}>{isRegister ? 'Find your people. Find your pace.' : 'Sign in to pick up where you left off.'}</Text>

      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

      {isRegister && <Field label="Full name" value={name} onChangeText={setName} placeholder="Your name" autoCapitalize="words" />}
      <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field label="Password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry autoComplete={isRegister ? 'new-password' : 'current-password'} />
      {isRegister && <Field label="Confirm password" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Re-enter password" secureTextEntry autoComplete="new-password" />}

      <Pressable accessibilityRole="button" onPress={submit} disabled={loading} style={({ pressed }) => [styles.primary, pressed && styles.pressed, loading && styles.disabled]}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryLabel}>{isRegister ? 'Create account' : 'Sign in'}</Text>}
      </Pressable>

      <View style={styles.separator}><View style={styles.rule} /><Text style={styles.or}>or</Text><View style={styles.rule} /></View>
      <GoogleSignInButton />

      <View style={styles.footer}>
        <Text style={styles.footerText}>{isRegister ? 'Already have an account? ' : 'New to Pace? '}</Text>
        <Link href={isRegister ? '/(auth)/login' : '/(auth)/register'} style={styles.link}>
          {isRegister ? 'Sign in' : 'Create account'}
        </Link>
      </View>
    </AuthShell>
  );
}

type FieldProps = { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; secureTextEntry?: boolean; keyboardType?: 'email-address'; autoCapitalize?: 'none' | 'words'; autoComplete?: 'email' | 'new-password' | 'current-password' };
function Field(props: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{props.label}</Text>
      <TextInput
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor="#A1A1AA"
        autoCapitalize={props.autoCapitalize ?? 'none'}
        autoCorrect={false}
        keyboardType={props.keyboardType ?? 'default'}
        secureTextEntry={props.secureTextEntry}
        autoComplete={props.autoComplete}
        textContentType={props.secureTextEntry ? (props.autoComplete === 'new-password' ? 'newPassword' : 'password') : props.keyboardType ? 'emailAddress' : 'name'}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  title: { color: authColors.text, fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { color: authColors.muted, fontSize: 15, marginTop: 8, marginBottom: 28, lineHeight: 22 },
  error: { color: authColors.danger, backgroundColor: '#FEF3F2', borderRadius: 12, padding: 12, marginBottom: 16, overflow: 'hidden' },
  field: { marginBottom: 16 },
  fieldLabel: { color: authColors.text, fontWeight: '600', fontSize: 14, marginBottom: 8 },
  input: { height: 52, borderColor: authColors.border, borderWidth: 1, borderRadius: 14, backgroundColor: authColors.surface, paddingHorizontal: 15, color: authColors.text, fontSize: 16 },
  primary: { height: 54, marginTop: 8, borderRadius: Radius.button, backgroundColor: authColors.accent, alignItems: 'center', justifyContent: 'center' },
  primaryLabel: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.6 },
  separator: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 22 },
  rule: { height: 1, flex: 1, backgroundColor: authColors.border },
  or: { color: authColors.muted, fontSize: 13 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 28 },
  footerText: { color: authColors.muted, fontSize: 14 },
  link: { color: authColors.accent, fontSize: 14, fontWeight: '700' },
});
