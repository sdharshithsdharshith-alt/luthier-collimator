/* ==========================================================================
   Luthier Collimator — The Lost Symphony
   HUD State & Glowing Cyan Statistics Controller
   ========================================================================== */

(() => {
  "use strict";

  const hudElements = {
    level: document.getElementById("hudLevel"),
    energyPressure: document.getElementById("hudEnergyPressure"),
    starScore: document.getElementById("hudStarScore"),
    connectedChannels: document.getElementById("hudConnectedChannels"),
    progressBar: document.getElementById("hudProgressBar"),
    progressFill: document.getElementById("hudProgressFill"),
  };

  const hudState = {
    level: 1,
    totalLevels: null,
    energyPressure: 0,
    energyUnit: "%",
    starScore: 0,
    connectedChannels: 0,
    totalChannels: 0,
  };

  /**
   * Update an element's text content and briefly pulse its cyan neon glow
   * whenever the displayed value changes.
   * @param {HTMLElement | null} element
   * @param {string} nextText
   */
  function setGlowingValue(element, nextText) {
    if (!element) return;

    const changed = element.textContent !== nextText;
    element.textContent = nextText;

    if (changed) {
      element.classList.remove("is-updated");
      // Force reflow so consecutive updates replay the pulse animation
      void element.offsetWidth;
      element.classList.add("is-updated");
    }
  }

  /**
   * Update the Level HUD card.
   * @param {number} level
   * @param {number | null} [totalLevels]
   */
  function updateLevel(level, totalLevels = hudState.totalLevels) {
    hudState.level = Math.max(1, Math.floor(Number(level) || 1));
    hudState.totalLevels =
      totalLevels != null && Number.isFinite(Number(totalLevels))
        ? Math.max(1, Math.floor(Number(totalLevels)))
        : null;

    const text = hudState.totalLevels
      ? `${hudState.level} / ${hudState.totalLevels}`
      : String(hudState.level);

    setGlowingValue(hudElements.level, text);
  }

  /**
   * Update the Energy Pressure HUD card (clamped to 0–100%).
   * @param {number} pressure
   * @param {string} [unit="%"]
   */
  function updateEnergyPressure(pressure, unit = hudState.energyUnit) {
    const numeric = Number.isFinite(Number(pressure)) ? Number(pressure) : 0;
    hudState.energyPressure = Math.max(0, Math.min(100, Math.round(numeric)));
    hudState.energyUnit = unit;

    setGlowingValue(
      hudElements.energyPressure,
      `${hudState.energyPressure}${hudState.energyUnit}`
    );
  }

  /**
   * Update the Star Score HUD card.
   * @param {number} score
   */
  function updateStarScore(score) {
    const numeric = Number.isFinite(Number(score)) ? Number(score) : 0;
    hudState.starScore = Math.max(0, Math.round(numeric));

    setGlowingValue(
      hudElements.starScore,
      hudState.starScore.toLocaleString()
    );
  }

  /**
   * Update the Connected Channels HUD card and sync the glowing progress bar.
   * @param {number} connected
   * @param {number} [total]
   */
  function updateConnectedChannels(connected, total = hudState.totalChannels) {
    const safeTotal = Math.max(0, Math.floor(Number(total) || 0));
    const safeConnected = Math.max(
      0,
      safeTotal > 0
        ? Math.min(safeTotal, Math.floor(Number(connected) || 0))
        : Math.floor(Number(connected) || 0)
    );

    hudState.connectedChannels = safeConnected;
    hudState.totalChannels = safeTotal;

    setGlowingValue(
      hudElements.connectedChannels,
      `${safeConnected} / ${safeTotal}`
    );

    const percent =
      safeTotal > 0 ? Math.round((safeConnected / safeTotal) * 100) : 0;

    if (hudElements.progressFill) {
      hudElements.progressFill.style.width = `${percent}%`;
    }
    if (hudElements.progressBar) {
      hudElements.progressBar.setAttribute("aria-valuenow", String(percent));
    }
  }

  /**
   * Update any subset (or all) of the four HUD statistics at once.
   * @param {{
   *   level?: number,
   *   totalLevels?: number | null,
   *   energyPressure?: number,
   *   energyUnit?: string,
   *   starScore?: number,
   *   connectedChannels?: number,
   *   totalChannels?: number
   * }} [stats]
   */
  function updateHUD(stats = {}) {
    if ("level" in stats || "totalLevels" in stats) {
      updateLevel(
        stats.level ?? hudState.level,
        "totalLevels" in stats ? stats.totalLevels : hudState.totalLevels
      );
    }

    if ("energyPressure" in stats || "energyUnit" in stats) {
      updateEnergyPressure(
        stats.energyPressure ?? hudState.energyPressure,
        stats.energyUnit ?? hudState.energyUnit
      );
    }

    if ("starScore" in stats) {
      updateStarScore(stats.starScore);
    }

    if ("connectedChannels" in stats || "totalChannels" in stats) {
      updateConnectedChannels(
        stats.connectedChannels ?? hudState.connectedChannels,
        stats.totalChannels ?? hudState.totalChannels
      );
    }
  }

  /**
   * Reset HUD values to their initial state for a new run or level reset.
   * @param {number} [totalChannels=0]
   */
  function resetHUD(totalChannels = 0) {
    updateHUD({
      level: 1,
      totalLevels: hudState.totalLevels,
      energyPressure: 0,
      starScore: 0,
      connectedChannels: 0,
      totalChannels,
    });
  }

  /**
   * Return a shallow snapshot of the current HUD statistics.
   */
  function getHUDState() {
    return { ...hudState };
  }

  // Expose HUD API globally for gameplay integration
  window.LuthierHUD = {
    updateHUD,
    updateLevel,
    updateEnergyPressure,
    updateStarScore,
    updateConnectedChannels,
    resetHUD,
    getHUDState,
  };

  // Render initial HUD values on load
  updateHUD({
    level: hudState.level,
    energyPressure: hudState.energyPressure,
    starScore: hudState.starScore,
    connectedChannels: hudState.connectedChannels,
    totalChannels: hudState.totalChannels,
  });
})();

/* ==========================================================================
   900×600 Responsive Canvas Arena, Rendering Context & Animation Pipeline
   ========================================================================== */

(() => {
  "use strict";

  const LOGICAL_WIDTH = 900;
  const LOGICAL_HEIGHT = 600;
  const MAX_DPR = 2;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas ? canvas.getContext("2d") : null;

  if (!canvas || !ctx) {
    console.warn("LuthierCanvas: #gameCanvas or 2D rendering context unavailable.");
    return;
  }

  // Reusable palette aligned with styles.css
  const theme = {
    bgCenter: "#0c213d",
    bgEdge: "#040914",
    gridLine: "rgba(34, 230, 255, 0.065)",
    gridMajor: "rgba(34, 230, 255, 0.14)",
    reticle: "rgba(34, 230, 255, 0.22)",
    tileFill: "rgba(10, 26, 52, 0.88)",
    tileBorder: "rgba(34, 230, 255, 0.32)",
    tileActive: "rgba(140, 246, 255, 0.85)",
    beamCore: "#e8fcff",
    beamInner: "#8cf6ff",
    beamGlow: "#22e6ff",
  };

  // Grid geometry prepared for puzzle tiles
  const gridConfig = {
    cols: 9,
    rows: 6,
    tileSize: 80,
    gap: 8,
    originX: 0,
    originY: 0,
  };

  /**
   * Calculate centered tile position and dimensions based on grid size
   * inside the 900×600 logical canvas.
   * @param {number} cols
   * @param {number} rows
   * @param {{ gap?: number, paddingX?: number, paddingY?: number, tileSize?: number }} [options]
   */
  function calculateTileLayout(cols, rows, options = {}) {
    const safeCols = Math.max(1, Math.floor(cols));
    const safeRows = Math.max(1, Math.floor(rows));
    const gap = Number.isFinite(options.gap) ? Math.max(0, options.gap) : gridConfig.gap;
    const paddingX = Number.isFinite(options.paddingX) ? options.paddingX : 84;
    const paddingY = Number.isFinite(options.paddingY) ? options.paddingY : 64;

    const maxW = (LOGICAL_WIDTH - paddingX - (safeCols - 1) * gap) / safeCols;
    const maxH = (LOGICAL_HEIGHT - paddingY - (safeRows - 1) * gap) / safeRows;
    const tileSize = Number.isFinite(options.tileSize)
      ? Math.max(16, options.tileSize)
      : Math.floor(Math.max(24, Math.min(maxW, maxH)));

    const stride = tileSize + gap;
    const boardWidth = safeCols * tileSize + (safeCols - 1) * gap;
    const boardHeight = safeRows * tileSize + (safeRows - 1) * gap;
    const originX = Math.round((LOGICAL_WIDTH - boardWidth) / 2);
    const originY = Math.round((LOGICAL_HEIGHT - boardHeight) / 2);

    return {
      cols: safeCols,
      rows: safeRows,
      tileSize,
      gap,
      stride,
      boardWidth,
      boardHeight,
      originX,
      originY,
    };
  }

  /**
   * Configure the puzzle tile grid layout inside the 900×600 logical space.
   * @param {{ cols?: number, rows?: number, tileSize?: number, gap?: number }} [options]
   */
  function configureGrid(options = {}) {
    const cols = Number.isFinite(options.cols) ? options.cols : gridConfig.cols;
    const rows = Number.isFinite(options.rows) ? options.rows : gridConfig.rows;
    const layout = calculateTileLayout(cols, rows, options);

    gridConfig.cols = layout.cols;
    gridConfig.rows = layout.rows;
    gridConfig.tileSize = layout.tileSize;
    gridConfig.gap = layout.gap;
    gridConfig.originX = layout.originX;
    gridConfig.originY = layout.originY;

    return { ...layout };
  }

  /**
   * Convert grid coordinates (col, row) to logical pixel center (x, y).
   * @param {number} col
   * @param {number} row
   */
  function cellToPoint(col, row) {
    const stride = gridConfig.tileSize + gridConfig.gap;
    return {
      x: gridConfig.originX + col * stride + gridConfig.tileSize / 2,
      y: gridConfig.originY + row * stride + gridConfig.tileSize / 2,
    };
  }

  /**
   * Convert logical canvas coordinates (x, y) to grid cell { col, row } or null if outside.
   * @param {number} x
   * @param {number} y
   */
  function pointToCell(x, y) {
    const stride = gridConfig.tileSize + gridConfig.gap;
    const relX = x - gridConfig.originX;
    const relY = y - gridConfig.originY;
    if (relX < 0 || relY < 0) return null;

    const col = Math.floor(relX / stride);
    const row = Math.floor(relY / stride);
    if (col < 0 || col >= gridConfig.cols || row < 0 || row >= gridConfig.rows) {
      return null;
    }

    // Ignore clicks in the gap between tiles
    const localX = relX - col * stride;
    const localY = relY - row * stride;
    if (localX > gridConfig.tileSize || localY > gridConfig.tileSize) {
      return null;
    }

    return { col, row };
  }

  /**
   * Map a MouseEvent / PointerEvent / TouchEvent to logical 900×600 canvas coordinates.
   * @param {MouseEvent | PointerEvent | { clientX: number, clientY: number }} event
   */
  function getPointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };

    return {
      x: ((event.clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT,
    };
  }

  // Scene layers prepared for puzzle tiles, energy beams, and animation effects
  const scene = {
    stars: Array.from({ length: 36 }, (_, i) => ({
      x: ((i * 197) % 880) + 10,
      y: ((i * 113) % 580) + 10,
      r: 0.9 + (i % 3) * 0.55,
      phase: i * 0.7,
      speed: 1.2 + (i % 4) * 0.45,
    })),
    tiles: [],
    beams: [],
    pulses: [],
    particles: [],
    floatingNotes: [],
    hoveredCell: null,
    showGrid: true,
    customDraw: null,
  };

  // Animation loop state
  const loopState = {
    running: false,
    rafId: null,
    lastTime: 0,
    elapsed: 0,
    dpr: 1,
  };

  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  /**
   * Sync the canvas backing buffer for crisp HiDPI rendering while keeping
   * all drawing operations in logical 900×600 coordinates.
   */
  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const targetW = Math.round(LOGICAL_WIDTH * dpr);
    const targetH = Math.round(LOGICAL_HEIGHT * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH || loopState.dpr !== dpr) {
      canvas.width = targetW;
      canvas.height = targetH;
      loopState.dpr = dpr;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** Clear the logical 900×600 canvas frame. */
  function clear() {
    ctx.setTransform(loopState.dpr, 0, 0, loopState.dpr, 0, 0);
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  }

  /** Draw rounded rectangle path helper (cross-browser safe). */
  function traceRoundedRect(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  /** Layer 1: Dark navy acoustic workshop backdrop & subtle alignment reticle. */
  function drawBackground(time) {
    const radial = ctx.createRadialGradient(
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.5,
      40,
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.5,
      LOGICAL_WIDTH * 0.62
    );
    radial.addColorStop(0, theme.bgCenter);
    radial.addColorStop(1, theme.bgEdge);
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Twinkling ambient stars
    ctx.save();
    for (const star of scene.stars) {
      const twinkle = reducedMotionQuery.matches
        ? 0.45
        : 0.25 + 0.55 * (Math.sin(time * star.speed + star.phase) * 0.5 + 0.5);
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fillStyle = "#8cf6ff";
      ctx.globalAlpha = twinkle;
      ctx.fill();
    }
    ctx.restore();

    // Subtle breathing concentric acoustic ring at center
    const pulse = reducedMotionQuery.matches ? 0 : Math.sin(time * 1.4) * 0.5 + 0.5;
    ctx.save();
    ctx.strokeStyle = `rgba(34, 230, 255, ${(0.045 + pulse * 0.035).toFixed(3)})`;
    ctx.lineWidth = 1.25;
    [130, 210, 290].forEach((baseRadius, idx) => {
      ctx.beginPath();
      ctx.arc(
        LOGICAL_WIDTH * 0.5,
        LOGICAL_HEIGHT * 0.5,
        baseRadius + pulse * (idx + 1) * 2.5,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    });
    ctx.restore();

    if (!scene.showGrid) return;

    // Subtle calibration grid sized to the puzzle tile bounds
    const boardW = gridConfig.cols * gridConfig.tileSize + (gridConfig.cols - 1) * gridConfig.gap;
    const boardH = gridConfig.rows * gridConfig.tileSize + (gridConfig.rows - 1) * gridConfig.gap;

    ctx.save();
    ctx.lineWidth = 1;
    for (let row = 0; row < gridConfig.rows; row += 1) {
      for (let col = 0; col < gridConfig.cols; col += 1) {
        const x = gridConfig.originX + col * (gridConfig.tileSize + gridConfig.gap);
        const y = gridConfig.originY + row * (gridConfig.tileSize + gridConfig.gap);
        const isHovered =
          scene.hoveredCell &&
          scene.hoveredCell.col === col &&
          scene.hoveredCell.row === row;

        traceRoundedRect(x, y, gridConfig.tileSize, gridConfig.tileSize, 10);
        ctx.fillStyle = isHovered
          ? "rgba(34, 230, 255, 0.075)"
          : "rgba(6, 15, 32, 0.34)";
        ctx.fill();
        ctx.strokeStyle = isHovered ? "rgba(34, 230, 255, 0.42)" : theme.gridLine;
        ctx.stroke();
      }
    }

    // Outer optical bench frame around the tile grid
    traceRoundedRect(
      gridConfig.originX - 14,
      gridConfig.originY - 14,
      boardW + 28,
      boardH + 28,
      16
    );
    ctx.strokeStyle = theme.gridMajor;
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Layer 2: Render puzzle tile slots prepared for game logic.
   * Each tile may supply `{ col, row, rotation, active, draw(ctx, geom) }`.
   */
  function drawTiles(time) {
    if (!scene.tiles.length) return;

    const size = gridConfig.tileSize;
    const half = size / 2;

    for (const tile of scene.tiles) {
      const center = cellToPoint(tile.col, tile.row);
      const x = center.x - half;
      const y = center.y - half;

      const isSelected =
        window.LuthierGame &&
        window.LuthierGame.state &&
        window.LuthierGame.state.selection &&
        window.LuthierGame.state.selection.active &&
        window.LuthierGame.state.selection.cell &&
        window.LuthierGame.state.selection.cell.col === tile.col &&
        window.LuthierGame.state.selection.cell.row === tile.row;

      const borderColor = tile.active
        ? tile.color || theme.tileActive
        : tile.isFiller
          ? "rgba(62, 108, 168, 0.36)"
          : theme.tileBorder;

      ctx.save();
      traceRoundedRect(x, y, size, size, 12);
      ctx.fillStyle = tile.fill || theme.tileFill;
      ctx.fill();

      // Glowing rounded tile border
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = tile.active ? 2.2 : 1.35;
      ctx.shadowColor = tile.active ? tile.color || theme.beamGlow : "rgba(34, 230, 255, 0.25)";
      ctx.shadowBlur = tile.active ? 16 : 6;
      ctx.stroke();
      ctx.restore();

      // Animated yellow selection outline
      if (isSelected) {
        const pulse = reducedMotionQuery.matches ? 0.5 : Math.sin(time * 5) * 0.5 + 0.5;
        ctx.save();
        traceRoundedRect(x - 3, y - 3, size + 6, size + 6, 14);
        ctx.strokeStyle = "#ffd84d";
        ctx.lineWidth = 2.5 + pulse * 0.8;
        ctx.shadowColor = "#ffd84d";
        ctx.shadowBlur = 12 + pulse * 10;
        if (!reducedMotionQuery.matches) {
          ctx.setLineDash([10, 6]);
          ctx.lineDashOffset = -(time * 28);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Custom tile renderer hook for mirrors, prisms, emitters, resonators
      if (typeof tile.draw === "function") {
        ctx.save();
        ctx.translate(center.x, center.y);
        if (Number.isFinite(tile.rotation)) ctx.rotate(tile.rotation);
        tile.draw(ctx, { size, half, time, tile });
        ctx.restore();
      }
    }
  }

  /**
   * Layer 3: Multi-pass glowing energy beam renderer + faint route guide paths.
   * Each beam uses `{ points: Array<{x, y}>, color?, intensity?, animated? }`.
   */
  function drawBeams(time) {
    // Draw faint dashed guide paths for all configured routes so paths are always visible
    if (window.LuthierGame && window.LuthierGame.state && window.LuthierGame.state.routes) {
      for (const route of window.LuthierGame.state.routes) {
        if (!route.path || route.path.length < 2) continue;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(route.path[0].centerX, route.path[0].centerY);
        for (let i = 1; i < route.path.length; i += 1) {
          ctx.lineTo(route.path[i].centerX, route.path[i].centerY);
        }
        ctx.strokeStyle = route.color || theme.beamGlow;
        ctx.globalAlpha = route.connected ? 0.25 : 0.16;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 8]);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (!scene.beams.length) return;

    for (const beam of scene.beams) {
      const pts = beam.points;
      if (!Array.isArray(pts) || pts.length < 2) continue;

      const color = beam.color || theme.beamGlow;
      const intensity = Number.isFinite(beam.intensity) ? beam.intensity : 1;

      const tracePath = () => {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i += 1) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
      };

      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Outer neon bloom
      tracePath();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.28 * intensity;
      ctx.lineWidth = 10;
      ctx.shadowColor = color;
      ctx.shadowBlur = 22;
      ctx.stroke();

      // Mid plasma sheath
      tracePath();
      ctx.strokeStyle = theme.beamInner;
      ctx.globalAlpha = 0.72 * intensity;
      ctx.lineWidth = 4;
      ctx.shadowBlur = 10;
      ctx.stroke();

      // Bright white-cyan core
      tracePath();
      ctx.strokeStyle = theme.beamCore;
      ctx.globalAlpha = 0.96 * intensity;
      ctx.lineWidth = 1.8;
      ctx.shadowBlur = 4;
      ctx.stroke();

      // Animated energy orbs traveling along the route
      if (beam.animated !== false && !reducedMotionQuery.matches) {
        let totalLength = 0;
        const segLengths = [];
        for (let i = 0; i < pts.length - 1; i += 1) {
          const dx = pts[i + 1].x - pts[i].x;
          const dy = pts[i + 1].y - pts[i].y;
          const len = Math.hypot(dx, dy);
          segLengths.push(len);
          totalLength += len;
        }

        if (totalLength > 0) {
          const orbCount = beam.complete ? 3 : 1;
          const speed = beam.complete ? 0.42 : 0.28;
          const baseProgress = ((time * speed) + (beam.progressOffset || 0)) % 1;

          for (let o = 0; o < orbCount; o += 1) {
            const t = (baseProgress + o / orbCount) % 1;
            let dist = t * totalLength;
            let orbX = pts[0].x;
            let orbY = pts[0].y;

            for (let s = 0; s < segLengths.length; s += 1) {
              if (dist <= segLengths[s] || s === segLengths.length - 1) {
                const segT = segLengths[s] > 0 ? dist / segLengths[s] : 0;
                orbX = pts[s].x + (pts[s + 1].x - pts[s].x) * segT;
                orbY = pts[s].y + (pts[s + 1].y - pts[s].y) * segT;
                break;
              }
              dist -= segLengths[s];
            }

            ctx.beginPath();
            ctx.arc(orbX, orbY, 5.5, 0, Math.PI * 2);
            ctx.fillStyle = color;
            ctx.globalAlpha = 0.85 * intensity;
            ctx.shadowColor = color;
            ctx.shadowBlur = 16;
            ctx.fill();

            ctx.beginPath();
            ctx.arc(orbX, orbY, 2.5, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.globalAlpha = 1;
            ctx.shadowBlur = 6;
            ctx.fill();
          }
        }
      }

      ctx.restore();
    }
  }

  /** Layer 4: Expanding harmonic pulse rings triggered by connections or clicks. */
  function updateAndDrawPulses(dt) {
    if (!scene.pulses.length) return;

    for (let i = scene.pulses.length - 1; i >= 0; i -= 1) {
      const p = scene.pulses[i];
      p.age += dt;
      if (p.age >= p.duration) {
        scene.pulses.splice(i, 1);
        continue;
      }

      const progress = p.age / p.duration;
      const eased = 1 - Math.pow(1 - progress, 3);
      const radius = p.startRadius + (p.endRadius - p.startRadius) * eased;
      const alpha = (1 - progress) * p.alpha;

      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.5 * (1 - progress * 0.6);
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 14;
      ctx.stroke();
      ctx.restore();
    }
  }

  /** Layer 5: Colourful particle explosions & floating musical notes (velocity + lifetime). */
  function updateAndDrawParticles(dt) {
    if (scene.particles.length) {
      for (let i = scene.particles.length - 1; i >= 0; i -= 1) {
        const p = scene.particles[i];
        p.age += dt;
        if (p.age >= p.life) {
          scene.particles.splice(i, 1);
          continue;
        }

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;

        const alpha = Math.max(0, 1 - p.age / p.life);
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.restore();
      }
    }

    if (scene.floatingNotes.length) {
      const symbols = ["♪", "♫", "♩"];
      for (let i = scene.floatingNotes.length - 1; i >= 0; i -= 1) {
        const n = scene.floatingNotes[i];
        n.age += dt;
        if (n.age >= n.life) {
          scene.floatingNotes.splice(i, 1);
          continue;
        }

        n.x += n.vx * dt;
        n.y += n.vy * dt;

        const alpha = Math.max(0, 1 - n.age / n.life);
        ctx.save();
        ctx.font = `700 ${n.size}px "Segoe UI", system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = n.color;
        ctx.globalAlpha = alpha;
        ctx.shadowColor = n.color;
        ctx.shadowBlur = 12;
        ctx.fillText(n.symbol || symbols[i % symbols.length], n.x, n.y);
        ctx.restore();
      }
    }
  }

  /** Render one complete frame across all prepared layers. */
  function renderFrame(dt = 0) {
    clear();
    drawBackground(loopState.elapsed);
    drawTiles(loopState.elapsed);
    drawBeams(loopState.elapsed);
    updateAndDrawPulses(dt);
    updateAndDrawParticles(dt);

    if (typeof scene.customDraw === "function") {
      ctx.save();
      scene.customDraw(ctx, {
        width: LOGICAL_WIDTH,
        height: LOGICAL_HEIGHT,
        time: loopState.elapsed,
        dt,
        grid: gridConfig,
      });
      ctx.restore();
    }
  }

  function tick(now) {
    if (!loopState.running) return;

    const rawDt = loopState.lastTime ? (now - loopState.lastTime) / 1000 : 0;
    const dt = Math.min(rawDt, 0.05); // clamp dt to prevent jumps on tab switch
    loopState.lastTime = now;
    loopState.elapsed += dt;

    renderFrame(dt);
    loopState.rafId = window.requestAnimationFrame(tick);
  }

  function startLoop() {
    if (loopState.running) return;
    loopState.running = true;
    loopState.lastTime = 0;
    loopState.rafId = window.requestAnimationFrame(tick);
  }

  function stopLoop() {
    loopState.running = false;
    if (loopState.rafId != null) {
      window.cancelAnimationFrame(loopState.rafId);
      loopState.rafId = null;
    }
  }

  /** Spawn an expanding cyan energy ripple at logical canvas coordinates (x, y). */
  function spawnPulse(x, y, options = {}) {
    scene.pulses.push({
      x,
      y,
      startRadius: options.startRadius ?? 6,
      endRadius: options.endRadius ?? 58,
      duration: options.duration ?? 0.65,
      alpha: options.alpha ?? 0.85,
      color: options.color ?? theme.beamGlow,
      age: 0,
    });
  }

  // Subtle interactive tile highlight & click ripple ready for gameplay binding
  canvas.addEventListener("pointermove", (event) => {
    const pos = getPointerPosition(event);
    scene.hoveredCell = pointToCell(pos.x, pos.y);
  });

  canvas.addEventListener("pointerleave", () => {
    scene.hoveredCell = null;
  });

  canvas.addEventListener("pointerdown", (event) => {
    const pos = getPointerPosition(event);
    const cell = pointToCell(pos.x, pos.y);
    const target = cell ? cellToPoint(cell.col, cell.row) : pos;
    spawnPulse(target.x, target.y);
  });

  window.addEventListener("resize", () => {
    resizeCanvas();
    if (!loopState.running) renderFrame(0);
  });

  /** Spawn colourful particle explosion and floating musical notes at (x, y). */
  function spawnConnectionCelebration(x, y, color = "#22e6ff") {
    const palette = [color, "#8cf6ff", "#ffd84d", "#5effc8", "#ff79c6"];
    const count = 20;

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const speed = 70 + Math.random() * 130;
      scene.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2.5 + Math.random() * 3.5,
        color: palette[i % palette.length],
        age: 0,
        life: 0.65 + Math.random() * 0.45,
      });
    }

    const noteSymbols = ["♪", "♫", "♩"];
    for (let i = 0; i < 3; i += 1) {
      scene.floatingNotes.push({
        x: x + (i - 1) * 18,
        y: y - 6,
        vx: (i - 1) * 14 + (Math.random() - 0.5) * 10,
        vy: -(42 + Math.random() * 24),
        size: 16 + Math.random() * 4,
        symbol: noteSymbols[i % noteSymbols.length],
        color: palette[i % palette.length],
        age: 0,
        life: 1.15 + Math.random() * 0.35,
      });
    }
  }

  // Expose canvas API globally for puzzle tiles, beams, and animations
  window.LuthierCanvas = {
    canvas,
    ctx,
    width: LOGICAL_WIDTH,
    height: LOGICAL_HEIGHT,
    grid: gridConfig,
    calculateTileLayout,
    configureGrid,
    cellToPoint,
    pointToCell,
    getPointerPosition,
    resize: resizeCanvas,
    clear,
    render: renderFrame,
    start: startLoop,
    stop: stopLoop,
    spawnPulse,
    spawnConnectionCelebration,
    setTiles(tiles) {
      scene.tiles = Array.isArray(tiles) ? tiles : [];
    },
    setBeams(beams) {
      scene.beams = Array.isArray(beams) ? beams : [];
    },
    setShowGrid(visible) {
      scene.showGrid = Boolean(visible);
    },
    setCustomDraw(fn) {
      scene.customDraw = typeof fn === "function" ? fn : null;
    },
  };

  // Initialize context, grid, and live animation loop
  configureGrid({ cols: 9, rows: 6, gap: 8 });
  resizeCanvas();
  renderFrame(0);
  startLoop();
})();

/* ==========================================================================
   Game State Initialization: Level, Score, Pressure, Arrays & States
   ========================================================================== */

(() => {
  "use strict";

  const gameState = {
    // Core progression & metrics
    level: 1,
    score: 0,
    pressure: 0,

    // Animation tracking
    animation: {
      time: 0,
      deltaTime: 0,
      frame: 0,
      running: true,
      pulsePhase: 0,
    },

    // Core gameplay arrays
    tiles: [],
    routes: [],
    sources: [],
    targets: [],
    particles: [],
    musicalNotes: ["C4", "D4", "E4", "G4", "A4", "C5"],

    // Selection state
    selection: {
      active: false,
      cell: null,
      tile: null,
    },

    // Lifecycle & outcome states
    phase: "idle", // "idle" | "playing" | "paused" | "completed" | "failed"
    completion: {
      completed: false,
      completedAt: null,
      stars: 0,
      connectedCount: 0,
      totalTargets: 0,
    },
    failure: {
      failed: false,
      reason: "",
      failedAt: null,
    },
  };

  /**
   * Select a tile or grid cell.
   * @param {{ col: number, row: number } | null} cell
   * @param {object | null} [tile=null]
   */
  function setSelection(cell, tile = null) {
    gameState.selection.active = Boolean(cell || tile);
    gameState.selection.cell = cell ? { col: cell.col, row: cell.row } : null;
    gameState.selection.tile = tile;
  }

  /** Clear the current tile/cell selection. */
  function clearSelection() {
    setSelection(null, null);
  }

  /**
   * Transition into the completion state.
   * @param {{ stars?: number, connectedCount?: number, totalTargets?: number }} [summary]
   */
  function markCompleted(summary = {}) {
    gameState.phase = "completed";
    gameState.completion.completed = true;
    gameState.completion.completedAt = Date.now();
    gameState.completion.stars = summary.stars ?? gameState.completion.stars;
    gameState.completion.connectedCount =
      summary.connectedCount ?? gameState.targets.length;
    gameState.completion.totalTargets =
      summary.totalTargets ?? gameState.targets.length;

    gameState.failure.failed = false;
    gameState.failure.reason = "";
    gameState.failure.failedAt = null;

    const overlay = document.getElementById("completionOverlay");
    const titleEl = document.getElementById("completionTitle");
    const msgEl = document.getElementById("completionMessage");
    const finalScoreEl = document.getElementById("finalScore");
    const nextBtn = document.getElementById("nextLevelBtn");

    if (gameState.level === 1) {
      gameState.unlockedLevel = Math.max(gameState.unlockedLevel || 1, 2);
    }

    if (overlay) {
      const bonus = summary.bonusScore ?? 0;
      if (titleEl) titleEl.textContent = `Level ${gameState.level} Complete!`;
      if (msgEl) {
        msgEl.textContent =
          gameState.level === 1
            ? `Congratulations! Level 2 is now unlocked. (+${bonus} bonus)`
            : `Congratulations! You restored the Lost Symphony! (+${bonus} bonus)`;
      }
      if (finalScoreEl) finalScoreEl.textContent = gameState.score.toLocaleString();
      if (nextBtn) {
        nextBtn.hidden = false;
        nextBtn.textContent = gameState.level === 1 ? "Next: Level 2" : "Restart Finale";
      }
      const replayBtnEl = document.getElementById("replayBtn");
      if (replayBtnEl) replayBtnEl.textContent = "Replay";
      overlay.hidden = false;
    }
  }

  /**
   * Transition into the failure state.
   * @param {string} [reason="Energy pressure overload."]
   */
  function markFailed(reason = "Energy pressure overload.") {
    gameState.phase = "failed";
    gameState.failure.failed = true;
    gameState.failure.reason = reason;
    gameState.failure.failedAt = Date.now();

    gameState.completion.completed = false;
    gameState.completion.completedAt = null;

    const overlay = document.getElementById("completionOverlay");
    const titleEl = document.getElementById("completionTitle");
    const msgEl = document.getElementById("completionMessage");
    const finalScoreEl = document.getElementById("finalScore");
    const nextBtn = document.getElementById("nextLevelBtn");
    const replayBtnEl = document.getElementById("replayBtn");
    if (overlay) {
      if (titleEl) titleEl.textContent = "System Overload!";
      if (msgEl) msgEl.textContent = reason;
      if (finalScoreEl) finalScoreEl.textContent = gameState.score.toLocaleString();
      if (nextBtn) nextBtn.hidden = true;
      if (replayBtnEl) replayBtnEl.textContent = "Retry";
      overlay.hidden = false;
    }
  }

  /**
   * Reset all gameplay arrays, selection, completion, and failure states
   * for a fresh level or restart.
   * @param {{ level?: number, score?: number, pressure?: number }} [options]
   */
  function resetGameState(options = {}) {
    gameState.level = options.level ?? gameState.level;
    gameState.score = options.score ?? 0;
    gameState.pressure = options.pressure ?? 0;

    gameState.animation.time = 0;
    gameState.animation.deltaTime = 0;
    gameState.animation.frame = 0;
    gameState.animation.pulsePhase = 0;

    gameState.tiles.length = 0;
    gameState.routes.length = 0;
    gameState.sources.length = 0;
    gameState.targets.length = 0;
    gameState.particles.length = 0;

    clearSelection();

    gameState.phase = "idle";
    gameState.completion.completed = false;
    gameState.completion.completedAt = null;
    gameState.completion.stars = 0;
    gameState.completion.connectedCount = 0;
    gameState.completion.totalTargets = 0;

    gameState.failure.failed = false;
    gameState.failure.reason = "";
    gameState.failure.failedAt = null;

    if (window.LuthierHUD) {
      window.LuthierHUD.updateHUD({
        level: gameState.level,
        energyPressure: gameState.pressure,
        starScore: gameState.score,
        connectedChannels: 0,
        totalChannels: 0,
      });
    }
  }

  // Four-direction connection system: 0 = UP, 1 = RIGHT, 2 = DOWN, 3 = LEFT
  const DIRECTIONS = {
    UP: 0,
    RIGHT: 1,
    DOWN: 2,
    LEFT: 3,
  };

  const DIR_VECTORS = [
    { name: "up", dx: 0, dy: -1, angle: -Math.PI / 2 },
    { name: "right", dx: 1, dy: 0, angle: 0 },
    { name: "down", dx: 0, dy: 1, angle: Math.PI / 2 },
    { name: "left", dx: -1, dy: 0, angle: Math.PI },
  ];

  function getOppositeDirection(dir) {
    return (dir + 2) % 4;
  }

  function rotateConnections(connections, steps = 1) {
    const shift = ((steps % 4) + 4) % 4;
    return connections.map((dir) => (dir + shift) % 4);
  }

  /**
   * Calculate cardinal direction (0..3) from one grid cell to an adjacent cell.
   * @param {{ col: number, row: number }} from
   * @param {{ col: number, row: number }} to
   */
  function getDirectionBetween(from, to) {
    const dx = to.col - from.col;
    const dy = to.row - from.row;
    if (dx === 0 && dy === -1) return DIRECTIONS.UP;
    if (dx === 1 && dy === 0) return DIRECTIONS.RIGHT;
    if (dx === 0 && dy === 1) return DIRECTIONS.DOWN;
    if (dx === -1 && dy === 0) return DIRECTIONS.LEFT;
    return null;
  }

  /**
   * Draw a 4-direction coloured connector tile with glowing circular sources,
   * multi-ring pulsing targets (SOURCE / TARGET / PERFECT), and central crystals.
   */
  function drawConnectorTile(ctx, { half, tile, time }) {
    const armLen = half * 0.84;
    const active = Boolean(tile.active);
    const routeColor = tile.color || "#22e6ff";
    const pulse = reducedMotionQuery.matches ? 0.5 : Math.sin(time * 4.2) * 0.5 + 0.5;
    const armColor = active
      ? routeColor
      : tile.isFiller
        ? "rgba(62, 108, 168, 0.5)"
        : "rgba(120, 175, 210, 0.58)";

    ctx.save();
    ctx.lineCap = "round";

    // Coloured connector arms (up, right, down, left)
    for (const dir of tile.connections) {
      const vec = DIR_VECTORS[dir];
      if (!vec) continue;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(vec.dx * armLen, vec.dy * armLen);
      ctx.strokeStyle = armColor;
      ctx.lineWidth = active ? 6 : 4;
      if (active) {
        ctx.shadowColor = routeColor;
        ctx.shadowBlur = 12;
      }
      ctx.stroke();

      if (active) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(vec.dx * armLen, vec.dy * armLen);
        ctx.strokeStyle = "#e8fcff";
        ctx.lineWidth = 2;
        ctx.shadowBlur = 0;
        ctx.stroke();
      }
    }

    if (tile.isSource) {
      // Glowing circular source with pulsing halo
      const outerR = 16 + pulse * 3;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.strokeStyle = routeColor;
      ctx.globalAlpha = 0.35 + pulse * 0.35;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = routeColor;
      ctx.shadowBlur = 16;
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fillStyle = routeColor;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();

      // SOURCE label
      ctx.font = '700 8px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#e8fcff";
      ctx.shadowColor = routeColor;
      ctx.shadowBlur = 8;
      ctx.fillText("SOURCE", 0, half - 9);
    } else if (tile.isTarget) {
      // Multi-ring pulsing target
      const targetColor = active ? "#5effc8" : routeColor;
      const rings = [
        { r: 17 + pulse * 2.5, width: 1.8, alpha: active ? 0.85 : 0.42 },
        { r: 11.5 + pulse * 1.2, width: 2, alpha: active ? 0.95 : 0.6 },
        { r: 6, width: 2, alpha: 1 },
      ];

      rings.forEach((ring, idx) => {
        ctx.beginPath();
        ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
        ctx.strokeStyle = targetColor;
        ctx.globalAlpha = ring.alpha;
        ctx.lineWidth = ring.width;
        ctx.shadowColor = targetColor;
        ctx.shadowBlur = active ? 18 : 10;
        ctx.stroke();

        if (idx === 2) {
          ctx.fillStyle = active ? "#e8fcff" : "#0b1a36";
          ctx.fill();
        }
      });

      // TARGET / PERFECT label based on connection status
      ctx.globalAlpha = 1;
      ctx.font = '800 8px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = active ? "#5effc8" : "#8cf6ff";
      ctx.shadowColor = targetColor;
      ctx.shadowBlur = active ? 12 : 6;
      ctx.fillText(active ? "PERFECT" : "TARGET", 0, half - 9);
    } else {
      // Central faceted crystal for conduit tiles
      const crystalR = 9;
      ctx.beginPath();
      ctx.moveTo(0, -crystalR);
      ctx.lineTo(crystalR * 0.78, 0);
      ctx.lineTo(0, crystalR);
      ctx.lineTo(-crystalR * 0.78, 0);
      ctx.closePath();

      ctx.fillStyle = active
        ? routeColor
        : tile.isFiller
          ? "#183158"
          : "#21436e";
      ctx.shadowColor = active ? routeColor : "rgba(34, 230, 255, 0.25)";
      ctx.shadowBlur = active ? 16 : 4;
      ctx.fill();

      ctx.lineWidth = 1.5;
      ctx.strokeStyle = active ? "#ffffff" : "rgba(140, 246, 255, 0.45)";
      ctx.stroke();

      // Inner crystal facet highlight
      ctx.beginPath();
      ctx.moveTo(0, -crystalR * 0.55);
      ctx.lineTo(crystalR * 0.35, 0);
      ctx.lineTo(0, crystalR * 0.2);
      ctx.lineTo(-crystalR * 0.35, 0);
      ctx.closePath();
      ctx.fillStyle = active ? "rgba(255, 255, 255, 0.72)" : "rgba(140, 246, 255, 0.22)";
      ctx.shadowBlur = 0;
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Check neighbouring tile connections for all independent energy routes.
   * Returns valid (complete) routes, per-route traversal results, and counts.
   */
  function getValidRoutes() {
    const tileByKey = new Map();
    gameState.tiles.forEach((tile) => {
      tileByKey.set(`${tile.col},${tile.row}`, tile);
    });

    const validRoutes = [];
    const routeResults = [];

    gameState.routes.forEach((route, idx) => {
      const points = [];
      const traversedTiles = [];
      let isValid = true;

      for (let i = 0; i < route.path.length; i += 1) {
        const curr = route.path[i];
        const currTile = tileByKey.get(`${curr.col},${curr.row}`);
        if (!currTile) {
          isValid = false;
          break;
        }

        traversedTiles.push(currTile);
        points.push({ x: curr.centerX, y: curr.centerY });

        if (i < route.path.length - 1) {
          const next = route.path[i + 1];
          const dir = getDirectionBetween(curr, next);
          const nextTile = tileByKey.get(`${next.col},${next.row}`);
          const opp = dir !== null ? getOppositeDirection(dir) : null;

          if (
            dir === null ||
            !nextTile ||
            !currTile.connections.includes(dir) ||
            !nextTile.connections.includes(opp)
          ) {
            isValid = false;
            break;
          }
        }
      }

      const result = {
        route,
        index: idx,
        isValid,
        points,
        traversedTiles,
      };
      routeResults.push(result);
      if (isValid) {
        validRoutes.push(result);
      }
    });

    return {
      validRoutes,
      routeResults,
      connectedCount: validRoutes.length,
      totalChannels: gameState.routes.length,
    };
  }

  const prevRouteLengths = new Map();

  /**
   * Trace energy paths from each source through connected 4-direction tiles,
   * lighting up complete routes, resetting beam progress when a connection breaks,
   * and updating connected channels & completion state.
   */
  function traceEnergyPaths() {
    gameState.tiles.forEach((tile) => {
      tile.active = tile.type === "source";
    });

    const { routeResults, connectedCount, totalChannels } = getValidRoutes();
    const activeBeams = [];

    routeResults.forEach(({ route, index, isValid, points, traversedTiles }) => {
      const wasConnected = route.connected;
      const prevLen = prevRouteLengths.get(route.id) ?? 0;
      const brokeConnection = traversedTiles.length < prevLen || (!isValid && wasConnected);
      prevRouteLengths.set(route.id, traversedTiles.length);

      route.connected = isValid;
      if (gameState.targets[index]) {
        gameState.targets[index].connected = isValid;
      }

      if (!wasConnected && isValid && window.LuthierCanvas && gameState.targets[index]) {
        const tgt = gameState.targets[index];
        window.LuthierCanvas.spawnConnectionCelebration(tgt.centerX, tgt.centerY, route.color);
      }

      // Light up all tiles along connected/traversed routes
      traversedTiles.forEach((tile) => {
        tile.active = true;
      });

      if (points.length >= 2) {
        activeBeams.push({
          id: route.id,
          color: route.color,
          intensity: isValid ? 1 : 0.6,
          complete: isValid,
          animated: true,
          progressOffset: brokeConnection ? 0 : undefined,
          points,
        });
      }
    });

    if (window.LuthierCanvas) {
      window.LuthierCanvas.setBeams(activeBeams);
    }

    if (window.LuthierHUD) {
      window.LuthierHUD.updateHUD({
        energyPressure: gameState.pressure,
        connectedChannels: connectedCount,
        totalChannels,
      });
    }

    if (totalChannels > 0 && connectedCount === totalChannels) {
      const remainingPressure = Math.max(0, 100 - gameState.pressure);
      const completionBonus = totalChannels * 250;
      const pressureBonus = remainingPressure * 10;
      const bonusScore = completionBonus + pressureBonus;
      gameState.score += bonusScore;

      if (window.LuthierHUD) {
        window.LuthierHUD.updateStarScore(gameState.score);
      }

      markCompleted({
        stars: remainingPressure >= 50 ? 3 : remainingPressure >= 20 ? 2 : 1,
        bonusScore,
        connectedCount,
        totalTargets: totalChannels,
      });
    }

    return { connectedCount, totalChannels };
  }

  const PRESSURE_PER_ROTATION = 10;

  /**
   * Rotate a rotatable connector tile clockwise (+1) or anticlockwise (-1),
   * update connections, increase energy pressure, and disable rotation after
   * completion or failure.
   * @param {number} col
   * @param {number} row
   * @param {number} [steps=1]
   */
  function rotateTile(col, row, steps = 1) {
    if (
      gameState.phase !== "playing" ||
      gameState.completion.completed ||
      gameState.failure.failed
    ) {
      return false;
    }

    const tile = gameState.tiles.find((t) => t.col === col && t.row === row);
    if (!tile || !tile.rotatable) return false;

    tile.rotationSteps = (((tile.rotationSteps + steps) % 4) + 4) % 4;
    tile.connections = rotateConnections(tile.baseConnections, tile.rotationSteps);
    setSelection({ col, row }, tile);

    // Increase energy pressure after each rotation
    gameState.pressure = Math.min(100, gameState.pressure + PRESSURE_PER_ROTATION);

    const { connectedCount, totalChannels } = traceEnergyPaths();

    // Fail if pressure reaches 100% without completing all channels
    if (
      gameState.pressure >= 100 &&
      totalChannels > 0 &&
      connectedCount < totalChannels
    ) {
      markFailed("Energy pressure overload!");
    }

    return true;
  }

  function rotateClockwise(col, row) {
    return rotateTile(col, row, 1);
  }

  function rotateAnticlockwise(col, row) {
    return rotateTile(col, row, -1);
  }

  // Left-click / touch rotates clockwise; right-click rotates anticlockwise
  if (window.LuthierCanvas && window.LuthierCanvas.canvas) {
    window.LuthierCanvas.canvas.addEventListener("pointerdown", (event) => {
      if (event.button === 2) return;
      const pos = window.LuthierCanvas.getPointerPosition(event);
      const cell = window.LuthierCanvas.pointToCell(pos.x, pos.y);
      if (cell) {
        rotateClockwise(cell.col, cell.row);
      }
    });

    window.LuthierCanvas.canvas.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      const pos = window.LuthierCanvas.getPointerPosition(event);
      const cell = window.LuthierCanvas.pointToCell(pos.x, pos.y);
      if (cell) {
        rotateAnticlockwise(cell.col, cell.row);
      }
    });
  }

  // Level configurations with coordinate-based energy paths
  const LEVELS = {
    1: {
      level: 1,
      name: "Prelude in Cyan",
      cols: 6,
      rows: 4,
      gap: 10,
      routes: [
        {
          id: "ch-1",
          note: "C4",
          color: "#22e6ff",
          path: [
            { col: 0, row: 0 },
            { col: 1, row: 0 },
            { col: 2, row: 0 },
            { col: 2, row: 1 },
            { col: 3, row: 1 },
            { col: 4, row: 1 },
            { col: 5, row: 1 },
          ],
        },
        {
          id: "ch-2",
          note: "G4",
          color: "#4df0ff",
          path: [
            { col: 0, row: 3 },
            { col: 1, row: 3 },
            { col: 1, row: 2 },
            { col: 2, row: 2 },
            { col: 3, row: 2 },
            { col: 4, row: 2 },
            { col: 4, row: 3 },
            { col: 5, row: 3 },
          ],
        },
      ],
    },
    2: {
      level: 2,
      name: "Harmonic Convergence",
      cols: 7,
      rows: 5,
      gap: 10,
      routes: [
        {
          id: "ch-1",
          note: "C4",
          color: "#22e6ff",
          path: [
            { col: 0, row: 0 },
            { col: 1, row: 0 },
            { col: 2, row: 0 },
            { col: 2, row: 1 },
            { col: 3, row: 1 },
            { col: 4, row: 1 },
            { col: 5, row: 1 },
            { col: 6, row: 1 },
          ],
        },
        {
          id: "ch-2",
          note: "E4",
          color: "#4df0ff",
          path: [
            { col: 0, row: 2 },
            { col: 1, row: 2 },
            { col: 1, row: 3 },
            { col: 2, row: 3 },
            { col: 3, row: 3 },
            { col: 3, row: 2 },
            { col: 4, row: 2 },
            { col: 5, row: 2 },
            { col: 6, row: 2 },
          ],
        },
        {
          id: "ch-3",
          note: "A4",
          color: "#8cf6ff",
          path: [
            { col: 0, row: 4 },
            { col: 1, row: 4 },
            { col: 2, row: 4 },
            { col: 3, row: 4 },
            { col: 4, row: 4 },
            { col: 4, row: 3 },
            { col: 5, row: 3 },
            { col: 5, row: 4 },
            { col: 6, row: 4 },
          ],
        },
      ],
    },
  };

  /**
   * Calculate centered tile layout and assign pixel coordinates (x, y, centerX, centerY,
   * width, height) to a level's route waypoints.
   * @param {object} config
   */
  function assignLevelPixelCoordinates(config) {
    if (!config || !window.LuthierCanvas) return null;

    const layout = window.LuthierCanvas.calculateTileLayout(config.cols, config.rows, {
      gap: config.gap,
    });
    config.layout = layout;

    config.routes.forEach((route) => {
      route.path.forEach((pt) => {
        const x = layout.originX + pt.col * layout.stride;
        const y = layout.originY + pt.row * layout.stride;
        pt.x = x;
        pt.y = y;
        pt.centerX = x + layout.tileSize / 2;
        pt.centerY = y + layout.tileSize / 2;
        pt.width = layout.tileSize;
        pt.height = layout.tileSize;
      });
    });

    return layout;
  }

  // Pre-assign centered pixel coordinates for both Level 1 (6×4) and Level 2 (7×5)
  Object.values(LEVELS).forEach(assignLevelPixelCoordinates);

  /**
   * Generate puzzle tiles from configured energy paths, assigning grid
   * coordinates, pixel positions, colors, route IDs, connections, and
   * source/target markers.
   * @param {object} config
   * @param {object} [layout]
   */
  function generatePuzzleTiles(config, layout = config.layout) {
    const tileMap = new Map();

    config.routes.forEach((route) => {
      route.path.forEach((pt, idx) => {
        const key = `${pt.col},${pt.row}`;
        if (tileMap.has(key)) return;

        const isSource = idx === 0;
        const isTarget = idx === route.path.length - 1;
        const baseConnections = [];

        if (idx > 0) {
          const prevDir = getDirectionBetween(pt, route.path[idx - 1]);
          if (prevDir !== null) baseConnections.push(prevDir);
        }
        if (idx < route.path.length - 1) {
          const nextDir = getDirectionBetween(pt, route.path[idx + 1]);
          if (nextDir !== null) baseConnections.push(nextDir);
        }

        const rotatable = !isSource && !isTarget;
        const initialRotation = rotatable ? (idx % 3) + 1 : 0;

        tileMap.set(key, {
          col: pt.col,
          row: pt.row,
          x: pt.x,
          y: pt.y,
          centerX: pt.centerX,
          centerY: pt.centerY,
          width: layout ? layout.tileSize : pt.width,
          height: layout ? layout.tileSize : pt.height,
          color: route.color,
          routeId: route.id,
          note: route.note,
          isSource,
          isTarget,
          type: isSource ? "source" : isTarget ? "target" : "conduit",
          rotatable,
          rotationSteps: initialRotation,
          baseConnections,
          connections: rotateConnections(baseConnections, initialRotation),
          active: isSource,
          draw: drawConnectorTile,
        });
      });
    });

    // Fill remaining unused grid spaces with randomly oriented horizontal/vertical muted-blue tiles
    const tileSize = layout ? layout.tileSize : 64;
    const stride = layout ? layout.stride : tileSize;
    const originX = layout ? layout.originX : 0;
    const originY = layout ? layout.originY : 0;

    for (let row = 0; row < config.rows; row += 1) {
      for (let col = 0; col < config.cols; col += 1) {
        const key = `${col},${row}`;
        if (tileMap.has(key)) continue;

        const isHorizontal = Math.random() < 0.5;
        const baseConnections = isHorizontal
          ? [DIRECTIONS.LEFT, DIRECTIONS.RIGHT]
          : [DIRECTIONS.UP, DIRECTIONS.DOWN];

        const x = originX + col * stride;
        const y = originY + row * stride;

        tileMap.set(key, {
          col,
          row,
          x,
          y,
          centerX: x + tileSize / 2,
          centerY: y + tileSize / 2,
          width: tileSize,
          height: tileSize,
          color: "#2b4c7e",
          fill: "rgba(9, 22, 46, 0.72)",
          routeId: null,
          note: null,
          isSource: false,
          isTarget: false,
          isFiller: true,
          type: "conduit",
          rotatable: true,
          rotationSteps: 0,
          baseConnections,
          connections: [...baseConnections],
          active: false,
          draw: drawConnectorTile,
        });
      }
    }

    return Array.from(tileMap.values());
  }

  /**
   * Generate a level and reset tiles, routes, particles, notes, pressure,
   * selection, and game states, then update the HUD and canvas.
   * @param {number} [levelNumber=1]
   */
  function makeLevel(levelNumber = 1) {
    const config = LEVELS[levelNumber] || LEVELS[1];

    // Reset tiles, routes, sources, targets, particles, notes, pressure, selection & states
    resetGameState({ level: config.level, score: gameState.score, pressure: 0 });
    const overlay = document.getElementById("completionOverlay");
    if (overlay) overlay.hidden = true;
    gameState.musicalNotes = config.routes.map((r) => r.note);
    gameState.phase = "playing";

    const layout = window.LuthierCanvas
      ? window.LuthierCanvas.configureGrid({
          cols: config.cols,
          rows: config.rows,
          gap: config.gap,
        })
      : config.layout;

    config.routes.forEach((route) => {
      const start = route.path[0];
      const end = route.path[route.path.length - 1];

      gameState.sources.push({
        id: `${route.id}-src`,
        col: start.col,
        row: start.row,
        x: start.x,
        y: start.y,
        centerX: start.centerX,
        centerY: start.centerY,
        note: route.note,
        color: route.color,
      });

      gameState.targets.push({
        id: `${route.id}-tgt`,
        col: end.col,
        row: end.row,
        x: end.x,
        y: end.y,
        centerX: end.centerX,
        centerY: end.centerY,
        note: route.note,
        color: route.color,
        connected: false,
      });

      gameState.routes.push({
        id: route.id,
        note: route.note,
        color: route.color,
        path: route.path.map((pt) => ({ ...pt })),
        connected: false,
      });
    });

    const generatedTiles = generatePuzzleTiles(config, layout);
    gameState.tiles.push(...generatedTiles);

    if (window.LuthierCanvas) {
      window.LuthierCanvas.setTiles(gameState.tiles);
    }

    traceEnergyPaths();

    if (window.LuthierHUD) {
      window.LuthierHUD.updateHUD({
        level: config.level,
        totalLevels: Object.keys(LEVELS).length,
        energyPressure: gameState.pressure,
        starScore: gameState.score,
      });
    }

    if (window.LuthierCanvas) {
      window.LuthierCanvas.render(0);
    }

    return config;
  }

  /** Alias for makeLevel. */
  function loadLevel(levelNumber) {
    return makeLevel(levelNumber);
  }

  /**
   * Identify all incorrectly oriented rotatable route connectors.
   */
  function getMisalignedTiles() {
    return gameState.tiles.filter(
      (t) => t.rotatable && !t.isFiller && t.rotationSteps !== 0
    );
  }

  /**
   * Identify and automatically select an incorrectly oriented connector
   * with the animated yellow highlight and a golden pulse.
   */
  function showHint() {
    if (
      gameState.phase !== "playing" ||
      gameState.completion.completed ||
      gameState.failure.failed
    ) {
      return null;
    }

    const misaligned = getMisalignedTiles();
    if (!misaligned.length) return null;

    const currentCell = gameState.selection.cell;
    let nextIndex = 0;
    if (currentCell) {
      const idx = misaligned.findIndex(
        (t) => t.col === currentCell.col && t.row === currentCell.row
      );
      if (idx !== -1) {
        nextIndex = (idx + 1) % misaligned.length;
      }
    }

    const targetTile = misaligned[nextIndex];
    setSelection({ col: targetTile.col, row: targetTile.row }, targetTile);
    if (window.LuthierCanvas) {
      window.LuthierCanvas.spawnPulse(targetTile.centerX, targetTile.centerY, {
        color: "#ffd84d",
      });
    }
    return targetTile;
  }

  /**
   * Move tile selection by (dx, dy) within the current grid bounds.
   */
  function moveSelection(dx, dy) {
    if (
      gameState.phase !== "playing" ||
      gameState.completion.completed ||
      gameState.failure.failed
    ) {
      return;
    }
    const grid = window.LuthierCanvas ? window.LuthierCanvas.grid : { cols: 6, rows: 4 };
    const curr = gameState.selection.cell || { col: 0, row: 0 };
    const nextCol = Math.max(0, Math.min(grid.cols - 1, curr.col + dx));
    const nextRow = Math.max(0, Math.min(grid.rows - 1, curr.row + dy));
    const tile =
      gameState.tiles.find((t) => t.col === nextCol && t.row === nextRow) || null;
    setSelection({ col: nextCol, row: nextRow }, tile);
  }

  function getSelectedOrFirstRotatable() {
    if (gameState.selection.cell) {
      return gameState.selection.cell;
    }
    const first = gameState.tiles.find((t) => t.rotatable);
    if (first) {
      setSelection({ col: first.col, row: first.row }, first);
      return { col: first.col, row: first.row };
    }
    return null;
  }

  // Wire gameplay buttons
  const level1Btn = document.getElementById("level1Btn");
  const level2Btn = document.getElementById("level2Btn");
  const rotateLeftBtn = document.getElementById("rotateLeftBtn");
  const rotateRightBtn = document.getElementById("rotateRightBtn");
  const hintBtn = document.getElementById("hintBtn");
  const resetBtn = document.getElementById("resetBtn");
  const replayBtn = document.getElementById("replayBtn");
  const nextLevelBtn = document.getElementById("nextLevelBtn");

  if (level1Btn) {
    level1Btn.addEventListener("click", () => makeLevel(1));
  }

  if (level2Btn) {
    level2Btn.addEventListener("click", () => makeLevel(2));
  }

  if (rotateLeftBtn) {
    rotateLeftBtn.addEventListener("click", () => {
      const cell = getSelectedOrFirstRotatable();
      if (cell) rotateAnticlockwise(cell.col, cell.row);
    });
  }

  if (rotateRightBtn) {
    rotateRightBtn.addEventListener("click", () => {
      const cell = getSelectedOrFirstRotatable();
      if (cell) rotateClockwise(cell.col, cell.row);
    });
  }

  if (hintBtn) {
    hintBtn.addEventListener("click", showHint);
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => makeLevel(gameState.level));
  }

  if (replayBtn) {
    replayBtn.addEventListener("click", () => makeLevel(gameState.level));
  }

  if (nextLevelBtn) {
    nextLevelBtn.addEventListener("click", () => {
      if (gameState.level === 1 && (gameState.unlockedLevel || 1) >= 2) {
        makeLevel(2);
      } else {
        makeLevel(gameState.level);
      }
    });
  }

  // Keyboard controls: Arrow keys (select), Spacebar (rotate), R (restart)
  window.addEventListener("keydown", (event) => {
    if (event.target && /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) {
      return;
    }

    switch (event.key) {
      case "ArrowUp":
        event.preventDefault();
        moveSelection(0, -1);
        break;
      case "ArrowRight":
        event.preventDefault();
        moveSelection(1, 0);
        break;
      case "ArrowDown":
        event.preventDefault();
        moveSelection(0, 1);
        break;
      case "ArrowLeft":
        event.preventDefault();
        moveSelection(-1, 0);
        break;
      case " ":
      case "Spacebar": {
        event.preventDefault();
        const cell = getSelectedOrFirstRotatable();
        if (cell) rotateClockwise(cell.col, cell.row);
        break;
      }
      case "r":
      case "R":
        event.preventDefault();
        makeLevel(gameState.level);
        break;
      default:
        break;
    }
  });

  // Expose game state and state-transition helpers globally
  window.LuthierGame = {
    state: gameState,
    directions: DIRECTIONS,
    levels: LEVELS,
    makeLevel,
    markLevel: makeLevel,
    loadLevel,
    generatePuzzleTiles,
    rotateTile,
    rotateClockwise,
    rotateAnticlockwise,
    getValidRoutes,
    getValidRoute: getValidRoutes,
    traceEnergyPaths,
    getDirectionBetween,
    rotateConnections,
    setSelection,
    clearSelection,
    getMisalignedTiles,
    showHint,
    markCompleted,
    markFailed,
    resetGameState,
  };

  // Initialize Level 1 (6×4) on startup
  loadLevel(1);
})();
