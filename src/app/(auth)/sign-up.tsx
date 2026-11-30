import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import type { TextInput } from 'react-native';

import { Button, Text, TextField } from '@/components/ui';
import { AuthScreen } from '@/features/auth/AuthScreen';
import { ConfirmEmail } from '@/features/auth/ConfirmEmail';
import { isUsernameAvailable, isValidEmail, MIN_PASSWORD_LENGTH, signUp } from '@/features/auth/authApi';
import { PasswordField } from '@/features/auth/PasswordField';
import { isValidUsername, normalizeUsername, USERNAME_MAX } from '@/features/friends/username';
import { t } from '@/i18n';

// A username made from a name: "Irmak Arı" is "irmakari".
function usernameFrom(name: string) {
  return normalizeUsername(name)
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, USERNAME_MAX);
}

type Availability = 'unknown' | 'checking' | 'free' | 'taken';

// Whether a username is free, asked a moment after typing stops.
function useAvailability(username: string): Availability {
  const [answer, setAnswer] = useState<{ username: string; availability: Availability } | null>(null);
  const valid = isValidUsername(username);

  useEffect(() => {
    if (!valid) return;
    let current = true;
    const timer = setTimeout(() => {
      isUsernameAvailable(username).then((available) => {
        if (!current) return;
        setAnswer({ username, availability: available === null ? 'unknown' : available ? 'free' : 'taken' });
      });
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [username, valid]);

  if (!valid) return 'unknown';
  return answer?.username === username ? answer.availability : 'checking';
}

export default function SignUpScreen() {
  const [name, setName] = useState('');
  // Follows the name until the user types one of their own.
  const [typedUsername, setTypedUsername] = useState<string | null>(null);
  const username = typedUsername ?? usernameFrom(name);
  const availability = useAvailability(username);
  const usernameField = useRef<TextInput>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const emailField = useRef<TextInput>(null);
  const passwordField = useRef<TextInput>(null);

  const emailError = isValidEmail(email) ? undefined : t('auth.email.invalid');
  const passwordError =
    password.length >= MIN_PASSWORD_LENGTH
      ? undefined
      : t('auth.password.tooShort', { count: MIN_PASSWORD_LENGTH });

  const usernameError =
    username === ''
      ? t('auth.username.required')
      : !isValidUsername(username)
        ? t('auth.username.invalid')
        : availability === 'taken'
          ? t('auth.username.taken', { name: username })
          : undefined;
  const usernameNote =
    usernameError && (showErrors || availability === 'taken')
      ? undefined
      : availability === 'checking'
        ? t('auth.username.checking')
        : availability === 'free'
          ? t('auth.username.free', { name: username })
          : t('auth.username.hint');

  const submit = async () => {
    setShowErrors(true);
    setFailure(null);
    if (usernameError || emailError || passwordError) return;

    setSubmitting(true);
    const result = await signUp(email, password, name, username);
    if (!result.ok) {
      setFailure(t(result.message));
      setSubmitting(false);
    } else if (result.value.needsEmailConfirmation) {
      setAwaitingConfirmation(true);
      setSubmitting(false);
    }
    // Otherwise the user is signed in and the root layout takes over.
  };

  if (awaitingConfirmation) {
    return <ConfirmEmail email={email} onBack={() => router.replace('/sign-in')} />;
  }

  return (
    <AuthScreen
      title={t('auth.signUp.title')}
      subtitle={t('auth.signUp.subtitle')}
      footer={{
        prompt: t('auth.signUp.switchPrompt'),
        action: t('auth.signUp.switchAction'),
        href: '/sign-in',
      }}
    >
      <TextField
        label={t('auth.name.label')}
        placeholder={t('auth.name.placeholder')}
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        textContentType="givenName"
        autoComplete="given-name"
        maxLength={60}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => usernameField.current?.focus()}
      />
      <TextField
        ref={usernameField}
        label={t('auth.username.label')}
        placeholder={t('auth.username.placeholder')}
        value={username}
        // Shown as it will be saved, so there are no surprises.
        onChangeText={(text) => setTypedUsername(normalizeUsername(text))}
        error={showErrors || availability === 'taken' ? usernameError : undefined}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username-new"
        textContentType="nickname"
        // Leaves room for a pasted "@".
        maxLength={USERNAME_MAX + 1}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => emailField.current?.focus()}
      />
      {usernameNote ? (
        <Text variant="caption" color={availability === 'free' ? 'text' : 'textSecondary'} style={{ marginTop: -8 }}>
          {usernameNote}
        </Text>
      ) : null}
      <TextField
        ref={emailField}
        label={t('auth.email.label')}
        placeholder={t('auth.email.placeholder')}
        value={email}
        onChangeText={setEmail}
        error={showErrors ? emailError : undefined}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        textContentType="username"
        autoComplete="email"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordField.current?.focus()}
      />
      <PasswordField
        ref={passwordField}
        label={t('auth.password.label')}
        value={password}
        onChangeText={setPassword}
        error={showErrors ? passwordError : undefined}
        textContentType="newPassword"
        autoComplete="new-password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      {failure ? (
        <Text variant="small" color="danger" accessibilityLiveRegion="polite">
          {failure}
        </Text>
      ) : null}
      <Button label={t('auth.signUp.submit')} loading={submitting} onPress={submit} />
    </AuthScreen>
  );
}
