import { useRouter } from 'expo-router';
import ProfileScreen from '@/screens/ProfileScreen';
import { useAuth } from '@/context/AuthContext';

export default function ProfileRoute() {
  const router = useRouter();
  const { session, logout, userUpdated } = useAuth();
  const navigation = {
    navigate: (screen: string, params?: Record<string, unknown>) => {
      if (screen === 'Home') {
        router.push({
          pathname: '/(app)',
          params: params as never,
        });
      }
    },
    goBack: () => router.back(),
  };
  return (
    <ProfileScreen
      navigation={navigation}
      onLogout={() => logout('manual')}
      session={session}
      onUserUpdated={userUpdated}
    />
  );
}
