
import React, { useState } from 'react';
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

import { apiRequest } from '../services/api';

export default function LoginScreen({ navigation, onLoginSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    setFormError('');

    const emailClean = email.trim().toLowerCase();

    if (!emailClean || !password) {
      setFormError('Completa todos los campos.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(emailClean)) {
      setFormError('Ingresa un correo electrónico válido.');
      return;
    }

    if (password.length < 6) {
      setFormError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    try {
      setSubmitting(true);

      // Solicitar autenticación al backend Flask.
      const respuesta = await apiRequest('/auth/login', 'POST', {
        email: emailClean,
        password,
      });

      if (!respuesta || !respuesta.success || !respuesta.access_token) {
        throw new Error(
          respuesta?.message || 'No se pudo iniciar sesión.'
        );
      }

      if (!respuesta.user) {
        throw new Error('El servidor no devolvió los datos del usuario.');
      }

      // Adaptar los datos para que HomeScreen pueda utilizarlos.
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

      // Enviar token y usuario a App.js.
      await onLoginSuccess({
        access_token: respuesta.access_token,
        refresh_token: respuesta.refresh_token,
        user,
      });

    } catch (error) {
      console.error('Error al iniciar sesión:', error);

      let mensaje = error.message || 'Ocurrió un error al iniciar sesión.';

      if (
        mensaje.toLowerCase().includes('invalid login credentials') ||
        mensaje.toLowerCase().includes('invalid credentials')
      ) {
        mensaje = 'El correo o la contraseña son incorrectos.';
      } else if (
        mensaje.toLowerCase().includes('failed to fetch') ||
        mensaje.toLowerCase().includes('network request failed')
      ) {
        mensaje = 'No se pudo conectar con el servidor. Verifica tu conexión.';
      }

      setFormError(mensaje);
    } finally {
      setSubmitting(false);
    }
  };

  return (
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

          <Text style={styles.subtitle}>
            Tu progreso comienza aquí
          </Text>

          <View style={styles.form}>
            <Text style={styles.label}>Correo electrónico</Text>

            <TextInput
              style={styles.input}
              placeholder="ejemplo@correo.com"
              placeholderTextColor="#777777"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={setEmail}
              editable={!submitting}
            />

            <Text style={styles.label}>Contraseña</Text>

            <TextInput
              style={styles.input}
              placeholder="Ingresa tu contraseña"
              placeholderTextColor="#777777"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              editable={!submitting}
              onSubmitEditing={handleLogin}
              returnKeyType="done"
            />

            {formError ? (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText}>{formError}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={[
                styles.loginButton,
                submitting && styles.disabledButton,
              ]}
              onPress={handleLogin}
              disabled={submitting}
              activeOpacity={0.8}
            >
              {submitting ? (
                <ActivityIndicator color="#121212" />
              ) : (
                <Text style={styles.loginButtonText}>Entrar</Text>
              )}
            </TouchableOpacity>

            <View style={styles.registerContainer}>
              <Text style={styles.registerText}>
                ¿No tienes una cuenta?
              </Text>

              <TouchableOpacity
                onPress={() => navigation.navigate('Register')}
                disabled={submitting}
              >
                <Text style={styles.registerLink}> Regístrate</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121212',
  },

  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 40,
  },

  formContainer: {
    width: '100%',
    maxWidth: 450,
    alignSelf: 'center',
  },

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

  logo: {
    color: '#121212',
    fontSize: 30,
    fontWeight: '900',
  },

  title: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: 'bold',
    textAlign: 'center',
  },

  subtitle: {
    color: '#999999',
    fontSize: 15,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 45,
  },

  form: {
    width: '100%',
  },

  label: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 10,
    marginTop: 18,
  },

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

  errorContainer: {
    backgroundColor: '#3A1919',
    borderRadius: 10,
    padding: 12,
    marginTop: 18,
  },

  errorText: {
    color: '#FF7777',
    fontSize: 13,
    textAlign: 'center',
  },

  loginButton: {
    height: 55,
    backgroundColor: '#00E676',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 30,
  },

  disabledButton: {
    opacity: 0.6,
  },

  loginButtonText: {
    color: '#121212',
    fontSize: 16,
    fontWeight: 'bold',
  },

  registerContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 28,
  },

  registerText: {
    color: '#999999',
    fontSize: 14,
  },

  registerLink: {
    color: '#00E676',
    fontSize: 14,
    fontWeight: 'bold',
  },
});
