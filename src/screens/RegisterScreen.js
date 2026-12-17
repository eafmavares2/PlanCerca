import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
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
import { registrarUsuario } from '../services/api';
import { showAlert } from '../utils/format';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterScreen({ navigation }) {
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const confirmRef = useRef(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleRegister = async () => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setFormError('Escribe tu nombre (al menos 2 caracteres).');
      return;
    }

    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setFormError('Ingresa un correo electrónico válido.');
      return;
    }

    if (password.length < 8) {
      setFormError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      setFormError('Las contraseñas no coinciden.');
      return;
    }

    setFormError('');
    setSubmitting(true);

    try {
      const data = await registrarUsuario(cleanName, cleanEmail, password);

      if (!data || data.success === false) {
        throw new Error(data?.message || 'No se pudo crear la cuenta.');
      }

      setName('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');

      showAlert(
        'Cuenta creada',
        data.message || 'Tu cuenta fue creada. Ahora puedes iniciar sesión.',
        () => navigation.goBack(),
        'Ir a iniciar sesión'
      );
    } catch (error) {
      setFormError(error.message || 'Ocurrió un error al crear la cuenta.');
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
          contentContainerStyle={styles.formContent}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title}>
            Únete a Plan<Text style={styles.accent}>Cerca</Text>
          </Text>
          <Text style={styles.subtitle}>
            Organiza tus entrenamientos, nutrición e hidratación.
          </Text>

          <TextInput
            style={styles.input}
            placeholder="Nombre completo"
            placeholderTextColor="#888"
            autoComplete="name"
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
            value={name}
            editable={!submitting}
            onChangeText={(value) => {
              setName(value);
              setFormError('');
            }}
          />

          <TextInput
            ref={emailRef}
            style={styles.input}
            placeholder="Correo electrónico"
            placeholderTextColor="#888"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            value={email}
            editable={!submitting}
            onChangeText={(value) => {
              setEmail(value);
              setFormError('');
            }}
          />

          <View style={styles.passwordWrap}>
            <TextInput
              ref={passwordRef}
              style={styles.passwordInput}
              placeholder="Contraseña (mínimo 8 caracteres)"
              placeholderTextColor="#888"
              secureTextEntry={!showPassword}
              autoComplete="new-password"
              returnKeyType="next"
              onSubmitEditing={() => confirmRef.current?.focus()}
              value={password}
              editable={!submitting}
              onChangeText={(value) => {
                setPassword(value);
                setFormError('');
              }}
            />
            <TouchableOpacity
              style={styles.eyeButton}
              onPress={() => setShowPassword((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            >
              <Ionicons
                name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                size={20}
                color="#AAA"
              />
            </TouchableOpacity>
          </View>

          <View style={styles.passwordWrap}>
            <TextInput
              ref={confirmRef}
              style={styles.passwordInput}
              placeholder="Confirmar contraseña"
              placeholderTextColor="#888"
              secureTextEntry={!showConfirm}
              autoComplete="new-password"
              returnKeyType="done"
              onSubmitEditing={handleRegister}
              value={confirmPassword}
              editable={!submitting}
              onChangeText={(value) => {
                setConfirmPassword(value);
                setFormError('');
              }}
            />
            <TouchableOpacity
              style={styles.eyeButton}
              onPress={() => setShowConfirm((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={showConfirm ? 'Ocultar confirmación' : 'Mostrar confirmación'}
            >
              <Ionicons
                name={showConfirm ? 'eye-off-outline' : 'eye-outline'}
                size={20}
                color="#AAA"
              />
            </TouchableOpacity>
          </View>

          {formError ? (
            <Text style={styles.errorText} accessibilityRole="alert">
              {formError}
            </Text>
          ) : null}

          <TouchableOpacity
            style={[styles.button, submitting && styles.buttonDisabled]}
            onPress={handleRegister}
            disabled={submitting}
            accessibilityRole="button"
          >
            {submitting ? (
              <ActivityIndicator color="#121212" />
            ) : (
              <Text style={styles.buttonText}>Crear cuenta</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity onPress={() => navigation.goBack()} disabled={submitting}>
            <Text style={styles.linkText}>
              ¿Ya tienes cuenta? <Text style={styles.accent}>Inicia sesión</Text>
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#121212' },
  container: { flex: 1 },
  formContent: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  title: { fontSize: 32, fontWeight: 'bold', color: '#FFF', marginBottom: 8 },
  accent: { color: '#00E676' },
  subtitle: { fontSize: 15, color: '#AAA', marginBottom: 32 },
  input: {
    backgroundColor: '#1E1E1E',
    color: '#FFF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#333',
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1E1E',
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#333',
  },
  passwordInput: {
    flex: 1,
    color: '#FFF',
    padding: 16,
    fontSize: 16,
  },
  eyeButton: { paddingHorizontal: 14, paddingVertical: 14 },
  errorText: { color: '#FF8A80', fontSize: 13, marginBottom: 12 },
  button: {
    backgroundColor: '#00E676',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 24,
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#121212', fontSize: 18, fontWeight: 'bold' },
  linkText: { color: '#AAA', textAlign: 'center', fontSize: 14 },
});