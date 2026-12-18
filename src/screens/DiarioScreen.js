import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Linking,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { RouteMiniMap } from '../components/RouteMiniMap';
import {
    confirmSession,
    deleteSession,
    disableAutoTracking,
    enableAutoTracking,
    getAutoTrackingStatus,
    loadDiarySessions,
    processAndPersistSessions,
    saveManualSession,
    startForegroundFallback,
    updateSessionType,
} from '../services/autoActivityTracker';
import {
    ACTIVITY_META,
    formatDayHeader,
    formatPendingSubtitle,
    formatSessionSubtitle,
    formatTimeEs,
    getDayKey,
} from '../utils/activityClassifier';
import {
    cancelarNotificacion,
    notificarAhora,
    notificarUnaVez,
} from '../utils/notificaciones';

const clampRatio = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(1, Math.max(0, num));
};

const showMessage = (title, message, buttons) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message, buttons);
};

function MiniRings({ stepsRatio = 0, pointsRatio = 0 }) {
  const size = 24;
  const center = size / 2;
  const rOuter = 9.5;
  const rInner = 6;
  const cOuter = 2 * Math.PI * rOuter;
  const cInner = 2 * Math.PI * rInner;
  const outerOffset = cOuter * (1 - clampRatio(stepsRatio));
  const innerOffset = cInner * (1 - clampRatio(pointsRatio));
  const rotateTransform = `rotate(-90 ${center} ${center})`;

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle cx={center} cy={center} r={rOuter} stroke="#26333A" strokeWidth={2.4} fill="none" />
      <Circle
        cx={center}
        cy={center}
        r={rOuter}
        stroke="#38BDF8"
        strokeWidth={2.4}
        fill="none"
        strokeDasharray={`${cOuter} ${cOuter}`}
        strokeDashoffset={outerOffset}
        strokeLinecap="round"
        transform={rotateTransform}
      />
      <Circle cx={center} cy={center} r={rInner} stroke="#1B3227" strokeWidth={2.4} fill="none" />
      <Circle
        cx={center}
        cy={center}
        r={rInner}
        stroke="#00E676"
        strokeWidth={2.4}
        fill="none"
        strokeDasharray={`${cInner} ${cInner}`}
        strokeDashoffset={innerOffset}
        strokeLinecap="round"
        transform={rotateTransform}
      />
    </Svg>
  );
}

export function DiarioScreen({
  todaySteps = 0,
  stepGoal = 8000,
  heartGoal = 30,
  onOpenProfile,
  onSessionsChange,
}) {
  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [tracking, setTracking] = useState({
    supported: true,
    running: false,
    savedEnabled: false,
  });
  const [fgRunning, setFgRunning] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Modales
  const [manualModalVisible, setManualModalVisible] = useState(false);
  const [manualType, setManualType] = useState('walking');
  const [manualMinutes, setManualMinutes] = useState('20');
  const [manualKm, setManualKm] = useState('');
  const [selectedSession, setSelectedSession] = useState(null);

  const fgWatcherRef = useRef(null);
  const onSessionsChangeRef = useRef(onSessionsChange);
  const activeSessionRef = useRef(null);

  useEffect(() => {
    onSessionsChangeRef.current = onSessionsChange;
  }, [onSessionsChange]);

  useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);

  const syncData = useCallback(async ({ forceFlush = false } = {}) => {
    setSyncing(true);
    try {
      const [{ sessions: updated, activeSession: live }, status] = await Promise.all([
        processAndPersistSessions({ forceFlush }),
        getAutoTrackingStatus(),
      ]);
      const list = Array.isArray(updated) && updated.length ? updated : await loadDiarySessions();
      const safeList = Array.isArray(list) ? list : [];
      const teniaActiva = Boolean(activeSessionRef.current);
      setSessions(safeList);
      setActiveSession(live || null);
      setTracking(status || { supported: false, running: false, savedEnabled: false });
      if (forceFlush && teniaActiva && !live && safeList.length > 0) {
        const masReciente = safeList[0];
        notificarAhora({
          id: 'actividad-guardada',
          titulo: 'Sesión guardada en el Diario',
          cuerpo: `${masReciente.title}: ${masReciente.durationMin || 0} min · ${masReciente.distanceKm || 0} km.`,
          data: { pantalla: 'diary' },
        }).catch(() => {});
      }
      onSessionsChangeRef.current?.(safeList);
    } catch (error) {
      showMessage('Error de sincronización', error?.message || 'No se pudo actualizar el Diario.');
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    syncData();
    return () => {
      fgWatcherRef.current?.remove?.();
      fgWatcherRef.current = null;
    };
  }, [syncData]);

  const isAutoActive = tracking.running || fgRunning;

  const handleToggleAuto = async () => {
    try {
      if (fgRunning && fgWatcherRef.current) {
        fgWatcherRef.current.remove();
        fgWatcherRef.current = null;
        setFgRunning(false);
        return;
      }

      if (tracking.running) {
        await disableAutoTracking();
        setTracking((prev) => ({ ...prev, running: false, savedEnabled: false }));
        return;
      }

      const res = await enableAutoTracking();
      if (res?.ok) {
        setTracking((prev) => ({ ...prev, running: true, savedEnabled: true }));
        notificarAhora({
          id: 'tracking-auto',
          titulo: 'Registro automático activo',
          cuerpo: 'FitYav detectará tus caminatas y recorridos en bicicleta.',
          data: { pantalla: 'diary' },
        }).catch(() => {});
        return;
      }

      if (res?.reason === 'unsupported_env') {
        const sub = await startForegroundFallback(({ sessions: updated, activeSession: live }) => {
          const safeList = Array.isArray(updated) ? updated : [];
          setSessions(safeList);
          setActiveSession(live || null);
          onSessionsChangeRef.current?.(safeList);
        });
        if (sub) {
          fgWatcherRef.current = sub;
          setFgRunning(true);
          showMessage(
            'Modo app abierta activo',
            'En este entorno no se permite rastreo en segundo plano. Registrará mientras la app esté abierta.'
          );
        } else {
          showMessage(
            'Permiso requerido',
            'Activa el permiso de ubicación para usar el registro automático.'
          );
        }
        return;
      }

      if (res?.reason === 'background_denied') {
        Alert.alert(
          'Permiso de ubicación',
          'Para detectar caminatas y paseos en bicicleta con la pantalla apagada, cambia Ubicación a "Permitir todo el tiempo" en Ajustes.',
          [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Abrir ajustes', onPress: () => Linking.openSettings() },
          ]
        );
        return;
      }

      showMessage(
        'Permiso requerido',
        'Activa el permiso de ubicación para usar el registro automático.'
      );
    } catch (error) {
      showMessage('Error', error?.message || 'No se pudo cambiar el estado del registro automático.');
    }
  };

  const todayKey = getDayKey(Date.now());

  const { pendingSession, groupedSections, todayPoints, totalTodaySteps } = useMemo(() => {
    const pendingList = sessions.filter((s) => s.status === 'pending');
    const pending = pendingList[0] || null;
    const confirmed = sessions.filter((s) => s.status !== 'pending');

    const todayConfirmed = confirmed.filter((s) => getDayKey(s.startedAt) === todayKey);
    const todayPendingPoints = pendingList
      .filter((s) => getDayKey(s.startedAt) === todayKey)
      .reduce((acc, s) => acc + (Number(s.cardioPoints) || 0), 0);

    const points = todayConfirmed.reduce((acc, s) => acc + (Number(s.cardioPoints) || 0), 0);
    const sessionSteps = todayConfirmed.reduce((acc, s) => acc + (Number(s.estimatedSteps) || 0), 0);

    const groups = {};
    for (const s of confirmed) {
      const k = getDayKey(s.startedAt);
      if (!groups[k]) groups[k] = [];
      groups[k].push(s);
    }
    const keys = Object.keys(groups).sort((a, b) => (a < b ? 1 : -1));
    const sections = keys.map((k) => ({ key: k, label: formatDayHeader(k), items: groups[k] }));

    return {
      pendingSession: pending,
      groupedSections: sections,
      todayPoints: points + todayPendingPoints,
      totalTodaySteps: Math.max(Number(todaySteps) || 0, sessionSteps),
    };
  }, [sessions, todayKey, todaySteps]);

  useEffect(() => {
    if (!pendingSession?.id) return;
    const label =
      ACTIVITY_META[pendingSession.type]?.shortLabel || 'actividad';
    notificarUnaVez({
      clave: `diario-pendiente-${pendingSession.id}`,
      id: 'actividad-pendiente',
      titulo: 'Actividad detectada',
      cuerpo: `Detectamos ${label} (${pendingSession.durationMin || 0} min). Entra al Diario para confirmarla.`,
      data: { pantalla: 'diary' },
    }).catch(() => {});
  }, [pendingSession]);

  const handleConfirmPending = async (id) => {
    try {
      const next = await confirmSession(id);
      const safeList = Array.isArray(next) ? next : [];
      setSessions(safeList);
      onSessionsChangeRef.current?.(safeList);
      await cancelarNotificacion('actividad-pendiente');
    } catch (error) {
      showMessage('Error', error?.message || 'No se pudo confirmar la sesión.');
    }
  };

  const handleChangeType = async (id, newType) => {
    try {
      const next = await updateSessionType(id, newType);
      const safeList = Array.isArray(next) ? next : [];
      setSessions(safeList);
      setSelectedSession(null);
      onSessionsChangeRef.current?.(safeList);
      if (pendingSession?.id === id) {
        await cancelarNotificacion('actividad-pendiente');
      }
    } catch (error) {
      showMessage('Error', error?.message || 'No se pudo actualizar el tipo de actividad.');
    }
  };

  const handleDelete = async (id) => {
    try {
      const next = await deleteSession(id);
      const safeList = Array.isArray(next) ? next : [];
      setSessions(safeList);
      setSelectedSession(null);
      onSessionsChangeRef.current?.(safeList);
    } catch (error) {
      showMessage('Error', error?.message || 'No se pudo descartar la sesión.');
    }
  };

  const handleSaveManual = async () => {
    const cleanMins = manualMinutes.trim();
    if (!/^\d+$/.test(cleanMins)) {
      showMessage('Duración inválida', 'Ingresa un número entero de minutos (al menos 1).');
      return;
    }
    const mins = Number(cleanMins);
    if (!Number.isFinite(mins) || mins <= 0) {
      showMessage('Duración inválida', 'Ingresa al menos 1 minuto.');
      return;
    }

    const cleanKm = manualKm.trim().replace(',', '.');
    let distanceKm = 0;
    if (cleanKm !== '') {
      if (!/^\d+(\.\d+)?$/.test(cleanKm)) {
        showMessage('Distancia inválida', 'Ingresa una distancia válida en km (ej. 1.5).');
        return;
      }
      distanceKm = Number(cleanKm);
    }

    try {
      const next = await saveManualSession({
        type: manualType,
        durationMin: mins,
        distanceKm,
      });
      const safeList = Array.isArray(next) ? next : [];
      setSessions(safeList);
      setManualModalVisible(false);
      setManualKm('');
      setManualMinutes('20');
      onSessionsChangeRef.current?.(safeList);
      const meta =
        ACTIVITY_META[manualType] || ACTIVITY_META.walking;
      notificarAhora({
        id: 'actividad-guardada',
        titulo: 'Actividad registrada',
        cuerpo: `${meta.label}: ${mins} min${distanceKm > 0 ? ` · ${distanceKm} km` : ''}.`,
        data: { pantalla: 'diary' },
      }).catch(() => {});
    } catch (error) {
      showMessage('Error', error?.message || 'No se pudo guardar la actividad.');
    }
  };

  return (
    <View style={styles.screen}>
      {/* Header estilo Google Fit */}
      <View style={styles.topRow}>
        <TouchableOpacity
          style={[
            styles.autoPill,
            isAutoActive ? styles.autoPillOn : styles.autoPillOff,
          ]}
          onPress={handleToggleAuto}
        >
          <View style={[styles.autoDot, isAutoActive && styles.autoDotOn]} />
          <Text style={[styles.autoPillText, isAutoActive && styles.autoPillTextOn]}>
            {isAutoActive ? 'Auto activo' : 'Activar auto'}
          </Text>
        </TouchableOpacity>

        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => syncData({ forceFlush: false })}
            accessibilityLabel="Sincronizar Diario"
          >
            {syncing ? (
              <ActivityIndicator size="small" color="#E4EBE6" />
            ) : (
              <Ionicons name="sync" size={22} color="#E4EBE6" />
            )}
          </TouchableOpacity>

          {onOpenProfile ? (
            <TouchableOpacity
              style={styles.avatarBtn}
              onPress={onOpenProfile}
              accessibilityRole="button"
              accessibilityLabel="Perfil"
            >
              <Ionicons name="person" size={18} color="#121412" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <Text style={styles.pageTitle}>Diario</Text>

      {/* Resumen Hoy */}
      <View style={styles.summaryBar}>
        <Text style={styles.summaryDay}>Hoy</Text>
        <View style={styles.summaryMetrics}>
          <View style={styles.metricChip}>
            <Ionicons name="footsteps-outline" size={14} color="#38BDF8" />
            <Text style={styles.metricText}>
              {totalTodaySteps.toLocaleString('es-EC')} pasos
            </Text>
          </View>
          <View style={styles.metricChip}>
            <Ionicons name="heart-outline" size={14} color="#00E676" />
            <Text style={styles.metricText}>{todayPoints} puntos</Text>
          </View>
          <MiniRings
            stepsRatio={totalTodaySteps / Math.max(1, Number(stepGoal) || 8000)}
            pointsRatio={todayPoints / Math.max(1, Number(heartGoal) || 30)}
          />
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Indicador de actividad en curso */}
        {activeSession ? (
          <View style={styles.liveCard}>
            <View style={styles.liveDot} />
            <View style={{ flex: 1 }}>
              <Text style={styles.liveTitle}>
                Detectando {ACTIVITY_META[activeSession.type]?.shortLabel || 'actividad'}...
              </Text>
              <Text style={styles.liveMeta}>
                {activeSession.distanceKm} km · {activeSession.durationMin} min
              </Text>
            </View>
            <TouchableOpacity
              style={styles.liveStopBtn}
              onPress={() => syncData({ forceFlush: true })}
            >
              <Text style={styles.liveStopText}>Guardar</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Tarjeta de confirmación estilo Google Fit */}
        {pendingSession ? (
          <View style={styles.confirmCard}>
            <View style={styles.confirmHeader}>
              <Ionicons name="heart" size={18} color="#00E676" />
              <Text style={styles.confirmQuestion}>
                ¿Esta sesión era{' '}
                {ACTIVITY_META[pendingSession.type]?.shortLabel || 'esta actividad'}?
              </Text>
            </View>

            <View style={styles.confirmMetaRow}>
              <Ionicons
                name={ACTIVITY_META[pendingSession.type]?.icon || 'walk'}
                size={15}
                color="#B8C2BC"
              />
              <Text style={styles.confirmMetaText}>
                {formatPendingSubtitle(pendingSession)}
              </Text>
              {pendingSession.cardioPoints > 0 ? (
                <View style={styles.pendingPointsWrap}>
                  <Ionicons name="play-forward" size={12} color="#00E676" />
                  <Text style={styles.pendingPointsText}>
                    {pendingSession.cardioPoints} puntos
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={styles.confirmActionBtn}
                onPress={() => setSelectedSession(pendingSession)}
              >
                <Text style={styles.confirmActionText}>No, lo corregiré</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmActionBtn}
                onPress={() => handleConfirmPending(pendingSession.id)}
              >
                <Text style={styles.confirmActionText}>Sí</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* Listado cronológico */}
        {groupedSections.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="compass-outline" size={34} color="#5B6962" />
            <Text style={styles.emptyTitle}>Aún no hay sesiones registradas</Text>
            <Text style={styles.emptyDesc}>
              Activa el registro automático para guardar tus caminatas y paseos en bicicleta, o agrega una sesión con el botón +.
            </Text>
          </View>
        ) : (
          groupedSections.map((section) => (
            <View key={section.key} style={styles.section}>
              {section.key !== todayKey ? (
                <Text style={styles.sectionLabel}>{section.label}</Text>
              ) : null}

              {section.items.map((item) => {
                const meta = ACTIVITY_META[item.type] || ACTIVITY_META.walking;
                const [primaryMeta, pointsMeta] = formatSessionSubtitle(item);

                return (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.sessionRow}
                    activeOpacity={0.78}
                    onPress={() => setSelectedSession(item)}
                  >
                    <View style={styles.sessionInfo}>
                      <View style={styles.timeRow}>
                        <Ionicons name={meta.icon} size={14} color="#B8C2BC" />
                        <Text style={styles.timeText}>{formatTimeEs(item.startedAt)}</Text>
                      </View>

                      <Text style={styles.sessionTitle}>{item.title}</Text>

                      <View style={styles.metricsLine}>
                        <Text style={styles.sessionMeta}>{primaryMeta}</Text>
                        {pointsMeta ? (
                          <>
                            <Text style={styles.sessionMeta}> · </Text>
                            <Ionicons name="heart-outline" size={13} color="#00E676" />
                            <Text style={styles.sessionMeta}> {pointsMeta}</Text>
                          </>
                        ) : null}
                      </View>
                    </View>

                    <RouteMiniMap
                      id={item.id}
                      route={item.route}
                      type={item.type}
                      size={66}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
          ))
        )}
      </ScrollView>

      {/* Botón flotante + */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setManualModalVisible(true)}
        accessibilityLabel="Registrar actividad manualmente"
      >
        <Ionicons name="add" size={30} color="#38BDF8" />
      </TouchableOpacity>

      {/* Modal: Corregir o ver detalle */}
      <Modal
        visible={Boolean(selectedSession)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedSession(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalPanel}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Detalle de sesión</Text>
              <TouchableOpacity onPress={() => setSelectedSession(null)}>
                <Ionicons name="close" size={22} color="#D5DDD8" />
              </TouchableOpacity>
            </View>

            {selectedSession ? (
              <>
                <View style={styles.detailMapWrap}>
                  <RouteMiniMap
                    id={`det_${selectedSession.id}`}
                    route={selectedSession.route}
                    type={selectedSession.type}
                    size={168}
                  />
                </View>

                <Text style={styles.detailTitle}>{selectedSession.title}</Text>
                <Text style={styles.detailSub}>
                  {formatTimeEs(selectedSession.startedAt)} · {selectedSession.durationMin} min ·{' '}
                  {selectedSession.distanceKm} km · {selectedSession.cardioPoints} puntos
                </Text>

                <Text style={styles.modalLabel}>Cambiar tipo de actividad</Text>
                <View style={styles.typeRow}>
                  {Object.entries(ACTIVITY_META).map(([key, info]) => {
                    const active = selectedSession.type === key;
                    return (
                      <TouchableOpacity
                        key={key}
                        style={[styles.typeChip, active && styles.typeChipActive]}
                        onPress={() => handleChangeType(selectedSession.id, key)}
                      >
                        <Ionicons
                          name={info.icon}
                          size={16}
                          color={active ? '#121212' : '#D5DDD8'}
                        />
                        <Text
                          style={[
                            styles.typeChipText,
                            active && styles.typeChipTextActive,
                          ]}
                        >
                          {info.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => handleDelete(selectedSession.id)}
                >
                  <Ionicons name="trash-outline" size={16} color="#F87171" />
                  <Text style={styles.deleteBtnText}>Descartar sesión</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Modal: Registro manual */}
      <Modal
        visible={manualModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setManualModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalPanel}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Agregar actividad</Text>
              <TouchableOpacity onPress={() => setManualModalVisible(false)}>
                <Ionicons name="close" size={22} color="#D5DDD8" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalLabel}>Actividad</Text>
            <View style={styles.typeRow}>
              {Object.entries(ACTIVITY_META).map(([key, info]) => {
                const active = manualType === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[styles.typeChip, active && styles.typeChipActive]}
                    onPress={() => setManualType(key)}
                  >
                    <Ionicons
                      name={info.icon}
                      size={16}
                      color={active ? '#121212' : '#D5DDD8'}
                    />
                    <Text
                      style={[styles.typeChipText, active && styles.typeChipTextActive]}
                    >
                      {info.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.inputRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalLabel}>Duración (min)</Text>
                <TextInput
                  style={styles.input}
                  value={manualMinutes}
                  onChangeText={setManualMinutes}
                  keyboardType="numeric"
                  placeholder="20"
                  placeholderTextColor="#66726B"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalLabel}>Distancia km (opc.)</Text>
                <TextInput
                  style={styles.input}
                  value={manualKm}
                  onChangeText={setManualKm}
                  keyboardType="decimal-pad"
                  placeholder="1.5"
                  placeholderTextColor="#66726B"
                />
              </View>
            </View>

            <TouchableOpacity style={styles.saveBtn} onPress={handleSaveManual}>
              <Text style={styles.saveBtnText}>Guardar en el Diario</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

export default DiarioScreen;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#121412',
    paddingTop: 14,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginBottom: 8,
  },
  autoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
  },
  autoPillOff: {
    backgroundColor: '#181B19',
    borderColor: '#2E3531',
  },
  autoPillOn: {
    backgroundColor: '#14291E',
    borderColor: '#00E676',
  },
  autoDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#6C7871',
  },
  autoDotOn: {
    backgroundColor: '#00E676',
  },
  autoPillText: {
    color: '#AEB8B2',
    fontSize: 11.5,
    fontWeight: '700',
  },
  autoPillTextOn: {
    color: '#00E676',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#38BDF8',
    borderWidth: 2,
    borderColor: '#1E2528',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageTitle: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '700',
    paddingHorizontal: 18,
    marginBottom: 14,
  },
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#222724',
  },
  summaryDay: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  summaryMetrics: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  metricChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metricText: {
    color: '#D7DFDA',
    fontSize: 13,
    fontWeight: '600',
  },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 96,
  },
  liveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#14291E',
    borderColor: '#00E676',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 14,
  },
  liveDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#00E676',
  },
  liveTitle: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  liveMeta: { color: '#9AE6B4', fontSize: 12, marginTop: 1 },
  liveStopBtn: {
    backgroundColor: '#00E676',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  liveStopText: { color: '#121212', fontSize: 12, fontWeight: '800' },

  // Tarjeta de confirmación estilo Google Fit
  confirmCard: {
    backgroundColor: '#181B19',
    borderColor: '#3A433E',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 18,
  },
  confirmHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  confirmQuestion: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  confirmMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
  },
  confirmMetaText: {
    color: '#B8C2BC',
    fontSize: 12.5,
  },
  pendingPointsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  pendingPointsText: {
    color: '#E1E8E4',
    fontSize: 12.5,
    fontWeight: '600',
  },
  confirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 22,
  },
  confirmActionBtn: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  confirmActionText: {
    color: '#7DD3FC',
    fontSize: 13.5,
    fontWeight: '700',
  },

  section: {
    marginBottom: 12,
  },
  sectionLabel: {
    color: '#88938C',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 8,
    marginBottom: 10,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1E2320',
  },
  sessionInfo: {
    flex: 1,
    gap: 4,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeText: {
    color: '#9AA39D',
    fontSize: 12.5,
    fontWeight: '500',
  },
  sessionTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  metricsLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  sessionMeta: {
    color: '#9AA39D',
    fontSize: 13,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 18,
    gap: 10,
  },
  emptyTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  emptyDesc: {
    color: '#88938C',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 22,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#222825',
    borderColor: '#3A433E',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },

  // Modales
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    padding: 18,
  },
  modalPanel: {
    backgroundColor: '#181B19',
    borderColor: '#343A36',
    borderWidth: 1,
    borderRadius: 14,
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  detailMapWrap: { alignItems: 'center', marginBottom: 12 },
  detailTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  detailSub: {
    color: '#9AA39D',
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  modalLabel: {
    color: '#9AA39D',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
  },
  typeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#121412',
    borderColor: '#2E3531',
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  typeChipActive: {
    backgroundColor: '#00E676',
    borderColor: '#00E676',
  },
  typeChipText: {
    color: '#D5DDD8',
    fontSize: 12.5,
    fontWeight: '700',
  },
  typeChipTextActive: {
    color: '#121212',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  input: {
    backgroundColor: '#121412',
    borderColor: '#3A433D',
    borderWidth: 1,
    borderRadius: 9,
    color: '#FFFFFF',
    fontSize: 14,
    paddingHorizontal: 12,
    height: 42,
  },
  saveBtn: {
    backgroundColor: '#00E676',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#121212',
    fontSize: 14,
    fontWeight: '800',
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 9,
    backgroundColor: '#281818',
    borderWidth: 1,
    borderColor: '#4F2424',
  },
  deleteBtnText: {
    color: '#F87171',
    fontSize: 13,
    fontWeight: '700',
  },
});