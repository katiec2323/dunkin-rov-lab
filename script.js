(() => {
  const byId = (id) => document.getElementById(id);

  const canvas = byId("simCanvas");
  const fxCanvas = byId("oceanFxCanvas");
  const rov = byId("rovContainer");
  const frame = byId("rovFrame");
  const blocksEl = byId("buoyancyBlockVisual");
  const thrusterEl = byId("thrusterVisual");
  const testBtn = byId("testThrustersBtn");
  const resetBtn = byId("resetBtn");
  const pauseBtn = byId("pauseBtn");

  const arrowBuoyancy = byId("arrowBuoyancy");
  const headBuoyancy = byId("headBuoyancy");
  const arrowWeight = byId("arrowWeight");
  const headWeight = byId("headWeight");

  const sliderDepth = byId("sliderDepth");
  const sliderSize = byId("sliderSize");
  const sliderBlocks = byId("sliderBlocks");
  const sliderOffset = byId("sliderOffset");

  const valDepth = byId("valDepth");
  const valSize = byId("valSize");
  const valBlocks = byId("valBlocks");
  const valOffset = byId("valOffset");

  const metricDepth = byId("metricDepth");
  const metricPressure = byId("metricPressure");
  const metricState = byId("metricState");
  const metricStability = byId("metricStability");

  if (!canvas || !rov || !frame || !sliderDepth || !sliderSize || !sliderBlocks || !sliderOffset) {
    return;
  }

  const fxCtx = fxCanvas ? fxCanvas.getContext("2d") : null;
  const SURFACE_Y = 75;
  const BOTTOM_PAD = 70;
  const MAX_DEPTH = 1000;

  let y = 220;
  let vy = 0;
  let angle = 0;
  let vAngle = 0;
  let thrusting = false;
  let paused = false;
  let tick = 0;

  const bubbles = Array.from({ length: 34 }, (_, i) => ({
    x: (i * 97) % 1000,
    y: 70 + ((i * 63) % 500),
    r: 1.5 + (i % 4) * 1.2,
    speed: 0.4 + (i % 5) * 0.25,
    drift: (i % 2 === 0 ? 1 : -1) * 0.25
  }));

  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  function getBounds() {
    const width = Math.max(320, canvas.clientWidth || 800);
    const height = Math.max(240, canvas.clientHeight || 500);
    const minY = SURFACE_Y;
    const maxY = Math.max(minY + 1, height - BOTTOM_PAD);
    return { width, height, minY, maxY };
  }

  function resizeFxCanvas(width, height) {
    if (!fxCanvas || !fxCtx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (fxCanvas.width !== targetW || fxCanvas.height !== targetH) {
      fxCanvas.width = targetW;
      fxCanvas.height = targetH;
    }
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawOceanFx(width, height, depth) {
    if (!fxCtx) return;
    fxCtx.clearRect(0, 0, width, height);

    // Depth-based darkness overlay + animated sunbeams
    const darkness = clamp(depth / MAX_DEPTH, 0, 1) * 0.62;
    fxCtx.fillStyle = `rgba(2, 10, 20, ${darkness.toFixed(3)})`;
    fxCtx.fillRect(0, 60, width, height - 60);

    const rayAlpha = Math.max(0.02, 0.14 * (1 - depth / MAX_DEPTH));
    for (let i = 0; i < 5; i++) {
      const baseX = width * (0.14 + i * 0.18) + Math.sin(tick * 0.012 + i) * 28;
      const grad = fxCtx.createLinearGradient(baseX, 60, baseX + 70, height * 0.78);
      grad.addColorStop(0, `rgba(186, 230, 253, ${rayAlpha})`);
      grad.addColorStop(1, "rgba(186, 230, 253, 0)");
      fxCtx.fillStyle = grad;
      fxCtx.beginPath();
      fxCtx.moveTo(baseX - 24, 60);
      fxCtx.lineTo(baseX + 38, 60);
      fxCtx.lineTo(baseX + 145, height * 0.8);
      fxCtx.lineTo(baseX + 20, height * 0.8);
      fxCtx.closePath();
      fxCtx.fill();
    }

    // Rising bubbles + thruster wake bubbles
    if (!paused && thrusting && tick % 3 === 0) {
      const rovX = width / 2 - 78;
      bubbles.push({
        x: rovX + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 14,
        r: 1.8 + Math.random() * 2.5,
        speed: 0.7 + Math.random() * 0.8,
        drift: -0.9 - Math.random() * 0.8
      });
      if (bubbles.length > 70) bubbles.shift();
    }

    for (const b of bubbles) {
      if (!paused) {
        b.y -= b.speed;
        b.x += b.drift + Math.sin(tick * 0.04 + b.r) * 0.25;
        if (b.y < 64) {
          b.y = height - 24;
          b.x = Math.random() * width;
        }
      }
      fxCtx.strokeStyle = "rgba(224, 242, 254, 0.55)";
      fxCtx.lineWidth = 1;
      fxCtx.beginPath();
      fxCtx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      fxCtx.stroke();
    }
  }

  function updateForceArrows(size, blocks) {
    if (!arrowBuoyancy || !headBuoyancy || !arrowWeight || !headWeight) return;
    const scale = size / 100;
    const weight = 25 * scale;
    const buoyancy = 15 * scale + blocks * 7 + (thrusting ? 16 : 0);

    const bLen = clamp(buoyancy * 1.15, 16, 62);
    const wLen = clamp(weight * 1.15, 16, 62);

    const bTip = 68 - bLen;
    arrowBuoyancy.setAttribute("y2", String(bTip + 8));
    headBuoyancy.setAttribute("points", `110,${bTip} 103,${bTip + 14} 117,${bTip + 14}`);

    const wTip = 102 + wLen;
    arrowWeight.setAttribute("y2", String(wTip - 8));
    headWeight.setAttribute("points", `110,${wTip} 103,${wTip - 14} 117,${wTip - 14}`);
  }

  function setThrust(active) {
    thrusting = active;
    rov.classList.toggle("thrusting", active);
    if (testBtn) {
      testBtn.textContent = active ? "Stop Thrusters" : "Fire Thrusters";
      testBtn.setAttribute("aria-pressed", String(active));
    }
  }

  function render(width, height, depth, size, blocks, offset) {
    const pressure = 101.3 + (1025 * 9.81 * depth) / 1000;
    const compression = Math.max(0.75, 1 - depth / 5000);
    const rovScale = (size / 100) * compression;

    if (valDepth) valDepth.textContent = `${depth}m`;
    if (valSize) valSize.textContent = `${size}%`;
    if (valBlocks) valBlocks.textContent = `${blocks} pc`;
    if (valOffset) valOffset.textContent = `${offset}px`;

    if (metricDepth) metricDepth.textContent = `${depth} m`;
    if (metricPressure) {
      metricPressure.textContent = `${pressure.toLocaleString("en-US", { maximumFractionDigits: 0 })} kPa`;
    }

    const w = 140 * rovScale;
    const h = 80 * rovScale;
    rov.style.width = `${w}px`;
    rov.style.height = `${h}px`;
    frame.style.width = `${w}px`;
    frame.style.height = `${h}px`;

    if (blocksEl) {
      blocksEl.style.display = blocks === 0 ? "none" : "block";
      blocksEl.style.width = `${30 + blocks * 9}px`;
    }
    if (thrusterEl) {
      thrusterEl.style.left = `${-18 + offset}px`;
    }

    updateForceArrows(size, blocks);

    const weight = 25 * (size / 100);
    const buoyancy = 15 * (size / 100) + blocks * 7;
    if (metricState) {
      if (thrusting) {
        metricState.textContent = "🚀 Thrusters Firing!";
        metricState.className = "value neutral";
      } else if (buoyancy > weight + 3) {
        metricState.textContent = "🎈 Floating Up!";
        metricState.className = "value neutral";
      } else if (Math.abs(buoyancy - weight) <= 3) {
        metricState.textContent = "⚖️ Neutrally Buoyant";
        metricState.className = "value stable";
      } else {
        metricState.textContent = "⚓ Sinking Down";
        metricState.className = "value alert";
      }
    }

    const normAngle = ((angle % 360) + 360) % 360;
    if (metricStability) {
      if (normAngle > 110 && normAngle < 250) {
        metricStability.textContent = "🙃 Upside Down!";
        metricStability.className = "value alert";
        frame.style.borderColor = "#ef4444";
      } else if (Math.abs(offset) > 22) {
        metricStability.textContent = "⚠️ Unstable / Tipping";
        metricStability.className = "value alert";
        frame.style.borderColor = "#f59e0b";
      } else {
        metricStability.textContent = "✨ Stable & Level";
        metricStability.className = "value stable";
        frame.style.borderColor = "#facc15";
      }
    }

    rov.style.left = `${width / 2}px`;
    rov.style.top = `${y}px`;
    rov.style.transform = `translate(-50%, -50%) rotate(${angle}deg)`;
    drawOceanFx(width, height, depth);
  }

  function loop() {
    tick += 1;
    const { width, height, minY, maxY } = getBounds();
    resizeFxCanvas(width, height);

    const size = Number(sliderSize.value);
    const blocks = Number(sliderBlocks.value);
    const offset = Number(sliderOffset.value);
    let depth = clamp(Number(sliderDepth.value), 0, MAX_DEPTH);

    if (!paused) {
      const weight = 0.22 * (size / 100);
      const buoyancy = 0.14 * (size / 100) + blocks * 0.09;
      const netForce = buoyancy - weight + (thrusting ? 0.16 : 0);

      vy = (vy + netForce * 0.08) * 0.88;
      y = clamp(y - vy, minY, maxY);
      if (y === minY || y === maxY) vy = 0;

      const torque = -offset * 0.06 + (thrusting ? 0.55 : 0);
      vAngle = (vAngle + torque * 0.03) * 0.9;
      angle += vAngle;

      depth = Math.round(((y - minY) / Math.max(1, maxY - minY)) * MAX_DEPTH);
      sliderDepth.value = depth;
    }

    render(width, height, depth, size, blocks, offset);
    requestAnimationFrame(loop);
  }

  sliderDepth.addEventListener("input", () => {
    const { minY, maxY } = getBounds();
    const targetDepth = clamp(Number(sliderDepth.value), 0, MAX_DEPTH);
    y = minY + (targetDepth / MAX_DEPTH) * (maxY - minY);
    vy = 0;
  });

  testBtn?.addEventListener("click", () => setThrust(!thrusting));

  pauseBtn?.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "▶" : "⏸";
  });

  resetBtn?.addEventListener("click", () => {
    const { minY, maxY } = getBounds();
    sliderDepth.value = 300;
    sliderSize.value = 100;
    sliderBlocks.value = 2;
    sliderOffset.value = 0;
    y = minY + (300 / MAX_DEPTH) * (maxY - minY);
    vy = 0;
    angle = 0;
    vAngle = 0;
    paused = false;
    if (pauseBtn) pauseBtn.textContent = "⏸";
    setThrust(false);
  });

  requestAnimationFrame(loop);
})();
