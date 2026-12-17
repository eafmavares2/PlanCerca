import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Ellipse,
  G,
  Line,
  Polygon,
  Rect,
} from 'react-native-svg';
import { getExerciseAnimation } from '../data/exercise-animations';

const lerp = (a, b, t) => a + (b - a) * t;

const lerpPoint = (p1, p2, t) => {
  if (!p1 || !p2) return p1 || p2 || { x: 80, y: 60 };
  return { x: lerp(p1.x, p2.x, t), y: lerp(p1.y, p2.y, t) };
};

const computeEaseWithPause = (rawCycle) => {
  if (rawCycle < 0.42) {
    const p = rawCycle / 0.42;
    return 0.5 - 0.5 * Math.cos(p * Math.PI);
  }
  if (rawCycle < 0.58) {
    return 1;
  }
  const p = (rawCycle - 0.58) / 0.42;
  return 0.5 + 0.5 * Math.cos(p * Math.PI);
};

function interpolatePose(poseA, poseB, t) {
  const keys = Object.keys(poseA);
  const result = {};
  for (const key of keys) {
    result[key] = lerpPoint(poseA[key], poseB[key], t);
  }
  return result;
}

function Capsule({ a, b, width = 7, color = '#D5E0D9' }) {
  if (!a || !b) return null;
  return (
    <Line
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
    />
  );
}

function renderBackgroundEquipment(equipment, pose) {
  switch (equipment) {
    case 'bench':
      return (
        <G>
          <Line x1={34} y1={70} x2={96} y2={70} stroke="#4C5851" strokeWidth={6} strokeLinecap="round" />
          <Line x1={44} y1={73} x2={44} y2={104} stroke="#38423C" strokeWidth={4} />
          <Line x1={88} y1={73} x2={88} y2={104} stroke="#38423C" strokeWidth={4} />
        </G>
      );
    case 'incline_bench':
      return (
        <G>
          <Line x1={43} y1={51} x2={76} y2={79} stroke="#4C5851" strokeWidth={6} strokeLinecap="round" />
          <Line x1={76} y1={79} x2={96} y2={79} stroke="#4C5851" strokeWidth={6} strokeLinecap="round" />
          <Line x1={50} y1={58} x2={50} y2={104} stroke="#38423C" strokeWidth={4} />
          <Line x1={86} y1={81} x2={86} y2={104} stroke="#38423C" strokeWidth={4} />
        </G>
      );
    case 'bench_front':
      return (
        <G>
          <Rect x={69} y={28} width={22} height={48} rx={4} fill="#2A322E" stroke="#3D4842" strokeWidth={1.5} />
          <Line x1={80} y1={76} x2={80} y2={104} stroke="#38423C" strokeWidth={5} />
        </G>
      );
    case 'bench_row':
      return (
        <G>
          <Line x1={40} y1={72} x2={100} y2={72} stroke="#4C5851" strokeWidth={6} strokeLinecap="round" />
          <Line x1={48} y1={75} x2={48} y2={104} stroke="#38423C" strokeWidth={4} />
          <Line x1={92} y1={75} x2={92} y2={104} stroke="#38423C" strokeWidth={4} />
        </G>
      );
    case 'rear_bench':
      return (
        <G>
          <Rect x={24} y={74} width={30} height={7} rx={3} fill="#4C5851" />
          <Line x1={30} y1={81} x2={30} y2={104} stroke="#38423C" strokeWidth={4} />
          <Line x1={48} y1={81} x2={48} y2={104} stroke="#38423C" strokeWidth={4} />
        </G>
      );
    case 'dip_bars':
      return (
        <G>
          <Line x1={64} y1={58} x2={64} y2={104} stroke="#3E4943" strokeWidth={5} />
          <Line x1={52} y1={58} x2={84} y2={58} stroke="#6E7D75" strokeWidth={5} strokeLinecap="round" />
          <Line x1={54} y1={104} x2={82} y2={104} stroke="#3E4943" strokeWidth={4} />
        </G>
      );
    case 'pullup_bar':
      return (
        <G>
          <Line x1={26} y1={18} x2={26} y2={104} stroke="#38423C" strokeWidth={4} />
          <Line x1={134} y1={18} x2={134} y2={104} stroke="#38423C" strokeWidth={4} />
          <Line x1={24} y1={18} x2={136} y2={18} stroke="#7A8A81" strokeWidth={5} strokeLinecap="round" />
        </G>
      );
    case 'lat_pulldown':
      return (
        <G>
          <Line x1={80} y1={6} x2={80} y2={12} stroke="#4C5851" strokeWidth={5} />
          <Rect x={60} y={84} width={40} height={6} rx={3} fill="#4C5851" />
          <Line x1={80} y1={90} x2={80} y2={104} stroke="#38423C" strokeWidth={5} />
          <Line x1={80} y1={10} x2={80} y2={pose.handL.y} stroke="#38BDF8" strokeWidth={2} />
          <Line
            x1={pose.handL.x - 8}
            y1={pose.handL.y}
            x2={pose.handR.x + 8}
            y2={pose.handR.y}
            stroke="#9CB0A5"
            strokeWidth={4}
            strokeLinecap="round"
          />
        </G>
      );
    case 'cable_crossover':
      return (
        <G>
          <Line x1={14} y1={14} x2={14} y2={104} stroke="#3E4943" strokeWidth={5} />
          <Line x1={146} y1={14} x2={146} y2={104} stroke="#3E4943" strokeWidth={5} />
          <Circle cx={14} cy={20} r={4} fill="#6E7D75" />
          <Circle cx={146} cy={20} r={4} fill="#6E7D75" />
          <Line x1={14} y1={20} x2={pose.handL.x} y2={pose.handL.y} stroke="#38BDF8" strokeWidth={2} />
          <Line x1={146} y1={20} x2={pose.handR.x} y2={pose.handR.y} stroke="#38BDF8" strokeWidth={2} />
        </G>
      );
    case 'cable_high_right':
      return (
        <G>
          <Line x1={136} y1={14} x2={136} y2={104} stroke="#3E4943" strokeWidth={5} />
          <Line x1={124} y1={22} x2={138} y2={22} stroke="#5B6962" strokeWidth={4} />
          <Circle cx={132} cy={24} r={3.5} fill="#829289" />
          <Line x1={132} y1={24} x2={pose.hand.x} y2={pose.hand.y} stroke="#38BDF8" strokeWidth={2} />
        </G>
      );
    case 'cable_mid_right':
      return (
        <G>
          <Line x1={136} y1={34} x2={136} y2={104} stroke="#3E4943" strokeWidth={5} />
          <Line x1={114} y1={78} x2={114} y2={104} stroke="#4C5851" strokeWidth={4} />
          <Circle cx={132} cy={76} r={3.5} fill="#829289" />
          <Line x1={132} y1={76} x2={pose.hand.x} y2={pose.hand.y} stroke="#38BDF8" strokeWidth={2} />
        </G>
      );
    case 'leg_press': {
      const sledDx = 9;
      const sledDy = 14;
      return (
        <G>
          <Line x1={32} y1={58} x2={52} y2={88} stroke="#4C5851" strokeWidth={6} strokeLinecap="round" />
          <Line x1={52} y1={88} x2={68} y2={92} stroke="#4C5851" strokeWidth={6} strokeLinecap="round" />
          <Line x1={62} y1={96} x2={126} y2={46} stroke="#343D38" strokeWidth={4} />
          <Line
            x1={pose.ankle.x - sledDx + 6}
            y1={pose.ankle.y + sledDy - 4}
            x2={pose.ankle.x + sledDx - 2}
            y2={pose.ankle.y - sledDy + 2}
            stroke="#7A8A81"
            strokeWidth={6}
            strokeLinecap="round"
          />
          <Circle cx={pose.ankle.x + 12} cy={pose.ankle.y - 6} r={7} fill="#252C28" stroke="#6E7D75" strokeWidth={2} />
        </G>
      );
    }
    case 'leg_ext':
      return (
        <G>
          <Line x1={44} y1={42} x2={44} y2={72} stroke="#4C5851" strokeWidth={6} strokeLinecap="round" />
          <Line x1={44} y1={72} x2={82} y2={72} stroke="#4C5851" strokeWidth={6} strokeLinecap="round" />
          <Line x1={56} y1={74} x2={56} y2={104} stroke="#38423C" strokeWidth={4} />
          <Line x1={pose.knee.x} y1={pose.knee.y} x2={pose.ankle.x} y2={pose.ankle.y} stroke="#5B6962" strokeWidth={3} />
          <Circle cx={pose.ankle.x} cy={pose.ankle.y + 3} r={4.5} fill="#38BDF8" />
        </G>
      );
    case 'leg_curl':
      return (
        <G>
          <Line x1={38} y1={72} x2={100} y2={72} stroke="#4C5851" strokeWidth={6} strokeLinecap="round" />
          <Line x1={48} y1={75} x2={48} y2={104} stroke="#38423C" strokeWidth={4} />
          <Line x1={90} y1={75} x2={90} y2={104} stroke="#38423C" strokeWidth={4} />
          <Line x1={pose.knee.x} y1={pose.knee.y} x2={pose.ankle.x} y2={pose.ankle.y} stroke="#5B6962" strokeWidth={3} />
          <Circle cx={pose.ankle.x} cy={pose.ankle.y - 3} r={4.5} fill="#38BDF8" />
        </G>
      );
    case 'step':
      return (
        <G>
          <Rect x={64} y={97} width={22} height={7} rx={2} fill="#4C5851" />
        </G>
      );
    case 'mat':
      return (
        <G>
          <Line x1={22} y1={102} x2={132} y2={102} stroke="#284737" strokeWidth={4} strokeLinecap="round" />
        </G>
      );
    case 'ab_wheel':
      return (
        <G>
          <Line x1={20} y1={102} x2={136} y2={102} stroke="#284737" strokeWidth={4} strokeLinecap="round" />
        </G>
      );
    default:
      return null;
  }
}

function renderMuscleHighlightSide(highlight, pose, intensity) {
  const opacity = 0.35 + intensity * 0.55;
  const fill = '#00E676';

  switch (highlight) {
    case 'chest': {
      const m = lerpPoint(pose.shoulder, pose.hip, 0.25);
      return <Circle cx={m.x + 2} cy={m.y - 2} r={7} fill={fill} opacity={opacity} />;
    }
    case 'back': {
      const m = lerpPoint(pose.shoulder, pose.hip, 0.36);
      return <Ellipse cx={m.x - 2} cy={m.y - 2} rx={8} ry={5.5} fill={fill} opacity={opacity} />;
    }
    case 'quads': {
      const m = lerpPoint(pose.hip, pose.knee, 0.5);
      return <Ellipse cx={m.x + 2} cy={m.y - 1} rx={6} ry={7.5} fill={fill} opacity={opacity} />;
    }
    case 'hamstrings': {
      const m = lerpPoint(pose.hip, pose.knee, 0.5);
      return <Ellipse cx={m.x - 3} cy={m.y + 1} rx={5.5} ry={7.5} fill={fill} opacity={opacity} />;
    }
    case 'hamstrings_prone': {
      const m = lerpPoint(pose.hip, pose.knee, 0.5);
      return <Ellipse cx={m.x} cy={m.y - 3} rx={8} ry={5} fill={fill} opacity={opacity} />;
    }
    case 'glutes':
      return <Circle cx={pose.hip.x - 2} cy={pose.hip.y} r={8} fill={fill} opacity={opacity} />;
    case 'calves': {
      const m = lerpPoint(pose.knee, pose.ankle, 0.45);
      return <Ellipse cx={m.x - 3} cy={m.y} rx={4.5} ry={7} fill={fill} opacity={opacity} />;
    }
    case 'shoulders':
      return <Circle cx={pose.shoulder.x} cy={pose.shoulder.y} r={7.5} fill={fill} opacity={opacity} />;
    case 'biceps': {
      const m = lerpPoint(pose.shoulder, pose.elbow, 0.55);
      return <Circle cx={m.x + 2} cy={m.y} r={5.5} fill={fill} opacity={opacity} />;
    }
    case 'triceps': {
      const m = lerpPoint(pose.shoulder, pose.elbow, 0.5);
      return <Circle cx={m.x - 2} cy={m.y + 1} r={5.5} fill={fill} opacity={opacity} />;
    }
    case 'core': {
      const m = lerpPoint(pose.shoulder, pose.hip, 0.55);
      return <Ellipse cx={m.x} cy={m.y + 2} rx={8} ry={5} fill={fill} opacity={opacity} />;
    }
    default:
      return null;
  }
}

function renderMuscleHighlightFront(highlight, pose, intensity) {
  const opacity = 0.35 + intensity * 0.55;
  const fill = '#00E676';
  const chestX = (pose.shoulderL.x + pose.shoulderR.x) / 2;
  const chestY = (pose.shoulderL.y + pose.shoulderR.y) / 2 + 8;

  switch (highlight) {
    case 'chest':
      return <Ellipse cx={chestX} cy={chestY} rx={12} ry={6.5} fill={fill} opacity={opacity} />;
    case 'back':
      return (
        <G>
          <Ellipse cx={pose.shoulderL.x + 4} cy={pose.shoulderL.y + 14} rx={5.5} ry={10} fill={fill} opacity={opacity} />
          <Ellipse cx={pose.shoulderR.x - 4} cy={pose.shoulderR.y + 14} rx={5.5} ry={10} fill={fill} opacity={opacity} />
        </G>
      );
    case 'shoulders':
      return (
        <G>
          <Circle cx={pose.shoulderL.x} cy={pose.shoulderL.y} r={6.5} fill={fill} opacity={opacity} />
          <Circle cx={pose.shoulderR.x} cy={pose.shoulderR.y} r={6.5} fill={fill} opacity={opacity} />
        </G>
      );
    case 'traps':
      return (
        <Ellipse
          cx={chestX}
          cy={(pose.shoulderL.y + pose.shoulderR.y) / 2 - 2}
          rx={14}
          ry={5}
          fill={fill}
          opacity={opacity}
        />
      );
    default:
      return null;
  }
}

function renderSideGear(gear, equipment, pose) {
  if (equipment === 'ab_wheel') {
    return (
      <G>
        <Circle cx={pose.hand.x} cy={96} r={7.5} fill="#18201C" stroke="#00E676" strokeWidth={2.5} />
        <Circle cx={pose.hand.x} cy={96} r={2.2} fill="#E0ECE5" />
      </G>
    );
  }

  switch (gear) {
    case 'barbell':
    case 'barbell_heavy': {
      const r = gear === 'barbell_heavy' ? 9 : 7;
      return (
        <G>
          <Circle cx={pose.hand.x} cy={pose.hand.y} r={r} fill="#1A211E" stroke="#96A89E" strokeWidth={2.5} />
          <Circle cx={pose.hand.x} cy={pose.hand.y} r={2.2} fill="#00E676" />
        </G>
      );
    }
    case 'barbell_back':
      return (
        <G>
          <Circle cx={pose.shoulder.x - 1} cy={pose.shoulder.y - 2} r={7.5} fill="#1A211E" stroke="#96A89E" strokeWidth={2.5} />
          <Circle cx={pose.shoulder.x - 1} cy={pose.shoulder.y - 2} r={2.2} fill="#00E676" />
        </G>
      );
    case 'barbell_hip':
      return (
        <G>
          <Circle cx={pose.hip.x} cy={pose.hip.y - 2} r={8} fill="#1A211E" stroke="#96A89E" strokeWidth={2.5} />
          <Circle cx={pose.hip.x} cy={pose.hip.y - 2} r={2.2} fill="#00E676" />
        </G>
      );
    case 'dumbbell':
      return (
        <G>
          <Rect x={pose.hand.x - 7} y={pose.hand.y - 3.5} width={4.5} height={7} rx={1.5} fill="#829289" />
          <Line x1={pose.hand.x - 2.5} y1={pose.hand.y} x2={pose.hand.x + 2.5} y2={pose.hand.y} stroke="#CFDCD4" strokeWidth={2.5} />
          <Rect x={pose.hand.x + 2.5} y={pose.hand.y - 3.5} width={4.5} height={7} rx={1.5} fill="#829289" />
        </G>
      );
    case 'dumbbell_vertical':
      return (
        <G>
          <Rect x={pose.hand.x - 3.5} y={pose.hand.y - 7} width={7} height={4.5} rx={1.5} fill="#829289" />
          <Line x1={pose.hand.x} y1={pose.hand.y - 2.5} x2={pose.hand.x} y2={pose.hand.y + 2.5} stroke="#CFDCD4" strokeWidth={2.5} />
          <Rect x={pose.hand.x - 3.5} y={pose.hand.y + 2.5} width={7} height={4.5} rx={1.5} fill="#829289" />
        </G>
      );
    default:
      return null;
  }
}

function renderFrontGear(gear, pose) {
  switch (gear) {
    case 'barbell': {
      const leftX = Math.min(pose.handL.x, pose.handR.x) - 12;
      const rightX = Math.max(pose.handL.x, pose.handR.x) + 12;
      const y = (pose.handL.y + pose.handR.y) / 2;
      return (
        <G>
          <Line x1={leftX} y1={y} x2={rightX} y2={y} stroke="#CFDCD4" strokeWidth={2.5} />
          <Rect x={leftX - 3} y={y - 7} width={5} height={14} rx={1.5} fill="#829289" />
          <Rect x={rightX - 2} y={y - 7} width={5} height={14} rx={1.5} fill="#829289" />
        </G>
      );
    }
    case 'dumbbell':
      return (
        <G>
          {[pose.handL, pose.handR].map((h, i) => (
            <G key={`db-${i}`}>
              <Rect x={h.x - 6} y={h.y - 3.5} width={12} height={7} rx={2} fill="#829289" stroke="#1E2421" strokeWidth={1} />
            </G>
          ))}
        </G>
      );
    default:
      return null;
  }
}

export function ExerciseAnimation({
  name,
  muscleGroup = '',
  width = 260,
  height = 190,
  playing = true,
  speed = 1,
  showGuide = true,
  poseOverride = null,
}) {
  const anim = getExerciseAnimation(name, muscleGroup);
  const [phase, setPhase] = useState(poseOverride ?? 0);

  useEffect(() => {
    if (poseOverride !== null) {
      setPhase(poseOverride);
      return undefined;
    }
    if (!playing) {
      return undefined;
    }

    let rafId = null;
    let lastUpdate = 0;
    const startTs = Date.now();
    const duration = (anim.cycleMs || 2000) / Math.max(0.25, speed);

    const tick = (now) => {
      // Actualiza a ~30fps: súper fluido para un ejercicio lento y mínimo uso de CPU
      if (now - lastUpdate >= 32) {
        const rawCycle = ((Date.now() - startTs) % duration) / duration;
        setPhase(computeEaseWithPause(rawCycle));
        lastUpdate = now;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [anim.cycleMs, playing, speed, poseOverride]);

  const currentT = poseOverride !== null ? poseOverride : phase;
  const pose = interpolatePose(anim.poseA, anim.poseB, currentT);

  return (
    <View style={[styles.frame, { width, height }]}>
      <Svg width={width} height={height} viewBox="0 0 160 120">
        {/* Línea de suelo */}
        <Line x1={12} y1={104} x2={148} y2={104} stroke="#2E3531" strokeWidth={1.5} />

        {/* Guía punteada de dirección */}
        {showGuide && anim.guide ? (
          <Line
            x1={anim.guide.x1}
            y1={anim.guide.y1}
            x2={anim.guide.x2}
            y2={anim.guide.y2}
            stroke="#00E676"
            strokeWidth={1.8}
            strokeDasharray="3 3"
            opacity={0.45}
          />
        ) : null}

        {/* Equipo de fondo */}
        {renderBackgroundEquipment(anim.equipment, pose)}

        {anim.view === 'front' ? (
          <G>
            {/* Torso frontal */}
            <Polygon
              points={`${pose.shoulderL.x},${pose.shoulderL.y} ${pose.shoulderR.x},${pose.shoulderR.y} ${pose.hipR.x},${pose.hipR.y} ${pose.hipL.x},${pose.hipL.y}`}
              fill="#B9C7BF"
              stroke="#B9C7BF"
              strokeWidth={4}
              strokeLinejoin="round"
            />
            {renderMuscleHighlightFront(anim.highlight, pose, currentT)}

            {/* Piernas */}
            <Capsule a={pose.hipL} b={pose.kneeL} width={8} color="#9EAEA5" />
            <Capsule a={pose.kneeL} b={pose.ankleL} width={7} color="#9EAEA5" />
            <Capsule a={pose.hipR} b={pose.kneeR} width={8} color="#9EAEA5" />
            <Capsule a={pose.kneeR} b={pose.ankleR} width={7} color="#9EAEA5" />

            {/* Brazos */}
            <Capsule a={pose.shoulderL} b={pose.elbowL} width={6.5} color="#D8E3DC" />
            <Capsule a={pose.elbowL} b={pose.handL} width={5.8} color="#D8E3DC" />
            <Capsule a={pose.shoulderR} b={pose.elbowR} width={6.5} color="#D8E3DC" />
            <Capsule a={pose.elbowR} b={pose.handR} width={5.8} color="#D8E3DC" />

            {/* Cabeza */}
            <Circle cx={pose.head.x} cy={pose.head.y} r={6.8} fill="#E7EFEA" />

            {/* Pesas */}
            {renderFrontGear(anim.gear, pose)}
          </G>
        ) : (
          <G>
            {/* Extremidades lejanas (profundidad) */}
            {pose.farKnee && pose.farAnkle ? (
              <G>
                <Capsule a={pose.hip} b={pose.farKnee} width={7.5} color="#6D7A72" />
                <Capsule a={pose.farKnee} b={pose.farAnkle} width={6.5} color="#6D7A72" />
              </G>
            ) : null}
            {pose.farElbow && pose.farHand ? (
              <G>
                <Capsule a={pose.shoulder} b={pose.farElbow} width={5.8} color="#6D7A72" />
                <Capsule a={pose.farElbow} b={pose.farHand} width={5.2} color="#6D7A72" />
              </G>
            ) : null}

            {/* Cuerpo principal */}
            <Capsule a={pose.hip} b={pose.shoulder} width={11} color="#B5C4BC" />

            {/* Resaltado muscular dinámico */}
            {renderMuscleHighlightSide(anim.highlight, pose, currentT)}

            {/* Pierna principal + pie */}
            <Capsule a={pose.hip} b={pose.knee} width={8.5} color="#9FB0A6" />
            <Capsule a={pose.knee} b={pose.ankle} width={7.2} color="#9FB0A6" />
            <Line
              x1={pose.ankle.x}
              y1={pose.ankle.y + 1}
              x2={pose.ankle.x + 6}
              y2={pose.ankle.y + 2}
              stroke="#9FB0A6"
              strokeWidth={4.5}
              strokeLinecap="round"
            />

            {/* Brazo principal */}
            <Capsule a={pose.shoulder} b={pose.elbow} width={6.5} color="#DCE7E0" />
            <Capsule a={pose.elbow} b={pose.hand} width={5.6} color="#DCE7E0" />

            {/* Cabeza */}
            <Circle cx={pose.head.x} cy={pose.head.y} r={6.6} fill="#EAF1ED" />

            {/* Equipo en primer plano (barra, mancuernas, rueda) */}
            {renderSideGear(anim.gear, anim.equipment, pose)}
          </G>
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: '#121412',
    borderColor: '#2B322E',
    borderWidth: 1,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});