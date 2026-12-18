import { Alert, Platform } from 'react-native';

const PURE_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const INT_REGEX = /^\d+$/;
const SIGNED_INT_REGEX = /^-?\d+$/;
const DEC_REGEX = /^\d+(\.\d+)?$/;
const SIGNED_DEC_REGEX = /^-?\d+(\.\d+)?$/;

export const parseDateSafe = (value) => {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  const raw = String(value).trim();
  const dateOnlyMatch = raw.match(PURE_DATE_REGEX);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    return new Date(Number(y), Number(m) - 1, Number(d));
  }

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const getLocalDateString = (date = new Date()) => {
  const parsed = parseDateSafe(date) || new Date();
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const isSameLocalDate = (isoTimestamp, targetDateStr = getLocalDateString()) => {
  const parsed = parseDateSafe(isoTimestamp);
  if (!parsed) return false;
  return getLocalDateString(parsed) === targetDateStr;
};

export const formatShortLocalDate = (
  isoTimestamp,
  { includeYear = false, includeYearIfDifferent = false } = {}
) => {
  const parsed = parseDateSafe(isoTimestamp);
  if (!parsed) return '';

  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const showYear =
    includeYear ||
    (includeYearIfDifferent && parsed.getFullYear() !== new Date().getFullYear());

  if (showYear) {
    return `${day}/${month}/${String(parsed.getFullYear()).slice(-2)}`;
  }
  return `${day}/${month}`;
};

export const formatReadableDate = (dateValue = new Date()) => {
  const parsed = parseDateSafe(dateValue) || new Date();
  const formatted = parsed.toLocaleDateString('es-EC', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1).replace(/\./g, '');
};

export const formatNumber = (value, decimals = null) => {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0';
  if (decimals !== null) {
    return num.toLocaleString('es-EC', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }
  return num.toLocaleString('es-EC');
};

export const parseStrictDecimal = (value, { allowNegative = false } = {}) => {
  const raw = String(value ?? '').trim();
  if (raw === '') return { valid: true, value: 0 };

  const normalized = raw.replace(',', '.');
  const pattern = allowNegative ? SIGNED_DEC_REGEX : DEC_REGEX;
  if (!pattern.test(normalized)) {
    return { valid: false, value: 0 };
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return { valid: false, value: 0 };
  return { valid: true, value: num };
};

export const parseStrictInteger = (value, { allowNegative = false } = {}) => {
  const raw = String(value ?? '').trim();
  if (raw === '') return { valid: true, value: 0 };

  const pattern = allowNegative ? SIGNED_INT_REGEX : INT_REGEX;
  if (!pattern.test(raw)) {
    return { valid: false, value: 0 };
  }

  const num = Number(raw);
  if (!Number.isSafeInteger(num)) return { valid: false, value: 0 };
  return { valid: true, value: num };
};

export const parseDecimal = (value) => {
  const res = parseStrictDecimal(value);
  return res.valid ? res.value : 0;
};

export const parseInteger = (value) => {
  const res = parseStrictInteger(value);
  return res.valid ? res.value : 0;
};

export const showAlert = (title, message, onOk, buttonText = 'Aceptar') => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(title ? `${title}\n\n${message}` : String(message || ''));
    }
    if (typeof onOk === 'function') onOk();
    return;
  }

  Alert.alert(title, message, [{ text: buttonText, onPress: onOk }]);
};

export const showConfirm = (
  title,
  message,
  onConfirm,
  { confirmText = 'Confirmar', cancelText = 'Cancelar', destructive = false } = {}
) => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      const accepted = window.confirm(title ? `${title}\n\n${message}` : String(message || ''));
      if (accepted && typeof onConfirm === 'function') onConfirm();
    }
    return;
  }

  Alert.alert(title, message, [
    { text: cancelText, style: 'cancel' },
    {
      text: confirmText,
      style: destructive ? 'destructive' : 'default',
      onPress: onConfirm,
    },
  ]);
};