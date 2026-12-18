import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import LoginScreen from '@/screens/LoginScreen';
import { useAuth } from '@/context/AuthContext';
import { showAlert } from '@/utils/format';

export default function LoginRoute() {
  const router = useRouter();
  const { loginSuccess, logoutReason, clearLogoutReason } = useAuth();

  useEffect(() => {
    if (logoutReason === 'inactivity') {
      showAlert('Sesión cerrada', 'Tu sesión se cerró por inactividad. Inicia sesión nuevamente.');
      clearLogoutReason();
    } else if (logoutReason === 'expired') {
      showAlert('Sesión expirada', 'Tu token venció. Inicia sesión nuevamente.');
      clearLogoutReason();
    }
  }, [clearLogoutReason, logoutReason]);

  const navigation = {
    navigate: (screen: string) => {
      if (screen === 'Register') router.push('/(auth)/register' as never);
    },
    goBack: () => router.back(),
  };

  return <LoginScreen navigation={navigation} onLoginSuccess={loginSuccess} />;
}
