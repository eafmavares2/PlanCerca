import { useLocalSearchParams, useRouter } from 'expo-router';
import HomeScreen from '@/screens/HomeScreen';
import { useAuth } from '@/context/AuthContext';

export default function HomeRoute() {
  const router = useRouter();
  const { session } = useAuth();
  const params = useLocalSearchParams();
  const navigation = {
    navigate: (screen: string) => {
      if (screen === 'Profile') router.push('/(app)/profile' as never);
    },
    setParams: (nextParams: Record<string, unknown>) => {
      router.setParams(nextParams as never);
    },
    goBack: () => router.back(),
  };
  return (
    <HomeScreen
      navigation={navigation}
      route={{
        params: {
          ...params,
          openOnboarding:
            Array.isArray(params.openOnboarding)
              ? params.openOnboarding.includes('true')
              : params.openOnboarding === 'true',
        },
      }}
      session={session}
    />
  );
}
