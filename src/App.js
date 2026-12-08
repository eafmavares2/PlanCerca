
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import LoginScreen from './screens/LoginScreen';
import RegisterScreen from './screens/RegisterScreen';
import HomeScreen from './screens/HomeScreen';

const Stack = createNativeStackNavigator();

const TOKEN_KEY = 'plancerca_token';
const USER_KEY = 'plancerca_user';

export default function App() {
  const [session, setSession] = useState(null);
  const [loadingSession, setLoadingSession] = useState(true);

  // Recuperar la sesión almacenada en el celular.
  useEffect(() => {
    const cargarSesion = async () => {
      try {
        const token = await AsyncStorage.getItem(TOKEN_KEY);
        const userData = await AsyncStorage.getItem(USER_KEY);

        if (token && userData) {
          setSession({
            access_token: token,
            user: JSON.parse(userData),
          });
        }
      } catch (error) {
        console.error('Error al recuperar la sesión:', error);
      } finally {
        setLoadingSession(false);
      }
    };

    cargarSesion();
  }, []);

  // Guardar la sesión después de iniciar sesión con Flask.
  const handleLoginSuccess = async (data) => {
    try {
      await AsyncStorage.setItem(TOKEN_KEY, data.access_token);
      await AsyncStorage.setItem(USER_KEY, JSON.stringify(data.user));

      setSession({
        access_token: data.access_token,
        user: data.user,
      });
    } catch (error) {
      console.error('Error al guardar la sesión:', error);
    }
  };

  // Cerrar sesión y eliminar los datos almacenados.
  const handleLogout = async () => {
    try {
      await AsyncStorage.removeItem(TOKEN_KEY);
      await AsyncStorage.removeItem(USER_KEY);
      setSession(null);
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  };

  if (loadingSession) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: '#121212',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <ActivityIndicator size="large" color="#00E676" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <StatusBar style="light" />

      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {session ? (
          <Stack.Screen name="Home">
            {(props) => (
              <HomeScreen
                {...props}
                session={session}
                onLogout={handleLogout}
              />
            )}
          </Stack.Screen>
        ) : (
          <>
            <Stack.Screen name="Login">
              {(props) => (
                <LoginScreen
                  {...props}
                  onLoginSuccess={handleLoginSuccess}
                />
              )}
            </Stack.Screen>

            <Stack.Screen name="Register">
              {(props) => (
                <RegisterScreen {...props} />
              )}
            </Stack.Screen>
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
