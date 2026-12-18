import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  clearSession,
  getStoredSession,
  saveSession,
  setOnUnauthorized,
  updateStoredUser,
} from './services/api';
import HomeScreen from './screens/HomeScreen';
import LoginScreen from './screens/LoginScreen';
import ProfileScreen from './screens/ProfileScreen';
import RegisterScreen from './screens/RegisterScreen';
import { cancelarTodasNotificaciones } from './utils/notificaciones';

const Stack = createNativeStackNavigator();

function LoadingScreen() {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#121212',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <StatusBar style="light" />
      <ActivityIndicator size="large" color="#00E676" />
    </View>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [loadingSession, setLoadingSession] = useState(true);

  const handleLogout = useCallback(async () => {
    try {
      await cancelarTodasNotificaciones();
      await clearSession();
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    } finally {
      setSession(null);
    }
  }, []);

  const handleLoginSuccess = useCallback(async (data) => {
    const nextSession = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || null,
      user: data.user,
    };

    await saveSession(nextSession);
    setSession(nextSession);
  }, []);

  const handleUserUpdated = useCallback(async (partialUser) => {
    try {
      const merged = await updateStoredUser({
        ...partialUser,
        ...(partialUser?.name ? { user_metadata: { full_name: partialUser.name } } : {}),
      });
      setSession((prev) => (prev ? { ...prev, user: merged } : prev));
    } catch (error) {
      console.error('Error al actualizar usuario local:', error);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    setOnUnauthorized(() => {
      if (mounted) setSession(null);
    });

    const loadSession = async () => {
      try {
        const saved = await getStoredSession();
        if (mounted && saved) setSession(saved);
      } catch (error) {
        console.error('Error al recuperar la sesión:', error);
      } finally {
        if (mounted) setLoadingSession(false);
      }
    };

    loadSession();

    return () => {
      mounted = false;
      setOnUnauthorized(null);
    };
  }, []);

  return (
    <SafeAreaProvider>
      {loadingSession ? (
        <LoadingScreen />
      ) : (
        <NavigationContainer>
          <StatusBar style="light" />
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            {session ? (
              <>
                <Stack.Screen name="Home">
                  {(props) => (
                    <HomeScreen {...props} session={session} />
                  )}
                </Stack.Screen>
                <Stack.Screen name="Profile">
                  {(props) => (
                    <ProfileScreen
                      {...props}
                      session={session}
                      onLogout={handleLogout}
                      onUserUpdated={handleUserUpdated}
                    />
                  )}
                </Stack.Screen>
              </>
            ) : (
              <>
                <Stack.Screen name="Login">
                  {(props) => (
                    <LoginScreen {...props} onLoginSuccess={handleLoginSuccess} />
                  )}
                </Stack.Screen>
                <Stack.Screen name="Register" component={RegisterScreen} />
              </>
            )}
          </Stack.Navigator>
        </NavigationContainer>
      )}
    </SafeAreaProvider>
  );
}