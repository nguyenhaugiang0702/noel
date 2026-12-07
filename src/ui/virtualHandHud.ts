export type GesturePoseName =
  | 'FIST'
  | 'OPEN_FIVE'
  | 'PINCH_OPEN'
  | 'PINCH_CLOSE'
  | 'WAVE'
  | 'IDLE';

export interface VirtualHandVisualizer {
  setPose: (poseName: GesturePoseName, waveVelocity?: number) => void;
  draw: (dt: number) => void;
}

interface FingerSpec {
  bx: number;
  by: number;
  angle: number;
  len: number;
}

/**
 * Draws an animated glowing virtual hand on a 2D canvas to visualize the current gesture
 * (especially helpful when simulating hand gestures with the keyboard).
 */
export function createVirtualHandVisualizer(
  canvas: HTMLCanvasElement
): VirtualHandVisualizer {
  const ctx = canvas.getContext('2d');

  // Target joint openness [thumb, index, middle, ring, pinky] in range [0..1]
  const targetFingers = [0.2, 0.2, 0.2, 0.2, 0.2];
  const currentFingers = [0.2, 0.2, 0.2, 0.2, 0.2];
  let targetTilt = 0;
  let currentTilt = 0;
  let pinchHighlight = false;
  let activeColor = '#ffd166';

  function setTargets(arr: [number, number, number, number, number]): void {
    for (let i = 0; i < 5; i++) targetFingers[i] = arr[i];
  }

  function setPose(poseName: GesturePoseName, waveVelocity = 0): void {
    pinchHighlight = false;
    switch (poseName) {
      case 'FIST':
        setTargets([0.1, 0.08, 0.08, 0.08, 0.08]);
        activeColor = '#ff6b6b';
        break;
      case 'OPEN_FIVE':
        setTargets([1.0, 1.0, 1.0, 1.0, 1.0]);
        activeColor = '#4cc9f0';
        break;
      case 'PINCH_OPEN':
        setTargets([0.95, 0.95, 0.12, 0.12, 0.12]);
        activeColor = '#ffd166';
        pinchHighlight = true;
        break;
      case 'PINCH_CLOSE':
        setTargets([0.42, 0.42, 0.12, 0.12, 0.12]);
        activeColor = '#80ed99';
        pinchHighlight = true;
        break;
      case 'WAVE':
        setTargets([0.85, 0.9, 0.9, 0.9, 0.9]);
        activeColor = '#ffbe0b';
        break;
      default:
        setTargets([0.55, 0.65, 0.55, 0.5, 0.45]);
        activeColor = '#ffd166';
    }
    targetTilt = Math.max(-0.45, Math.min(0.45, waveVelocity * 0.18));
  }

  function draw(dt: number): void {
    if (!ctx) return;

    const alpha = 1 - Math.exp(-12 * dt);
    for (let i = 0; i < 5; i++) {
      currentFingers[i] += (targetFingers[i] - currentFingers[i]) * alpha;
    }
    currentTilt += (targetTilt - currentTilt) * alpha;
    targetTilt *= Math.exp(-4 * dt);

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2, h * 0.68);
    ctx.rotate(currentTilt);

    // Palm glow
    const grad = ctx.createRadialGradient(0, -10, 4, 0, -10, 48);
    grad.addColorStop(0, `${activeColor}44`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, -10, 48, 0, Math.PI * 2);
    ctx.fill();

    // Palm body
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.strokeStyle = activeColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-22, -20, 44, 40, 12);
    ctx.fill();
    ctx.stroke();

    const fingerSpecs: FingerSpec[] = [
      { bx: -21, by: -4, angle: -0.78, len: 30 },
      { bx: -14, by: -20, angle: -0.18, len: 38 },
      { bx: -4, by: -22, angle: -0.02, len: 42 },
      { bx: 6, by: -21, angle: 0.14, len: 38 },
      { bx: 16, by: -18, angle: 0.3, len: 31 },
    ];

    const tips: Array<{ x: number; y: number }> = [];

    fingerSpecs.forEach((f, idx) => {
      const open = currentFingers[idx];
      const extLen = 10 + open * f.len;
      let angle = f.angle;
      if (pinchHighlight && open < 0.6 && (idx === 0 || idx === 1)) {
        angle = idx === 0 ? -0.35 : -0.32;
      }

      const tx = f.bx + Math.sin(angle) * extLen;
      const ty = f.by - Math.cos(angle) * extLen;
      tips.push({ x: tx, y: ty });

      ctx.strokeStyle = pinchHighlight && idx <= 1 ? '#ffffff' : activeColor;
      ctx.lineWidth = idx <= 1 && pinchHighlight ? 4.5 : 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(f.bx, f.by);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      ctx.fillStyle = idx <= 1 && pinchHighlight ? '#ffffff' : activeColor;
      ctx.beginPath();
      ctx.arc(tx, ty, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });

    if (pinchHighlight && tips.length >= 2) {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tips[0].x, tips[0].y);
      ctx.lineTo(tips[1].x, tips[1].y);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  return { setPose, draw };
}

