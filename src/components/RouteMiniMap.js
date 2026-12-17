import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Line,
  Path,
  Polyline,
  Rect,
} from 'react-native-svg';

function hashSeed(str = '') {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function projectRoute(route, size) {
  if (!route || route.length < 2) return '';
  const lats = route.map((p) => p.lat);
  const lngs = route.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const spanLat = Math.max(maxLat - minLat, 0.0005);
  const spanLng = Math.max(maxLng - minLng, 0.0005);
  const scale = Math.min((size * 0.62) / spanLng, (size * 0.62) / spanLat);
  const centerLat = (minLat + maxLat) / 2;
  const centerLng = (minLng + maxLng) / 2;
  const half = size / 2;

  return route
    .map((p) => {
      const x = half + (p.lng - centerLng) * scale;
      const y = half - (p.lat - centerLat) * scale;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export function RouteMiniMap({
  id,
  route = [],
  type = 'walking',
  size = 64,
}) {
  const safeId = useMemo(
    () => `rm_${String(id || 'def').replace(/[^a-zA-Z0-9]/g, '')}_${size}`,
    [id, size]
  );
  const seed = useMemo(() => hashSeed(String(id || '')), [id]);
  const accent = type === 'cycling' ? '#00E676' : type === 'running' ? '#F59E0B' : '#38BDF8';
  const pointsAttr = useMemo(() => projectRoute(route, size), [route, size]);
  const r = size / 2;
  const angle = (seed % 45) - 22;

  const firstPt = pointsAttr ? pointsAttr.split(' ')[0].split(',').map(Number) : null;
  const lastPts = pointsAttr ? pointsAttr.split(' ') : [];
  const lastPt = lastPts.length ? lastPts[lastPts.length - 1].split(',').map(Number) : null;

  return (
    <View style={{ width: size, height: size, borderRadius: r, overflow: 'hidden' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Defs>
          <ClipPath id={safeId}>
            <Circle cx={r} cy={r} r={r - 0.5} />
          </ClipPath>
        </Defs>

        <G clipPath={`url(#${safeId})`}>
          {/* Base del mapa oscuro */}
          <Rect x={0} y={0} width={size} height={size} fill="#1E2321" />

          {/* Parque / cuerpo de agua sutil */}
          <Path
            d={`M ${-4} ${size * 0.65} Q ${size * 0.3} ${size * 0.48} ${size * 0.55} ${size * 0.72} T ${size + 6} ${size * 0.62} L ${size + 6} ${size + 6} L -4 ${size + 6} Z`}
            fill="#1A2C26"
          />

          {/* Cuadrícula urbana girada por sesión */}
          <G transform={`rotate(${angle} ${r} ${r})`}>
            {[0.2, 0.4, 0.6, 0.8].map((f) => (
              <Line
                key={`h-${f}`}
                x1={-10}
                y1={size * f}
                x2={size + 10}
                y2={size * f}
                stroke="#2E3633"
                strokeWidth={f === 0.4 ? 2.2 : 1.1}
              />
            ))}
            {[0.25, 0.5, 0.75].map((f) => (
              <Line
                key={`v-${f}`}
                x1={size * f}
                y1={-10}
                x2={size * f}
                y2={size + 10}
                stroke="#2E3633"
                strokeWidth={f === 0.5 ? 2.1 : 1.1}
              />
            ))}
          </G>

          {/* Trazo GPS real o pin central cuando no hubo coordenadas */}
          {pointsAttr ? (
            <G>
              <Polyline
                points={pointsAttr}
                fill="none"
                stroke={accent}
                strokeWidth={Math.max(2.4, size * 0.045)}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {firstPt ? <Circle cx={firstPt[0]} cy={firstPt[1]} r={Math.max(2.2, size * 0.036)} fill="#FFFFFF" /> : null}
              {lastPt ? <Circle cx={lastPt[0]} cy={lastPt[1]} r={Math.max(2.8, size * 0.045)} fill={accent} /> : null}
            </G>
          ) : (
            <G>
              <Circle cx={r} cy={r} r={size * 0.16} fill={accent} opacity={0.18} />
              <Circle cx={r} cy={r} r={size * 0.08} fill={accent} />
            </G>
          )}
        </G>

        <Circle cx={r} cy={r} r={r - 0.75} fill="none" stroke="#313935" strokeWidth={1.2} />
      </Svg>
    </View>
  );
}