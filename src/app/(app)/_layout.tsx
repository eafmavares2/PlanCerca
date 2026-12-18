import { Redirect, Stack } from 'expo-router';
import { useAuth } from '@/context/AuthContext';

export default function AppLayout() {
  const { session } = useAuth();
  if (!session) return <Redirect href={'/(auth)/login' as never} />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
