import { apiRequest } from '@/api/client';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link } from 'expo-router';

import { AuthShell, authColors } from '@/components/auth-shell';
// import { GoogleSignInButton } from '@/components/google-sign-in-button';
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
  const [recover, setRecover] = useState<'email' | 'code' | null>(null);
  const [code, setCode] = useState('');
  const [updated, setUpdated] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError('');
    if (isRegister && name.trim().length < 2)
      return setError('Enter your name (at least 2 characters).');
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

  async function reset() {
    setLoading(true);
    setError('');
    try {
      await apiRequest(recover === 'email' ? '/api/auth/forgot' : '/api/auth/reset', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          ...(recover === 'code' ? { code: code.trim(), password } : {}),
        }),
      });
      if (recover === 'email') setRecover('code');
      else {
        setRecover(null);
        setUpdated(true);
        setCode('');
        setPassword('');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      setLoading(false);
    }
  }
  if (recover)
    return (
      <AuthShell>
        <Text style={styles.title}>Reset password</Text>
        <Text style={styles.subtitle}>
          {recover === 'email'
            ? 'Enter your account email.'
            : 'If an email account exists, a code will arrive shortly. It expires in 15 minutes.'}
        </Text>
        {!!error && <Text style={styles.error}>{error}</Text>}
        {recover === 'email' ? (
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            keyboardType="email-address"
          />
        ) : (
          <>
            <Field
              label="Recovery code"
              value={code}
              onChangeText={setCode}
              placeholder="Paste your code"
            />
            <Field
              label="New password"
              value={password}
              onChangeText={setPassword}
              placeholder="At least 8 characters"
              secureTextEntry
              autoComplete="new-password"
            />
          </>
        )}
        <Pressable style={styles.primary} disabled={loading} onPress={reset}>
          <Text style={styles.primaryLabel}>
            {loading ? 'Please wait…' : recover === 'email' ? 'Email a code' : 'Reset password'}
          </Text>
        </Pressable>
        <Pressable
          style={{ paddingVertical: 18 }}
          disabled={loading}
          onPress={() => {
            setRecover(null);
            setError('');
            setPassword('');
            setCode('');
          }}
        >
          <Text style={styles.link}>Back to sign in</Text>
        </Pressable>
      </AuthShell>
    );
  return (
    <AuthShell>
      {updated && <Text style={styles.subtitle}>Password updated. Sign in to continue.</Text>}
      <Text style={styles.title}>
        {isRegister ? 'Create your account' : 'Find your stride. Together.'}
      </Text>
      <Text style={styles.subtitle}>
        {isRegister ? 'Find your people. Find your pace.' : 'Your next run starts here.'}
      </Text>

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}

      {isRegister && (
        <Field
          label="Full name"
          value={name}
          onChangeText={setName}
          placeholder="Your name"
          autoCapitalize="words"
        />
      )}
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        placeholder="At least 8 characters"
        secureTextEntry
        autoComplete={isRegister ? 'new-password' : 'current-password'}
      />
      {isRegister && (
        <Field
          label="Confirm password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Re-enter password"
          secureTextEntry
          autoComplete="new-password"
        />
      )}

      {!isRegister && (
        <Pressable
          disabled={loading}
          onPress={() => {
            setRecover('email');
            setError('');
            setPassword('');
            setUpdated(false);
          }}
          style={{ minHeight: 44, alignSelf: 'flex-end', justifyContent: 'center' }}
        >
          <Text style={styles.link}>Forgot password?</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={submit}
        disabled={loading}
        style={({ pressed }) => [styles.primary, pressed && styles.pressed, loading && styles.disabled]}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.primaryLabel}>{isRegister ? 'Create account' : 'Sign in'}</Text>
        )}
      </Pressable>

      {/* Google OAuth is paused for login and registration.
      <View style={styles.separator}>
        <View style={styles.rule} />
        <Text style={styles.or}>or</Text>
        <View style={styles.rule} />
      </View>
      <GoogleSignInButton />
      */}

      <View style={styles.footer}>
        <Text style={styles.footerText}>
          {isRegister ? 'Already have an account? ' : 'New to Pace? '}
        </Text>
        <Link href={isRegister ? '/(auth)/login' : '/(auth)/register'} style={styles.link}>
          {isRegister ? 'Sign in' : 'Create account'}
        </Link>
      </View>
    </AuthShell>
  );
}

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  secureTextEntry?: boolean;
  keyboardType?: 'email-address';
  autoCapitalize?: 'none' | 'words';
  autoComplete?: 'email' | 'new-password' | 'current-password';
};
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
        textContentType={
          props.secureTextEntry
            ? props.autoComplete === 'new-password'
              ? 'newPassword'
              : 'password'
            : props.keyboardType
              ? 'emailAddress'
              : 'name'
        }
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  title: { color: authColors.text, fontSize: 31, fontFamily: 'Chivo_700Bold', letterSpacing: -1.4 },
  subtitle: { color: authColors.muted, fontSize: 15, marginTop: 8, marginBottom: 20, lineHeight: 22 },
  error: {
    color: authColors.danger,
    backgroundColor: '#FEF3F2',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    overflow: 'hidden',
  },
  field: { marginBottom: 16 },
  fieldLabel: { color: authColors.text, fontWeight: '600', fontSize: 14, marginBottom: 8 },
  input: {
    height: 52,
    borderColor: authColors.border,
    borderWidth: 1,
    borderRadius: 14,
    backgroundColor: authColors.surface,
    paddingHorizontal: 15,
    color: authColors.text,
    fontSize: 16,
  },
  primary: {
    height: 54,
    marginTop: 8,
    borderRadius: 28,
    backgroundColor: authColors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryLabel: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.6 },
  separator: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 22 },
  rule: { height: 1, flex: 1, backgroundColor: authColors.border },
  or: { color: authColors.muted, fontSize: 13 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 20 },
  footerText: { color: authColors.muted, fontSize: 14 },
  link: { color: authColors.accent, fontSize: 14, fontWeight: '700' },
});
