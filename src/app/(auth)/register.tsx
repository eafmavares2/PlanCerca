import { useRouter } from 'expo-router';
import RegisterScreen from '@/screens/RegisterScreen';

export default function RegisterRoute() {
  const router = useRouter();
  const navigation = {
    navigate: (screen: string) => {
      if (screen === 'Login') router.replace('/(auth)/login' as never);
    },
    goBack: () => router.back(),
  };
  return <RegisterScreen navigation={navigation} />;
}
