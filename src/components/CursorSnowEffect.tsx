'use client';

import { useEffect, useRef } from 'react';

type ParticleKind = 'crystal' | 'shard' | 'sparkle';

interface SnowBurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  age: number;
  life: number;
  kind: ParticleKind;
  spriteIdx: number;
  swayPhase: number;
  gravity: number;
  drag: number;
  alpha: number;
}

interface FrostRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  age: number;
  life: number;
}

function createSnowflakeSprite(
  size: number,
  variant: 0 | 1 | 2
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.42;

  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft icy outer glow
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.15);
  glow.addColorStop(0, 'rgba(235, 248, 255, 0.95)');
  glow.addColorStop(0.45, 'rgba(170, 224, 255, 0.35)');
  glow.addColorStop(1, 'rgba(140, 210, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = variant === 2 ? '#fff4cf' : '#eef8ff';
  ctx.lineWidth = variant === 1 ? 1.5 : 1.9;

  // 6-branch crystalline snowflake
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);

    // Inner chevron branches
    const b1 = r * 0.45;
    const arm1 = r * 0.24;
    ctx.moveTo(0, -b1);
    ctx.lineTo(-arm1, -b1 - arm1 * 0.72);
    ctx.moveTo(0, -b1);
    ctx.lineTo(arm1, -b1 - arm1 * 0.72);

    // Outer chevron branches for fuller crystal
    if (variant !== 1) {
      const b2 = r * 0.74;
      const arm2 = r * 0.19;
      ctx.moveTo(0, -b2);
      ctx.lineTo(-arm2, -b2 - arm2 * 0.65);
      ctx.moveTo(0, -b2);
      ctx.lineTo(arm2, -b2 - arm2 * 0.65);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Tiny core crystal dot
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
  ctx.fill();

  return canvas;
}

function createSparkleSprite(size: number, warm: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  if (warm) {
    grad.addColorStop(0, 'rgba(255, 250, 224, 1)');
    grad.addColorStop(0.35, 'rgba(255, 214, 110, 0.7)');
    grad.addColorStop(1, 'rgba(255, 190, 60, 0)');
  } else {
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.35, 'rgba(175, 228, 255, 0.75)');
    grad.addColorStop(1, 'rgba(120, 200, 255, 0)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return canvas;
}

/**
 * Full-screen pointer-events-none canvas overlay creating delicate crystalline
 * snowflakes on pointer movement and radial frost shatter bursts on click/tap.
 */
export default function CursorSnowEffect() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const crystalSprites = [
      createSnowflakeSprite(36, 0),
      createSnowflakeSprite(36, 1),
      createSnowflakeSprite(36, 2),
    ];
    const iceDotSprite = createSparkleSprite(24, false);
    const goldDotSprite = createSparkleSprite(24, true);

    const particles: SnowBurstParticle[] = [];
    const ripples: FrostRipple[] = [];
    const MAX_PARTICLES = 260;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize(): void {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.floor(width * dpr);
      canvas!.height = Math.floor(height * dpr);
      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();

    let rafId = 0;
    let lastTs = 0;
    let lastMoveX = -999;
    let lastMoveY = -999;

    function pushParticle(p: SnowBurstParticle): void {
      if (particles.length >= MAX_PARTICLES) {
        particles.shift();
      }
      particles.push(p);
      ensureLoopRunning();
    }

    function spawnMoveTrail(
      x: number,
      y: number,
      dx: number,
      dy: number
    ): void {
      const speed = Math.hypot(dx, dy);
      const count = speed > 28 ? 3 : 2;
      const nx = speed > 0.1 ? dx / speed : 0;
      const ny = speed > 0.1 ? dy / speed : 0;

      for (let i = 0; i < count; i++) {
        const isCrystal = i === 0 || Math.random() < 0.45;
        const spreadAngle = Math.random() * Math.PI * 2;
        const burst = 14 + Math.random() * 34;
        pushParticle({
          x: x + (Math.random() - 0.5) * 8,
          y: y + (Math.random() - 0.5) * 8,
          vx: Math.cos(spreadAngle) * burst - nx * 16,
          vy: Math.sin(spreadAngle) * burst - ny * 12 + 12,
          size: isCrystal ? 11 + Math.random() * 10 : 5 + Math.random() * 6,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 3.2,
          age: 0,
          life: isCrystal ? 0.65 + Math.random() * 0.45 : 0.45 + Math.random() * 0.35,
          kind: isCrystal ? 'crystal' : 'sparkle',
          spriteIdx: Math.floor(Math.random() * 3),
          swayPhase: Math.random() * Math.PI * 2,
          gravity: isCrystal ? 46 : 26,
          drag: 2.6,
          alpha: isCrystal ? 0.9 : 0.78,
        });
      }
    }

    function spawnClickShatter(x: number, y: number): void {
      // Delicate expanding frost shockwave ring
      ripples.push({
        x,
        y,
        radius: 6,
        maxRadius: 56 + Math.random() * 16,
        age: 0,
        life: 0.48,
      });

      // Radial burst of shattered snowflake crystals + micro frost shards
      const crystalCount = 12;
      for (let i = 0; i < crystalCount; i++) {
        const baseAngle = (i / crystalCount) * Math.PI * 2;
        const angle = baseAngle + (Math.random() - 0.5) * 0.35;
        const speed = 75 + Math.random() * 135;
        pushParticle({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 18,
          size: 13 + Math.random() * 13,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 6.5,
          age: 0,
          life: 0.75 + Math.random() * 0.55,
          kind: 'crystal',
          spriteIdx: i % 3,
          swayPhase: Math.random() * Math.PI * 2,
          gravity: 115,
          drag: 3.1,
          alpha: 0.98,
        });
      }

      // Fine frost shards & golden stardust glints
      const shardCount = 14;
      for (let i = 0; i < shardCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 45 + Math.random() * 165;
        const isWarm = i % 4 === 0;
        pushParticle({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 22,
          size: 5 + Math.random() * 7,
          rotation: angle,
          vRot: (Math.random() - 0.5) * 8,
          age: 0,
          life: 0.5 + Math.random() * 0.45,
          kind: isWarm ? 'sparkle' : 'shard',
          spriteIdx: isWarm ? 1 : 0,
          swayPhase: Math.random() * Math.PI * 2,
          gravity: 135,
          drag: 3.6,
          alpha: 0.95,
        });
      }

      ensureLoopRunning();
    }

    function handlePointerMove(e: PointerEvent): void {
      if (e.pointerType === 'touch') return;
      const x = e.clientX;
      const y = e.clientY;
      if (lastMoveX < -500) {
        lastMoveX = x;
        lastMoveY = y;
        return;
      }
      const dx = x - lastMoveX;
      const dy = y - lastMoveY;
      const dist = Math.hypot(dx, dy);
      if (dist >= 12) {
        spawnMoveTrail(x, y, dx, dy);
        lastMoveX = x;
        lastMoveY = y;
      }
    }

    function handlePointerDown(e: PointerEvent): void {
      spawnClickShatter(e.clientX, e.clientY);
    }

    function frame(ts: number): void {
      if (!lastTs) lastTs = ts;
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;

      ctx!.clearRect(0, 0, width, height);

      // Render frost ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.age += dt;
        if (r.age >= r.life) {
          ripples.splice(i, 1);
          continue;
        }
        const t = r.age / r.life;
        const eased = 1 - Math.pow(1 - t, 3);
        r.radius = 6 + (r.maxRadius - 6) * eased;
        const opacity = (1 - t) * 0.55;

        ctx!.save();
        ctx!.beginPath();
        ctx!.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx!.strokeStyle = `rgba(210, 240, 255, ${opacity.toFixed(3)})`;
        ctx!.lineWidth = 2 * (1 - t) + 0.5;
        ctx!.stroke();
        ctx!.restore();
      }

      // Render snow crystals, shards, and sparkles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.life) {
          particles.splice(i, 1);
          continue;
        }

        const t = p.age / p.life;
        const damping = Math.exp(-p.drag * dt);
        p.vx *= damping;
        p.vy = p.vy * damping + p.gravity * dt;
        p.x += (p.vx + Math.sin(p.age * 5.5 + p.swayPhase) * 14) * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRot * dt;

        // Smooth pop-in and crisp fade-out with subtle twinkle
        const fadeIn = Math.min(1, t / 0.12);
        const fadeOut = Math.pow(1 - t, 1.35);
        const twinkle = 0.85 + Math.sin(p.age * 16 + p.swayPhase) * 0.15;
        const alpha = p.alpha * fadeIn * fadeOut * twinkle;
        const scale = 0.65 + fadeIn * 0.35 - t * 0.35;

        ctx!.save();
        ctx!.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx!.translate(p.x, p.y);
        ctx!.rotate(p.rotation);

        if (p.kind === 'crystal') {
          const drawSize = p.size * scale;
          const sprite = crystalSprites[p.spriteIdx] || crystalSprites[0];
          ctx!.drawImage(
            sprite,
            -drawSize / 2,
            -drawSize / 2,
            drawSize,
            drawSize
          );
        } else if (p.kind === 'shard') {
          const w = p.size * scale * 1.1;
          const h = p.size * scale * 0.48;
          ctx!.fillStyle = '#e8f6ff';
          ctx!.beginPath();
          ctx!.moveTo(0, -h);
          ctx!.lineTo(w * 0.7, 0);
          ctx!.lineTo(0, h);
          ctx!.lineTo(-w * 0.7, 0);
          ctx!.closePath();
          ctx!.fill();
        } else {
          const drawSize = p.size * scale * 1.5;
          const sprite = p.spriteIdx === 1 ? goldDotSprite : iceDotSprite;
          ctx!.drawImage(
            sprite,
            -drawSize / 2,
            -drawSize / 2,
            drawSize,
            drawSize
          );
        }

        ctx!.restore();
      }

      if (particles.length > 0 || ripples.length > 0) {
        rafId = requestAnimationFrame(frame);
      } else {
        rafId = 0;
        lastTs = 0;
      }
    }

    function ensureLoopRunning(): void {
      if (!rafId) {
        lastTs = 0;
        rafId = requestAnimationFrame(frame);
      }
    }

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);

  return <canvas className="cursor-snow-canvas" ref={canvasRef} aria-hidden="true" />;
}

