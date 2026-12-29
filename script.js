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

  // Render initial values on load
  updateHUD({
    level: hudState.level,
    energyPressure: hudState.energyPressure,
    starScore: hudState.starScore,
    connectedChannels: hudState.connectedChannels,
    totalChannels: hudState.totalChannels,
  });
})();
