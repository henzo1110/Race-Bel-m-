export interface GarageStageOptions {
  W: number;
  H: number;
  platformCenterX: number;
  platformCenterY: number; // ground contact line where car tires rest
  time: number;
  neonColor: string;
  carColor: string;
  turntableAngle: number;
  flashPulse: number; // 0..1 when installing a new part
}

export function drawNfsGarageStage(ctx: CanvasRenderingContext2D, opts: GarageStageOptions): void {
  const { W, H, platformCenterX: cx, platformCenterY: cy, time, neonColor, carColor, turntableAngle, flashPulse } = opts;

  const accentHex = neonColor || '#f59e0b';
  const rimGlow = neonColor || '#38bdf8';

  // 1. Deep Underground NFS Workshop Backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0.0, '#090b16');
  bg.addColorStop(0.45, '#13172b');
  bg.addColorStop(0.75, '#0e1120');
  bg.addColorStop(1.0, '#070810');
  ctx.fillStyle = bg;
  ctx.fillRect(-16, -16, W + 32, H + 32);

  // Subtle industrial wall panels & vertical light pillars (classic Underground 2 vibe!)
  const horizonY = cy - 42;
  ctx.fillStyle = '#181e36';
  ctx.fillRect(0, 0, W, horizonY);

  // Vertical ribbed steel wall seams
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 2;
  for (let wx = 0; wx < W; wx += 74) {
    ctx.beginPath();
    ctx.moveTo(wx, 0);
    ctx.lineTo(wx, horizonY);
    ctx.stroke();
  }

  // Horizontal dark workshop beams + glowing neon strip fixtures on back wall
  const beamY = Math.max(46, horizonY * 0.24);
  ctx.fillStyle = '#0c1020';
  ctx.fillRect(0, beamY, W, 16);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.strokeRect(0, beamY, W, 16);

  // Glowing side LED vertical tubes framing the showroom bay
  const pillarOffsets = [-0.36, -0.22, 0.22, 0.36];
  pillarOffsets.forEach((rel, idx) => {
    const px = cx + W * rel;
    const tubeCol = idx === 1 || idx === 2 ? rimGlow : '#f59e0b';
    // Pillar column
    ctx.fillStyle = '#0b0e1b';
    ctx.fillRect(px - 18, 0, 36, horizonY + 18);
    // Glowing neon tube edge
    ctx.save();
    ctx.globalAlpha = 0.22 + Math.sin(time * 2 + idx) * 0.05;
    ctx.fillStyle = tubeCol;
    ctx.fillRect(px - 10, 22, 20, horizonY - 24);
    ctx.globalAlpha = 0.92;
    ctx.fillRect(px - 2, 28, 4, horizonY - 36);
    ctx.restore();
  });

  // 2. Workshop Concrete Floor with subtle radial perspective grid
  const floorGrad = ctx.createLinearGradient(0, horizonY, 0, H);
  floorGrad.addColorStop(0, '#14192e');
  floorGrad.addColorStop(0.45, '#1d243f');
  floorGrad.addColorStop(1, '#0b0d17');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, horizonY, W, H - horizonY + 20);

  // Diagonal hazard stripe painted on the floor framing the bay edge
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, horizonY, W, 10);
  ctx.clip();
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, horizonY, W, 10);
  ctx.fillStyle = '#090b14';
  for (let hx = -20; hx < W + 40; hx += 28) {
    ctx.beginPath();
    ctx.moveTo(hx, horizonY + 10);
    ctx.lineTo(hx + 10, horizonY);
    ctx.lineTo(hx + 22, horizonY);
    ctx.lineTo(hx + 12, horizonY + 10);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Floor subtle reflections of the wall tubes
  pillarOffsets.forEach((rel, idx) => {
    const px = cx + W * rel;
    const tubeCol = idx === 1 || idx === 2 ? rimGlow : '#f59e0b';
    const rg = ctx.createLinearGradient(px, horizonY + 10, px, H);
    rg.addColorStop(0, `${tubeCol}33`);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(px - 14, horizonY + 10, 28, H - horizonY);
  });

  // 3. Soft Volumetric Overhead Spotlight Cones illuminating the turntable & car
  ctx.save();
  const coneGrad = ctx.createLinearGradient(cx, 0, cx, cy + 30);
  coneGrad.addColorStop(0, 'rgba(226, 232, 255, 0.24)');
  coneGrad.addColorStop(0.55, 'rgba(186, 230, 253, 0.08)');
  coneGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 86, 0);
  ctx.lineTo(cx + 86, 0);
  ctx.lineTo(cx + Math.min(W * 0.36, 360), cy + 28);
  ctx.lineTo(cx - Math.min(W * 0.36, 360), cy + 28);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 4. HUGE ICONIC CIRCULAR TURNTABLE PLATFORM (Plataforma Redonda!)
  const rx = Math.min(W * 0.36, Math.max(210, H * 0.72));
  const ry = Math.min(48, Math.max(26, H * 0.1));
  const discH = Math.max(16, H * 0.044);
  const discY = cy + 6;

  // Ground ambient shadow directly beneath the turntable pedestal
  ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
  ctx.beginPath();
  ctx.ellipse(cx, discY + discH + 4, rx + 26, ry + 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle colored halo radiating around the circular platform onto the garage floor
  const floorHalo = ctx.createRadialGradient(cx, discY + discH, rx * 0.45, cx, discY + discH, rx + 64);
  floorHalo.addColorStop(0, `${accentHex}${neonColor ? '66' : '38'}`);
  floorHalo.addColorStop(0.65, `${accentHex}1e`);
  floorHalo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = floorHalo;
  ctx.beginPath();
  ctx.ellipse(cx, discY + discH * 0.8, rx + 68, ry + 32, 0, 0, Math.PI * 2);
  ctx.fill();

  // Turntable cylindrical pedestal side wall
  ctx.fillStyle = '#1b2236';
  ctx.strokeStyle = '#090b14';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx - rx, discY);
  ctx.lineTo(cx - rx, discY + discH);
  ctx.ellipse(cx, discY + discH, rx, ry, 0, Math.PI, 0, true);
  ctx.lineTo(cx + rx, discY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing neon rim strip wrapped around the front edge of the turntable!
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3.2 + flashPulse * 3.5;
  ctx.beginPath();
  ctx.ellipse(cx, discY + discH * 0.56, rx - 1, ry, 0, 0.04 * Math.PI, 0.96 * Math.PI);
  ctx.stroke();

  // Rotating bolted edge chevron lights along the turntable front lip!
  const numLights = 12;
  for (let i = 0; i < numLights; i++) {
    const a = turntableAngle * 0.9 + (i * Math.PI * 2) / numLights;
    const s = Math.sin(a);
    if (s > 0) {
      const lx = cx + Math.cos(a) * (rx - 4);
      const ly = discY + discH * 0.56 + s * ry;
      ctx.fillStyle = i % 2 === 0 ? '#fef08a' : accentHex;
      ctx.beginPath();
      ctx.arc(lx, ly, 2.8 + flashPulse * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Main brushed steel circular top surface of the turntable
  const topGrad = ctx.createRadialGradient(cx, discY - ry * 0.25, rx * 0.08, cx, discY, rx);
  topGrad.addColorStop(0, '#47557a');
  topGrad.addColorStop(0.55, '#2b3554');
  topGrad.addColorStop(0.88, '#1e253d');
  topGrad.addColorStop(1, '#121626');
  ctx.fillStyle = topGrad;
  ctx.beginPath();
  ctx.ellipse(cx, discY, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rotating radial deck seam plates (makes the turntable visibly spin!)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, discY, rx - 3, ry - 2, 0, 0, Math.PI * 2);
  ctx.clip();

  const spokes = 8;
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i < spokes; i++) {
    const a = turntableAngle + (i * Math.PI * 2) / spokes;
    ctx.beginPath();
    ctx.moveTo(cx, discY);
    ctx.lineTo(cx + Math.cos(a) * rx, discY + Math.sin(a) * ry);
    ctx.stroke();
  }

  // Concentric brushed-metal groove rings
  [0.82, 0.62, 0.38].forEach((frac, idx) => {
    ctx.strokeStyle = idx === 0 ? `${accentHex}88` : 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = idx === 0 ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.ellipse(cx, discY, rx * frac, ry * frac, 0, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Subtle mirror tint of the car's paint / neon color on top of the polished disc
  const reflColor = neonColor || carColor;
  const refl = ctx.createRadialGradient(cx, discY, 12, cx, discY, rx * 0.72);
  refl.addColorStop(0, `${reflColor}${neonColor ? '66' : '30'}`);
  refl.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = refl;
  ctx.beginPath();
  ctx.ellipse(cx, discY, rx * 0.75, ry * 0.75, 0, 0, Math.PI * 2);
  ctx.fill();

  // Flash ring sweep when user equips a new part!
  if (flashPulse > 0.02) {
    const sweepR = 1 - flashPulse * 0.75;
    ctx.strokeStyle = `rgba(255, 255, 255, ${flashPulse * 0.85})`;
    ctx.lineWidth = 3 + flashPulse * 3;
    ctx.beginPath();
    ctx.ellipse(cx, discY, rx * sweepR, ry * sweepR, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  // Crisp comic outer ink outline around turntable lip
  ctx.strokeStyle = '#090b14';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(cx, discY, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle floating dust motes illuminated in the spotlight
  ctx.fillStyle = 'rgba(254, 240, 138, 0.32)';
  for (let i = 0; i < 12; i++) {
    const mx = cx + Math.sin(time * 0.4 + i * 2.1) * (rx * 0.85);
    const my = ((time * 16 + i * 47) % (cy - 20)) + 20;
    ctx.fillRect(mx, my, 2, 2);
  }
}
