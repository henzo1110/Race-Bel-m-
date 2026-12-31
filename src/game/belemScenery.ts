export interface BelemBoat {
  x: number;
  speed: number;
  scale: number;
  bobPhase: number;
  hullColor: string;
}

export function createBelemBoats(): BelemBoat[] {
  return [
    { x: 180, speed: 12, scale: 1.0, bobPhase: 0.4, hullColor: '#1d4ed8' },
    { x: 760, speed: -9, scale: 0.85, bobPhase: 2.1, hullColor: '#dc2626' },
    { x: 1380, speed: 10, scale: 0.92, bobPhase: 4.0, hullColor: '#eab308' },
  ];
}

function drawMangoTree(ctx: CanvasRenderingContext2D, x: number, baseY: number, scale: number) {
  ctx.save();
  ctx.translate(x, baseY);
  ctx.scale(scale, scale);

  // Sturdy dark trunk
  ctx.fillStyle = '#251a2e';
  ctx.fillRect(-5, -42, 10, 44);
  ctx.fillStyle = '#3b283f';
  ctx.fillRect(-2, -40, 4, 38);

  // Layered lush Belém mangueira canopy (pixel-cel style)
  ctx.fillStyle = '#0f2f2b';
  ctx.beginPath();
  ctx.arc(0, -56, 26, 0, Math.PI * 2);
  ctx.arc(-20, -48, 19, 0, Math.PI * 2);
  ctx.arc(20, -48, 19, 0, Math.PI * 2);
  ctx.fill();

  // Mid emerald cel-tone
  ctx.fillStyle = '#155246';
  ctx.beginPath();
  ctx.arc(-4, -60, 20, 0, Math.PI * 2);
  ctx.arc(14, -52, 14, 0, Math.PI * 2);
  ctx.arc(-16, -50, 12, 0, Math.PI * 2);
  ctx.fill();

  // Warm city-light rim highlight
  ctx.fillStyle = 'rgba(110, 231, 183, 0.24)';
  ctx.beginPath();
  ctx.arc(-6, -68, 12, Math.PI, Math.PI * 2);
  ctx.fill();

  // Crisp dark comic outline on silhouette base
  ctx.strokeStyle = '#090b14';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -56, 26, Math.PI * 0.9, Math.PI * 2.1);
  ctx.stroke();

  ctx.restore();
}

// 1. Mercado Ver-o-Peso (Mercado de Ferro) — iconic blue iron market with 4 pointed turrets
function drawVerOPeso(ctx: CanvasRenderingContext2D, x: number, baseY: number) {
  ctx.save();
  ctx.translate(x, baseY);

  // Main iron hall body (Ver-o-Peso blue-slate)
  ctx.fillStyle = '#254a7c';
  ctx.strokeStyle = '#090b14';
  ctx.lineWidth = 2.4;
  ctx.fillRect(0, -68, 250, 68);
  ctx.strokeRect(0, -68, 250, 68);

  // Lighter blue horizontal upper facade band
  ctx.fillStyle = '#3b6cb0';
  ctx.fillRect(2, -66, 246, 26);

  // Arched market roof peak
  ctx.fillStyle = '#1e3a5f';
  ctx.beginPath();
  ctx.moveTo(14, -68);
  ctx.quadraticCurveTo(125, -108, 236, -68);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Ribbed wrought-iron arches on roof
  ctx.strokeStyle = '#60a5fa';
  ctx.lineWidth = 1.6;
  for (let rx = 44; rx <= 206; rx += 27) {
    ctx.beginPath();
    ctx.moveTo(rx, -68);
    ctx.lineTo(rx, -84);
    ctx.stroke();
  }

  // 4 signature pointed turrets (2 taller outer corner towers + 2 mid towers)
  const towers = [
    { tx: -4, tw: 34, th: 108, spire: 48 },
    { tx: 72, tw: 24, th: 92, spire: 34 },
    { tx: 154, tw: 24, th: 92, spire: 34 },
    { tx: 220, tw: 34, th: 108, spire: 48 },
  ];
  towers.forEach((t) => {
    ctx.fillStyle = '#325f9e';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2.2;
    ctx.fillRect(t.tx, -t.th, t.tw, t.th);
    ctx.strokeRect(t.tx, -t.th, t.tw, t.th);

    // Cream trim cornice
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(t.tx - 2, -t.th, t.tw + 4, 5);

    // Pointed historic spire roof
    ctx.fillStyle = '#1d3c68';
    ctx.beginPath();
    ctx.moveTo(t.tx - 3, -t.th);
    ctx.lineTo(t.tx + t.tw * 0.5, -t.th - t.spire);
    ctx.lineTo(t.tx + t.tw + 3, -t.th);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Specular edge on spire
    ctx.fillStyle = '#60a5fa';
    ctx.beginPath();
    ctx.moveTo(t.tx + 2, -t.th - 2);
    ctx.lineTo(t.tx + t.tw * 0.5, -t.th - t.spire + 4);
    ctx.lineTo(t.tx + t.tw * 0.42, -t.th - 2);
    ctx.closePath();
    ctx.fill();

    // Glowing tower lantern window
    ctx.fillStyle = '#fde047';
    ctx.fillRect(t.tx + t.tw * 0.5 - 4, -t.th + 16, 8, 16);
    ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
    ctx.fillRect(t.tx + t.tw * 0.5 - 8, -t.th + 12, 16, 24);
  });

  // Warm glowing arched market entrance bays
  for (let wx = 38; wx <= 198; wx += 24) {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.2)';
    ctx.fillRect(wx - 2, -44, 18, 44);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(wx + 7, -34, 7, Math.PI, 0);
    ctx.lineTo(wx + 14, -4);
    ctx.lineTo(wx, -4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Crisp glowing sign plaque
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.8;
  ctx.fillRect(82, -63, 86, 15);
  ctx.strokeRect(82, -63, 86, 15);
  ctx.fillStyle = '#fde047';
  ctx.font = '700 9px "Silkscreen", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('VER-O-PESO', 125, -52);

  ctx.restore();
}

// 2. Estação das Docas — 3 red iron warehouses + glowing dock arches + yellow 1900 crane
function drawEstacaoDasDocas(ctx: CanvasRenderingContext2D, x: number, baseY: number) {
  ctx.save();
  ctx.translate(x, baseY);

  // Historic towering yellow harbour crane rising behind the sheds
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3.2;
  // Base truss legs
  ctx.beginPath();
  ctx.moveTo(222, 0);
  ctx.lineTo(234, -138);
  ctx.moveTo(254, 0);
  ctx.lineTo(242, -138);
  ctx.stroke();
  // Cross braces
  ctx.lineWidth = 1.8;
  for (let cy = -18; cy > -130; cy -= 22) {
    ctx.beginPath();
    ctx.moveTo(225, cy);
    ctx.lineTo(251, cy - 16);
    ctx.moveTo(251, cy);
    ctx.lineTo(225, cy - 16);
    ctx.stroke();
  }
  // Long diagonal jib boom
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(238, -138);
  ctx.lineTo(156, -182);
  ctx.stroke();
  // Hanging hook cable + amber beacon tip
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(156, -182);
  ctx.lineTo(156, -136);
  ctx.stroke();
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(156, -182, 4, 0, Math.PI * 2);
  ctx.fill();

  // 3 signature burnt-red steel warehouse sheds
  for (let i = 0; i < 3; i++) {
    const sx = i * 84;
    ctx.fillStyle = i === 1 ? '#b03c32' : '#96342c';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2.2;
    ctx.fillRect(sx, -56, 82, 56);
    ctx.strokeRect(sx, -56, 82, 56);

    // Triangular gable roof
    ctx.fillStyle = '#5f2422';
    ctx.beginPath();
    ctx.moveTo(sx - 2, -56);
    ctx.lineTo(sx + 41, -86);
    ctx.lineTo(sx + 84, -56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cream steel edge highlight
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(sx + 2, -56, 78, 3);

    // Warm golden waterfront restaurant windows
    for (let wx = sx + 10; wx <= sx + 56; wx += 22) {
      ctx.fillStyle = 'rgba(251, 146, 60, 0.25)';
      ctx.fillRect(wx - 2, -40, 20, 36);
      ctx.fillStyle = '#fdba74';
      ctx.beginPath();
      ctx.arc(wx + 8, -32, 8, Math.PI, 0);
      ctx.lineTo(wx + 16, -6);
      ctx.lineTo(wx, -6);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Sign board
  ctx.fillStyle = '#18181b';
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 1.6;
  ctx.fillRect(72, -80, 108, 15);
  ctx.strokeRect(72, -80, 108, 15);
  ctx.fillStyle = '#ffedd5';
  ctx.font = '700 8px "Silkscreen", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('EST. DAS DOCAS', 126, -70);

  ctx.restore();
}

// 3. Theatro da Paz — neoclassical blush-rose facade, columns & grand pediment
function drawTheatroDaPaz(ctx: CanvasRenderingContext2D, x: number, baseY: number) {
  ctx.save();
  ctx.translate(x, baseY);

  // Side wings
  ctx.fillStyle = '#a87d76';
  ctx.strokeStyle = '#090b14';
  ctx.lineWidth = 2.2;
  ctx.fillRect(0, -84, 190, 84);
  ctx.strokeRect(0, -84, 190, 84);

  // Central portico block
  ctx.fillStyle = '#c89b93';
  ctx.fillRect(36, -96, 118, 96);
  ctx.strokeRect(36, -96, 118, 96);

  // Triangular neoclassical pediment
  ctx.fillStyle = '#e5cfc9';
  ctx.beginPath();
  ctx.moveTo(28, -96);
  ctx.lineTo(95, -134);
  ctx.lineTo(162, -96);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden relief inside pediment
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(95, -109, 7, 0, Math.PI * 2);
  ctx.fill();

  // 6 majestic white Corinthian columns
  for (let cx = 44; cx <= 136; cx += 18) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(cx, -92, 9, 88);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx, -92, 9, 88);
  }

  // Grand golden lit arched doors
  for (let dx = 56; dx <= 122; dx += 22) {
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(dx, -38, 12, 34);
    ctx.fillStyle = 'rgba(253, 224, 71, 0.2)';
    ctx.fillRect(dx - 3, -42, 18, 42);
  }

  // Warm upper wing windows
  ctx.fillStyle = '#fde68a';
  [12, 166].forEach((wx) => {
    ctx.fillRect(wx, -66, 12, 20);
    ctx.fillRect(wx, -34, 12, 20);
  });

  ctx.restore();
}

// 4. Basílica Santuário de Nossa Senhora de Nazaré — twin bell towers & grand dome
function drawBasilicaNazare(ctx: CanvasRenderingContext2D, x: number, baseY: number) {
  ctx.save();
  ctx.translate(x, baseY);

  // Central dome behind facade
  ctx.fillStyle = '#9f8b75';
  ctx.strokeStyle = '#090b14';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(85, -106, 34, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Main sanctuary cream facade
  ctx.fillStyle = '#dfd5c0';
  ctx.fillRect(28, -98, 114, 98);
  ctx.strokeRect(28, -98, 114, 98);

  // Twin iconic bell towers
  [0, 128].forEach((tx) => {
    ctx.fillStyle = '#e8dfd0';
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 2.2;
    ctx.fillRect(tx, -158, 42, 158);
    ctx.strokeRect(tx, -158, 42, 158);

    // Pyramid belfry spire cap
    ctx.fillStyle = '#8d6e63';
    ctx.beginPath();
    ctx.moveTo(tx - 3, -158);
    ctx.lineTo(tx + 21, -200);
    ctx.lineTo(tx + 45, -158);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Small glowing cross on top
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(tx + 21, -200);
    ctx.lineTo(tx + 21, -214);
    ctx.moveTo(tx + 16, -208);
    ctx.lineTo(tx + 26, -208);
    ctx.stroke();

    // Warm lit arched belfry window
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(tx + 21, -130, 8, Math.PI, 0);
    ctx.lineTo(tx + 29, -110);
    ctx.lineTo(tx + 13, -110);
    ctx.closePath();
    ctx.fill();
  });

  // Glowing rose window on central facade
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(85, -72, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Golden nave portals
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(62, -38, 12, 34);
  ctx.fillRect(79, -42, 12, 38);
  ctx.fillRect(96, -38, 12, 34);

  ctx.restore();
}

// 5. Forte do Presépio — colonial bastion & iconic corner guarita watchtower
function drawForteDoPresepio(ctx: CanvasRenderingContext2D, x: number, baseY: number) {
  ctx.save();
  ctx.translate(x, baseY);

  // Thick colonial whitewashed bastion wall
  ctx.fillStyle = '#d1c2a5';
  ctx.strokeStyle = '#090b14';
  ctx.lineWidth = 2.2;
  ctx.fillRect(0, -58, 168, 58);
  ctx.strokeRect(0, -58, 168, 58);

  // Stone crenellations / merlons
  for (let mx = 6; mx < 160; mx += 22) {
    ctx.fillStyle = '#e5d8bf';
    ctx.fillRect(mx, -68, 14, 10);
    ctx.strokeRect(mx, -68, 14, 10);
  }

  // Iconic colonial corner watchtower (guarita)
  ctx.fillStyle = '#e5d8bf';
  ctx.fillRect(142, -96, 26, 52);
  ctx.strokeRect(142, -96, 26, 52);
  ctx.fillStyle = '#9a3412';
  ctx.beginPath();
  ctx.arc(155, -96, 15, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm uplight embrasures along the fort wall
  ctx.fillStyle = '#f59e0b';
  for (let cx = 24; cx <= 118; cx += 30) {
    ctx.fillRect(cx, -38, 10, 14);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
    ctx.fillRect(cx - 4, -42, 18, 22);
    ctx.fillStyle = '#f59e0b';
  }

  // Small Brazilian/Pará flagpole silhouette
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(46, -68);
  ctx.lineTo(46, -112);
  ctx.stroke();
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(47, -110, 22, 14);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(49, -103);
  ctx.lineTo(58, -108);
  ctx.lineTo(67, -103);
  ctx.lineTo(58, -98);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

// 6. Farol do Mangal das Garças — tall observation tower with sweeping golden beam!
function drawFarolMangal(ctx: CanvasRenderingContext2D, x: number, baseY: number, time: number) {
  ctx.save();
  ctx.translate(x, baseY);

  // Rotating golden lighthouse beam slicing across twilight sky!
  const beamAngle = -0.18 + Math.sin(time * 0.7) * 0.24;
  ctx.save();
  ctx.translate(22, -162);
  ctx.rotate(beamAngle);
  const beam = ctx.createLinearGradient(0, 0, 260, 0);
  beam.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
  beam.addColorStop(0.5, 'rgba(254, 240, 138, 0.16)');
  beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(260, -48);
  ctx.lineTo(260, 48);
  ctx.lineTo(0, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Slender tapered tower body
  ctx.fillStyle = '#e2e8f0';
  ctx.strokeStyle = '#090b14';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(4, 0);
  ctx.lineTo(12, -156);
  ctx.lineTo(32, -156);
  ctx.lineTo(40, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Blue accent stripes
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(10, -48, 24, 18);
  ctx.fillRect(12, -108, 20, 18);

  // Observation deck + bright lantern room
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(6, -156, 32, 8);
  ctx.strokeRect(6, -156, 32, 8);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(14, -172, 16, 16);
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(10, -172);
  ctx.lineTo(22, -190);
  ctx.lineTo(34, -172);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawBelemPanorama(
  ctx: CanvasRenderingContext2D,
  W: number,
  roadTopY: number,
  scrollPx: number,
  time: number,
  boats: BelemBoat[],
) {
  const totalSpan = 2200;
  const waterTopY = roadTopY - 38;

  // Distant Amazon river island silhouette (Ilha do Combu across Baía do Guajará)
  ctx.fillStyle = '#1a1a3d';
  const islandOff = (scrollPx * 0.12) % 900;
  for (let ix = -islandOff - 200; ix < W + 400; ix += 450) {
    ctx.beginPath();
    ctx.moveTo(ix, waterTopY + 4);
    ctx.quadraticCurveTo(ix + 110, waterTopY - 26, ix + 240, waterTopY - 14);
    ctx.quadraticCurveTo(ix + 340, waterTopY - 24, ix + 450, waterTopY + 4);
    ctx.closePath();
    ctx.fill();
  }

  // Baía do Guajará dark shimmering night water strip!
  const waterGrad = ctx.createLinearGradient(0, waterTopY, 0, roadTopY + 8);
  waterGrad.addColorStop(0, '#142048');
  waterGrad.addColorStop(0.5, '#1d3263');
  waterGrad.addColorStop(1, '#101b38');
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, waterTopY, W, roadTopY - waterTopY + 8);

  // Shimmering neon water reflections
  const refColors = ['#fde047', '#38bdf8', '#fb923c', '#f472b6'];
  for (let i = 0; i < 28; i++) {
    const rx = ((i * 97 - scrollPx * 0.35) % (W + 120) + (W + 120)) % (W + 120) - 60;
    const ry = waterTopY + 6 + (i % 5) * 6;
    const rw = 16 + Math.sin(time * 2.4 + i) * 8;
    ctx.fillStyle = refColors[i % refColors.length];
    ctx.globalAlpha = 0.18 + Math.abs(Math.sin(time * 1.9 + i * 1.3)) * 0.2;
    ctx.fillRect(rx, ry, rw, 2.5);
  }
  ctx.globalAlpha = 1;

  // Classic regional Belém boats (popopô) gliding across the bay
  boats.forEach((b) => {
    const bx = ((b.x + time * b.speed - scrollPx * 0.22) % (W + 240) + (W + 240)) % (W + 240) - 120;
    const by = waterTopY + 14 + Math.sin(time * 2.6 + b.bobPhase) * 2.2;
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(b.scale, b.scale);
    // Hull
    ctx.fillStyle = b.hullColor;
    ctx.strokeStyle = '#090b14';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(24, 0);
    ctx.lineTo(18, 7);
    ctx.lineTo(-18, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cabin canopy
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-10, -8, 22, 8);
    ctx.strokeRect(-10, -8, 22, 8);
    // Tiny warm lantern
    ctx.fillStyle = '#fde047';
    ctx.fillRect(16, -4, 3, 3);
    ctx.restore();
  });

  // Historic Belém Landmarks along the waterfront promenade (parallax!)
  const landBaseY = waterTopY + 12;
  const offset = ((scrollPx * 0.65) % totalSpan + totalSpan) % totalSpan;
  for (let copy = -1; copy <= 2; copy++) {
    const baseShift = copy * totalSpan - offset;
    if (baseShift > W + 120 || baseShift + totalSpan < -120) continue;

    // Mangrove & Mango trees lining the riverfront stretches
    drawMangoTree(ctx, baseShift + 48, landBaseY, 1.05);
    drawVerOPeso(ctx, baseShift + 110, landBaseY);
    drawMangoTree(ctx, baseShift + 425, landBaseY, 0.96);
    drawEstacaoDasDocas(ctx, baseShift + 480, landBaseY);
    drawMangoTree(ctx, baseShift + 805, landBaseY, 1.12);
    drawTheatroDaPaz(ctx, baseShift + 870, landBaseY);
    drawMangoTree(ctx, baseShift + 1120, landBaseY, 1.0);
    drawFarolMangal(ctx, baseShift + 1190, landBaseY, time);
    drawMangoTree(ctx, baseShift + 1290, landBaseY, 0.92);
    drawBasilicaNazare(ctx, baseShift + 1360, landBaseY);
    drawMangoTree(ctx, baseShift + 1600, landBaseY, 1.06);
    drawForteDoPresepio(ctx, baseShift + 1670, landBaseY);
    drawMangoTree(ctx, baseShift + 1915, landBaseY, 0.98);
    drawMangoTree(ctx, baseShift + 2020, landBaseY, 1.12);
    drawMangoTree(ctx, baseShift + 2120, landBaseY, 0.94);
  }
}
