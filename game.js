(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const introOverlay = document.getElementById("introOverlay");
  const winOverlay = document.getElementById("winOverlay");
  const startBtn = document.getElementById("startBtn");
  const playAgainBtn = document.getElementById("playAgainBtn");
  const restartBtn = document.getElementById("restartBtn");

  const objLeft = document.getElementById("obj-left");
  const objRight = document.getElementById("obj-right");
  const objGoal = document.getElementById("obj-goal");

  // World dimensions
  const WORLD_WIDTH = 2400;
  const WORLD_HEIGHT = 560;
  const GROUND_Y = 468;

  // Physics constants
  const GRAVITY = 1950;
  const MOVE_SPEED = 320;
  const JUMP_SPEED = 690;

  // Input state
  const keys = {
    left: false,
    right: false,
    jump: false,
  };

  // Game state
  let mode = "intro"; // "intro" | "playing" | "won"
  let time = 0;
  let cameraX = 0;
  let lastTimestamp = 0;

  const progress = {
    movedLeft: false,
    movedRight: false,
    reachedGoal: false,
    leftDistance: 0,
    rightDistance: 0,
  };

  // Ninja character (Kaito)
  const ninja = {
    x: 240,
    y: GROUND_Y - 58,
    w: 36,
    h: 58,
    vx: 0,
    vy: 0,
    facing: 1, // 1 = right, -1 = left
    grounded: true,
    runCycle: 0,
    scarfPoints: [],
  };

  // Initialize scarf trail points
  function resetScarf() {
    ninja.scarfPoints = [];
    for (let i = 0; i < 6; i++) {
      ninja.scarfPoints.push({
        x: ninja.x + ninja.w / 2 - i * 8 * ninja.facing,
        y: ninja.y + 18,
      });
    }
  }

  // Static obstacles (no enemies)
  const obstacles = [
    // Low wooden crate
    { x: 560, y: GROUND_Y - 52, w: 68, h: 52, type: "crate" },
    // Stacked crates
    { x: 860, y: GROUND_Y - 52, w: 68, h: 52, type: "crate" },
    { x: 860, y: GROUND_Y - 104, w: 68, h: 52, type: "crate" },
    // Stone block wall
    { x: 1180, y: GROUND_Y - 76, w: 86, h: 76, type: "stone" },
    // Raised wooden platform
    { x: 1410, y: GROUND_Y - 110, w: 170, h: 24, type: "platform" },
    // Bamboo barrier
    { x: 1720, y: GROUND_Y - 84, w: 32, h: 84, type: "bamboo" },
    // Final stone step before Torii Gate
    { x: 1940, y: GROUND_Y - 46, w: 110, h: 46, type: "stone" },
  ];

  // Goal: Torii Gate
  const goal = {
    x: 2180,
    y: GROUND_Y - 190,
    w: 130,
    h: 190,
  };

  // Decorative cherry blossom petals
  const petals = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 97) % WORLD_WIDTH,
    y: (i * 53) % (GROUND_Y - 40),
    r: 2.5 + (i % 3),
    vx: -18 - (i % 15),
    vy: 20 + (i % 18),
    phase: i * 0.7,
  }));

  function resetGame(showIntro = false) {
    ninja.x = 240;
    ninja.y = GROUND_Y - ninja.h;
    ninja.vx = 0;
    ninja.vy = 0;
    ninja.facing = 1;
    ninja.grounded = true;
    ninja.runCycle = 0;
    resetScarf();

    cameraX = 0;
    progress.movedLeft = false;
    progress.movedRight = false;
    progress.reachedGoal = false;
    progress.leftDistance = 0;
    progress.rightDistance = 0;
    updateObjectiveUI();

    if (showIntro) {
      mode = "intro";
      introOverlay.classList.remove("hidden");
      winOverlay.classList.add("hidden");
    } else {
      mode = "playing";
      introOverlay.classList.add("hidden");
      winOverlay.classList.add("hidden");
    }
  }

  function updateObjectiveUI() {
    objLeft.classList.toggle("done", progress.movedLeft);
    objRight.classList.toggle("done", progress.movedRight);
    objGoal.classList.toggle("done", progress.reachedGoal);
  }

  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function updateScarf(dt) {
    const anchorX = ninja.x + ninja.w / 2 - ninja.facing * 6;
    const anchorY = ninja.y + 18;
    const pts = ninja.scarfPoints;
    pts[0].x = anchorX;
    pts[0].y = anchorY;

    const wind = Math.sin(time * 6) * 14 - ninja.vx * 0.08;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const targetX = prev.x - ninja.facing * 9 + wind * 0.06 * i;
      const targetY = prev.y + 2 + Math.sin(time * 7 + i * 0.9) * 3;
      const lerp = Math.min(1, dt * 16);
      curr.x += (targetX - curr.x) * lerp;
      curr.y += (targetY - curr.y) * lerp;
    }
  }

  function update(dt) {
    time += dt;

    // Update drifting petals in all modes
    for (const p of petals) {
      p.x += (p.vx + Math.sin(time * 1.4 + p.phase) * 12) * dt;
      p.y += p.vy * dt;
      if (p.y > GROUND_Y) {
        p.y = -10;
        p.x = (p.x + WORLD_WIDTH + 120) % WORLD_WIDTH;
      }
      if (p.x < 0) p.x += WORLD_WIDTH;
    }

    if (mode !== "playing") {
      updateScarf(dt);
      return;
    }

    // Horizontal movement
    let moveDir = 0;
    if (keys.left) moveDir -= 1;
    if (keys.right) moveDir += 1;

    ninja.vx = moveDir * MOVE_SPEED;
    if (moveDir !== 0) {
      ninja.facing = moveDir;
      ninja.runCycle += dt * 13;
    } else {
      ninja.runCycle = 0;
    }

    // Jump
    if (keys.jump && ninja.grounded) {
      ninja.vy = -JUMP_SPEED;
      ninja.grounded = false;
    }

    // Gravity
    ninja.vy += GRAVITY * dt;

    // Move horizontally & resolve collisions with static obstacles
    const prevX = ninja.x;
    ninja.x += ninja.vx * dt;
    ninja.x = Math.max(0, Math.min(WORLD_WIDTH - ninja.w, ninja.x));

    for (const ob of obstacles) {
      if (rectsOverlap(ninja, ob)) {
        if (ninja.vx > 0) {
          ninja.x = ob.x - ninja.w;
        } else if (ninja.vx < 0) {
          ninja.x = ob.x + ob.w;
        }
      }
    }

    // Track left/right tutorial objectives
    const dx = ninja.x - prevX;
    if (dx < 0) {
      progress.leftDistance += -dx;
      if (progress.leftDistance >= 40) progress.movedLeft = true;
    } else if (dx > 0) {
      progress.rightDistance += dx;
      if (progress.rightDistance >= 40) progress.movedRight = true;
    }

    // Move vertically & resolve collisions
    ninja.y += ninja.vy * dt;
    ninja.grounded = false;

    for (const ob of obstacles) {
      if (rectsOverlap(ninja, ob)) {
        if (ninja.vy > 0) {
          ninja.y = ob.y - ninja.h;
          ninja.vy = 0;
          ninja.grounded = true;
        } else if (ninja.vy < 0) {
          ninja.y = ob.y + ob.h;
          ninja.vy = 0;
        }
      }
    }

    // Ground collision
    if (ninja.y + ninja.h >= GROUND_Y) {
      ninja.y = GROUND_Y - ninja.h;
      ninja.vy = 0;
      ninja.grounded = true;
    }

    // Goal check (Torii Gate)
    if (ninja.x + ninja.w > goal.x + 24 && ninja.x < goal.x + goal.w - 24) {
      progress.reachedGoal = true;
      mode = "won";
      winOverlay.classList.remove("hidden");
    }

    updateObjectiveUI();
    updateScarf(dt);

    // Smooth camera follow
    const targetCamX = Math.max(
      0,
      Math.min(WORLD_WIDTH - canvas.width, ninja.x - canvas.width * 0.35)
    );
    cameraX += (targetCamX - cameraX) * Math.min(1, dt * 7);
  }

  function drawBackground() {
    // Twilight sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, "#0b1120");
    sky.addColorStop(0.55, "#1e293b");
    sky.addColorStop(1, "#3b2f4a");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Moon
    const moonX = 910 - cameraX * 0.04;
    const moonY = 110;
    ctx.save();
    const glow = ctx.createRadialGradient(moonX, moonY, 18, moonX, moonY, 120);
    glow.addColorStop(0, "rgba(254, 243, 199, 0.38)");
    glow.addColorStop(1, "rgba(254, 243, 199, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 120, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fef3c7";
    ctx.beginPath();
    ctx.arc(moonX, moonY, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Distant mountains (parallax)
    ctx.fillStyle = "#172033";
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let x = -200; x <= canvas.width + 200; x += 220) {
      const worldX = x + cameraX * 0.15;
      const peak = 210 + Math.sin(worldX * 0.004) * 55 + Math.cos(worldX * 0.009) * 30;
      ctx.lineTo(x, peak);
      ctx.lineTo(x + 110, peak + 75);
    }
    ctx.lineTo(canvas.width, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Nearer pagoda silhouettes / hills
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let x = -150; x <= canvas.width + 150; x += 170) {
      const worldX = x + cameraX * 0.3;
      const peak = 320 + Math.sin(worldX * 0.006 + 1) * 35;
      ctx.lineTo(x, peak);
      ctx.lineTo(x + 85, peak + 40);
    }
    ctx.lineTo(canvas.width, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }

  function drawGround() {
    // Stone courtyard floor
    ctx.fillStyle = "#334155";
    ctx.fillRect(0, GROUND_Y, canvas.width, canvas.height - GROUND_Y);

    // Top highlight strip
    ctx.fillStyle = "#475569";
    ctx.fillRect(0, GROUND_Y, canvas.width, 8);

    // Subtle stone tile seams
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2;
    const tileW = 80;
    const offset = -(cameraX % tileW);
    for (let x = offset; x < canvas.width + tileW; x += tileW) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
  }

  function drawWorldPrompt(x, y, text, subtext, done = false) {
    ctx.save();
    ctx.textAlign = "center";
    const padX = 16;
    ctx.font = "700 15px 'Segoe UI', sans-serif";
    const w = Math.max(ctx.measureText(text).width + padX * 2, 120);
    const h = subtext ? 50 : 34;

    ctx.fillStyle = done ? "rgba(22, 101, 52, 0.72)" : "rgba(15, 23, 42, 0.78)";
    ctx.strokeStyle = done ? "rgba(74, 222, 128, 0.85)" : "rgba(148, 163, 184, 0.45)";
    ctx.lineWidth = 1.5;

    roundRect(x - w / 2, y - h / 2, w, h, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = done ? "#dcfce7" : "#f8fafc";
    ctx.fillText(text, x, y + (subtext ? -4 : 5));
    if (subtext) {
      ctx.font = "500 12px 'Segoe UI', sans-serif";
      ctx.fillStyle = done ? "#bbf7d0" : "#cbd5e1";
      ctx.fillText(subtext, x, y + 14);
    }
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawObstacles() {
    for (const ob of obstacles) {
      if (ob.type === "crate") {
        ctx.fillStyle = "#8b5a2b";
        ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
        ctx.strokeStyle = "#4a2e14";
        ctx.lineWidth = 4;
        ctx.strokeRect(ob.x + 2, ob.y + 2, ob.w - 4, ob.h - 4);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ob.x + 6, ob.y + 6);
        ctx.lineTo(ob.x + ob.w - 6, ob.y + ob.h - 6);
        ctx.moveTo(ob.x + ob.w - 6, ob.y + 6);
        ctx.lineTo(ob.x + 6, ob.y + ob.h - 6);
        ctx.stroke();
      } else if (ob.type === "stone") {
        ctx.fillStyle = "#64748b";
        ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect(ob.x, ob.y, ob.w, 8);
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 3;
        ctx.strokeRect(ob.x + 1.5, ob.y + 1.5, ob.w - 3, ob.h - 3);
      } else if (ob.type === "platform") {
        ctx.fillStyle = "#7c3f23";
        ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
        ctx.fillStyle = "#a35733";
        ctx.fillRect(ob.x, ob.y, ob.w, 6);
        ctx.strokeStyle = "#3e1f11";
        ctx.lineWidth = 2;
        ctx.strokeRect(ob.x, ob.y, ob.w, ob.h);
      } else if (ob.type === "bamboo") {
        ctx.fillStyle = "#4d7c0f";
        ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
        ctx.fillStyle = "#65a30d";
        ctx.fillRect(ob.x + 4, ob.y, 6, ob.h);
        ctx.fillStyle = "#365314";
        for (let y = ob.y + 20; y < ob.y + ob.h; y += 22) {
          ctx.fillRect(ob.x - 1, y, ob.w + 2, 4);
        }
      }
    }
  }

  function drawToriiGate() {
    const x = goal.x;
    const y = goal.y;
    const w = goal.w;
    const h = goal.h;

    // Subtle golden glow
    const glow = ctx.createRadialGradient(
      x + w / 2,
      y + h / 2,
      15,
      x + w / 2,
      y + h / 2,
      130
    );
    glow.addColorStop(0, "rgba(251, 191, 36, 0.28)");
    glow.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 130, 0, Math.PI * 2);
    ctx.fill();

    // Pillars
    ctx.fillStyle = "#b91c1c";
    ctx.fillRect(x + 18, y + 26, 18, h - 26);
    ctx.fillRect(x + w - 36, y + 26, 18, h - 26);

    // Lower beam
    ctx.fillRect(x + 4, y + 54, w - 8, 14);

    // Top curved beam (kasagi)
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(x - 14, y + 12, w + 28, 16);
    ctx.fillStyle = "#111827";
    ctx.fillRect(x - 18, y + 6, w + 36, 9);

    // Center plaque
    ctx.fillStyle = "#111827";
    ctx.fillRect(x + w / 2 - 12, y + 28, 24, 28);
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + w / 2 - 12, y + 28, 24, 28);
  }

  function drawNinja() {
    const cx = ninja.x + ninja.w / 2;
    const baseY = ninja.y + ninja.h;
    const breathe = Math.sin(time * 4) * 1.5;
    const stride = ninja.grounded ? Math.sin(ninja.runCycle) * 9 : 7;

    // Ground shadow
    const shadowScale = Math.max(0.45, 1 - (GROUND_Y - baseY) / 260);
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(cx, Math.min(GROUND_Y, baseY) + 2, 20 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flowing red scarf
    ctx.save();
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(ninja.scarfPoints[0].x, ninja.scarfPoints[0].y);
    for (let i = 1; i < ninja.scarfPoints.length; i++) {
      ctx.lineTo(ninja.scarfPoints[i].x, ninja.scarfPoints[i].y);
    }
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(cx, baseY);

    // Legs
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-5, -20);
    ctx.lineTo(-5 + stride, -3);
    ctx.moveTo(5, -20);
    ctx.lineTo(5 - stride, -3);
    ctx.stroke();

    // Torso
    ctx.fillStyle = "#111827";
    roundRect(-13, -44 + breathe, 26, 28, 7);
    ctx.fill();

    // Sash
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(-13, -24 + breathe, 26, 5);

    // Head
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(0, -50 + breathe, 12, 0, Math.PI * 2);
    ctx.fill();

    // Headband
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(-12, -55 + breathe, 24, 5);

    // Mask opening / eyes
    ctx.fillStyle = "#fde68a";
    ctx.fillRect(ninja.facing > 0 ? 1 : -10, -50 + breathe, 9, 4);
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(ninja.facing > 0 ? 6 : -8, -49 + breathe, 2.5, 2.5);

    ctx.restore();
  }

  function drawPetals() {
    ctx.fillStyle = "rgba(251, 207, 232, 0.78)";
    for (const p of petals) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r, p.r * 0.6, Math.sin(time + p.phase), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function render() {
    drawBackground();
    drawGround();

    ctx.save();
    ctx.translate(-cameraX, 0);

    // In-world diegetic tutorial prompts
    drawWorldPrompt(155, GROUND_Y - 125, "←  A", "Move Left", progress.movedLeft);
    drawWorldPrompt(355, GROUND_Y - 125, "D  →", "Move Right", progress.movedRight);
    drawWorldPrompt(594, GROUND_Y - 120, "SPACE / ↑", "Jump Over Obstacle");
    drawWorldPrompt(goal.x + goal.w / 2, goal.y - 30, "TORII GATE", "Finish Stage");

    drawToriiGate();
    drawObstacles();
    drawNinja();
    drawPetals();

    ctx.restore();
  }

  function loop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Keyboard controls
  window.addEventListener("keydown", (e) => {
    const code = e.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space"].includes(code)) {
      e.preventDefault();
    }
    if (code === "ArrowLeft" || code === "KeyA") keys.left = true;
    if (code === "ArrowRight" || code === "KeyD") keys.right = true;
    if (code === "ArrowUp" || code === "KeyW" || code === "Space") {
      keys.jump = true;
      if (mode === "intro") resetGame(false);
    }
    if (code === "KeyR") resetGame(false);
  });

  window.addEventListener("keyup", (e) => {
    const code = e.code;
    if (code === "ArrowLeft" || code === "KeyA") keys.left = false;
    if (code === "ArrowRight" || code === "KeyD") keys.right = false;
    if (code === "ArrowUp" || code === "KeyW" || code === "Space") keys.jump = false;
  });

  // Buttons
  startBtn.addEventListener("click", () => resetGame(false));
  playAgainBtn.addEventListener("click", () => resetGame(false));
  restartBtn.addEventListener("click", () => resetGame(false));

  // Touch controls
  function bindTouch(id, key) {
    const el = document.getElementById(id);
    if (!el) return;
    const on = (e) => {
      e.preventDefault();
      keys[key] = true;
    };
    const off = (e) => {
      e.preventDefault();
      keys[key] = false;
    };
    el.addEventListener("pointerdown", on);
    el.addEventListener("pointerup", off);
    el.addEventListener("pointerleave", off);
    el.addEventListener("pointercancel", off);
  }
  bindTouch("btnLeft", "left");
  bindTouch("btnRight", "right");
  bindTouch("btnJump", "jump");

  resetGame(true);
  requestAnimationFrame(loop);
})();
