
import AsyncStorage from '@react-native-async-storage/async-storage';

// Dirección IP de tu computadora.
const API_URL = 'http://192.168.100.7:5000/api';

// Debe coincidir con la clave utilizada en App.js.
const TOKEN_KEY = 'plancerca_token';

export const apiRequest = async (
  endpoint,
  method = 'GET',
  data = null
) => {
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY);

    const headers = {
      'Content-Type': 'application/json',
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_URL}${endpoint}`, {
      method,
      headers,
      ...(data !== null ? { body: JSON.stringify(data) } : {}),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || 'Error al comunicarse con el servidor'
      );
    }

    return result;

  } catch (error) {
    console.error('Error en la API:', error);
    throw error;
  }
};

// Obtener registros.
export const obtenerRegistros = async (tabla) => {
  return apiRequest(`/records/${tabla}`);
};

// Crear registro.
export const crearRegistro = async (tabla, datos) => {
  return apiRequest(`/records/${tabla}`, 'POST', datos);
};

// Actualizar registro.
export const actualizarRegistro = async (tabla, id, datos) => {
  return apiRequest(`/records/${tabla}/${id}`, 'PUT', datos);
};

// Eliminar registro.
export const eliminarRegistro = async (tabla, id) => {
  return apiRequest(`/records/${tabla}/${id}`, 'DELETE');
};

// Guardar token manualmente.
export const guardarToken = async (token) => {
  await AsyncStorage.setItem(TOKEN_KEY, token);
};

// Eliminar token.
export const eliminarToken = async () => {
  await AsyncStorage.removeItem(TOKEN_KEY);
};

export default apiRequest;
