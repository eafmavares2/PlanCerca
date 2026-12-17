import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { iniciarSesion } from '../services/api';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen({ navigation, onLoginSuccess }) {
  const passwordInputRef = useRef(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    setFormError('');
    const emailClean = email.trim().toLowerCase();

    if (!emailClean || !password) {
      setFormError('Completa todos los campos.');
      return;
    }

    if (!EMAIL_REGEX.test(emailClean)) {
      setFormError('Ingresa un correo electrónico válido.');
      return;
    }

    try {
      setSubmitting(true);
      const respuesta = await iniciarSesion(emailClean, password);

      if (!respuesta?.success || !respuesta?.access_token || !respuesta?.user) {
        throw new Error(respuesta?.message || 'No se pudo iniciar sesión.');
      }

      const user = {
        ...respuesta.user,
        user_metadata: {
          full_name:
            respuesta.user.name ||
            respuesta.user.full_name ||
            respuesta.user.user_metadata?.full_name ||
            '',
        },
      };

      await onLoginSuccess({
        access_token: respuesta.access_token,
        refresh_token: respuesta.refresh_token || null,
        user,
      });
    } catch (error) {
      setFormError(error.message || 'Ocurrió un error al iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.formContainer}>
            <View style={styles.logoContainer}>
              <Text style={styles.logo}>PC</Text>
            </View>

            <Text style={styles.title}>PlanCerca</Text>
            <Text style={styles.subtitle}>Tu progreso comienza aquí</Text>

            <View style={styles.form}>
              <Text style={styles.label}>Correo electrónico</Text>
              <TextInput
                style={styles.input}
                placeholder="ejemplo@correo.com"
                placeholderTextColor="#777777"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                returnKeyType="next"
                onSubmitEditing={() => passwordInputRef.current?.focus()}
                value={email}
                onChangeText={(value) => {
                  setEmail(value);
                  setFormError('');
                }}
                editable={!submitting}
              />

              <Text style={styles.label}>Contraseña</Text>
              <View style={styles.passwordWrap}>
                <TextInput
                  ref={passwordInputRef}
                  style={styles.passwordInput}
                  placeholder="Ingresa tu contraseña"
                  placeholderTextColor="#777777"
                  secureTextEntry={!showPassword}
                  autoComplete="password"
                  value={password}
                  onChangeText={(value) => {
                    setPassword(value);
                    setFormError('');
                  }}
                  editable={!submitting}
                  onSubmitEditing={handleLogin}
                  returnKeyType="done"
                />
                <TouchableOpacity
                  style={styles.eyeButton}
                  onPress={() => setShowPassword((prev) => !prev)}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={21}
                    color="#AAA"
                  />
                </TouchableOpacity>
              </View>

              {formError ? (
                <View style={styles.errorContainer}>
                  <Text style={styles.errorText}>{formError}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[styles.loginButton, submitting && styles.disabledButton]}
                onPress={handleLogin}
                disabled={submitting}
                activeOpacity={0.8}
                accessibilityRole="button"
              >
                {submitting ? (
                  <ActivityIndicator color="#121212" />
                ) : (
                  <Text style={styles.loginButtonText}>Entrar</Text>
                )}
              </TouchableOpacity>

              <View style={styles.registerContainer}>
                <Text style={styles.registerText}>¿No tienes una cuenta?</Text>
                <TouchableOpacity
                  onPress={() => navigation.navigate('Register')}
                  disabled={submitting}
                  accessibilityRole="button"
                >
                  <Text style={styles.registerLink}> Regístrate</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#121212' },
  container: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 40 },
  formContainer: { width: '100%', maxWidth: 450, alignSelf: 'center' },
  logoContainer: {
    width: 75,
    height: 75,
    borderRadius: 22,
    backgroundColor: '#00E676',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: 20,
  },
  logo: { color: '#121212', fontSize: 30, fontWeight: '900' },
  title: { color: '#FFFFFF', fontSize: 32, fontWeight: 'bold', textAlign: 'center' },
  subtitle: { color: '#999999', fontSize: 15, textAlign: 'center', marginTop: 8, marginBottom: 45 },
  form: { width: '100%' },
  label: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', marginBottom: 10, marginTop: 18 },
  input: {
    height: 55,
    backgroundColor: '#1E1E1E',
    borderWidth: 1,
    borderColor: '#333333',
    borderRadius: 12,
    paddingHorizontal: 16,
    color: '#FFFFFF',
    fontSize: 15,
  },
  passwordWrap: {
    height: 55,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1E1E',
    borderWidth: 1,
    borderColor: '#333333',
    borderRadius: 12,
  },
  passwordInput: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 16,
    color: '#FFFFFF',
    fontSize: 15,
  },
  eyeButton: { paddingHorizontal: 14, height: '100%', justifyContent: 'center' },
  errorContainer: { backgroundColor: '#3A1919', borderRadius: 10, padding: 12, marginTop: 18 },
  errorText: { color: '#FF7777', fontSize: 13, textAlign: 'center' },
  loginButton: {
    height: 55,
    backgroundColor: '#00E676',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 30,
  },
  disabledButton: { opacity: 0.6 },
  loginButtonText: { color: '#121212', fontSize: 16, fontWeight: 'bold' },
  registerContainer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 28 },
  registerText: { color: '#999999', fontSize: 14 },
  registerLink: { color: '#00E676', fontSize: 14, fontWeight: 'bold' },
});