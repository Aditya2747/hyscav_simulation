(() => {
  const DATA = window.HYSCAV_DATA;
  const PRESET_ORDER = ["professor", "vault", "txorigin", "safetoken"];

  const state = {
    presetId: "professor",
    speed: 1,
    compareBF: false,
    playing: false,
    stageIndex: 0, // 0 = idle
    stages: [],
    completedStages: new Set(),
    selectedInspector: null,
    timerId: null,
    stageTimeouts: [],
    rafIds: []
  };

  const els = {
    globalLed: document.getElementById("globalLed"),
    stagePill: document.getElementById("stagePill"),
    presetBtns: Array.from(document.querySelectorAll(".preset-btn")),
    btnRun: document.getElementById("btnRun"),
    btnStep: document.getElementById("btnStep"),
    btnPause: document.getElementById("btnPause"),
    btnReset: document.getElementById("btnReset"),
    btnSpeed: document.getElementById("btnSpeed"),
    btnCompare: document.getElementById("btnCompare"),
    schematicStage: document.getElementById("schematicStage"),
    pulseLayer: document.getElementById("pulseLayer"),
    bypassRailBadge: document.getElementById("bypassRailBadge"),
    bfWasteBadge: document.getElementById("bfWasteBadge"),
    featureMatrix: document.getElementById("featureMatrix"),
    codeFilename: document.getElementById("codeFilename"),
    codeSyncTag: document.getElementById("codeSyncTag"),
    codeViewer: document.getElementById("codeViewer"),
    inspectorDrawer: document.getElementById("inspectorDrawer"),
    drawerTitle: document.getElementById("drawerTitle"),
    drawerBody: document.getElementById("drawerBody"),
    btnCloseDrawer: document.getElementById("btnCloseDrawer")
  };

  function getPreset() {
    return DATA.presets[state.presetId];
  }

  function getStagesForPreset(preset) {
    if (preset.router.mode === "BYPASS_DIRECT") {
      return ["slither", "features", "ml", "router", "merger"];
    }
    return ["slither", "features", "ml", "router", "dynamic", "merger"];
  }

  function buildFeatureMatrixSkeleton() {
    els.featureMatrix.innerHTML = "";
    DATA.featureCatalog.forEach((feat) => {
      const cell = document.createElement("div");
      cell.className = "f-cell";
      cell.dataset.key = feat.key;
      cell.title = feat.label;
      els.featureMatrix.appendChild(cell);
    });
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function highlightSolidity(line) {
    const escaped = escapeHtml(line);
    const commentIdx = escaped.indexOf("//");
    let codePart = commentIdx >= 0 ? escaped.slice(0, commentIdx) : escaped;
    const commentPart = commentIdx >= 0 ? `<span class="tok-cmt">${escaped.slice(commentIdx)}</span>` : "";

    // Single-pass tokenizer over non-comment code to avoid corrupting HTML attributes
    const tokenRe = /(&quot;.*?&quot;|".*?"|\b(?:pragma|solidity|contract|function|mapping|public|external|view|payable|returns|return|require|emit|event|constructor|constant|if|else)\b|\b(?:address|uint256|bool|string|uint)\b|\b\d+\b)/g;
    codePart = codePart.replace(tokenRe, (match) => {
      if (match.startsWith('"') || match.startsWith("&quot;")) {
        return `<span class="tok-str">${match}</span>`;
      }
      if (/^(address|uint256|bool|string|uint)$/.test(match)) {
        return `<span class="tok-type">${match}</span>`;
      }
      if (/^\d+$/.test(match)) {
        return `<span class="tok-num">${match}</span>`;
      }
      return `<span class="tok-kw">${match}</span>`;
    });

    return codePart + commentPart;
  }

  function renderCode(highlightStageKey = null) {
    const preset = getPreset();
    els.codeFilename.textContent = preset.filename;
    const hl = highlightStageKey ? preset.lineHighlights[highlightStageKey] : null;
    const hlSet = new Set(hl ? hl.lines : []);

    els.codeViewer.innerHTML = preset.code
      .map((line, idx) => {
        const lineNum = idx + 1;
        const cls = hlSet.has(lineNum) ? `code-line hl-${hl.severity}` : "code-line";
        return `<div class="${cls}" data-line="${lineNum}"><span class="ln">${lineNum}</span><span class="lc">${highlightSolidity(line) || " "}</span></div>`;
      })
      .join("");

    if (hl && hl.lines.length > 0) {
      els.codeSyncTag.textContent = hl.tag;
      els.codeSyncTag.className = `code-sync-pill mono ${hl.severity}`;
      const firstLineEl = els.codeViewer.querySelector(`[data-line="${hl.lines[0]}"]`);
      if (firstLineEl) {
        firstLineEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    } else if (hl) {
      els.codeSyncTag.textContent = hl.tag;
      els.codeSyncTag.className = "code-sync-pill mono";
    } else {
      els.codeSyncTag.textContent = "READY // PRESS RUN OR SPACE";
      els.codeSyncTag.className = "code-sync-pill mono";
    }
  }

  function clearAnimations() {
    if (state.timerId) {
      clearTimeout(state.timerId);
      state.timerId = null;
    }
    state.stageTimeouts.forEach((id) => clearTimeout(id));
    state.stageTimeouts = [];
    state.rafIds.forEach((id) => cancelAnimationFrame(id));
    state.rafIds = [];
    els.pulseLayer.innerHTML = "";
  }

  function scheduleStageTimeout(fn, delayMs) {
    const id = setTimeout(() => {
      state.stageTimeouts = state.stageTimeouts.filter((t) => t !== id);
      fn();
    }, delayMs / state.speed);
    state.stageTimeouts.push(id);
  }

  function setTraceClass(id, cls, markerId) {
    const path = document.getElementById(id);
    if (!path) return;
    path.setAttribute("class", cls ? `trace-line ${cls}` : "trace-line");
    if (id === "trace-4-6" && !cls) {
      path.classList.add("bypass-rail");
    }
    path.setAttribute("marker-end", `url(#${markerId || "arrow-idle"})`);
  }

  function animatePulse(pathId, tone = "active", durationMs = 450) {
    const path = document.getElementById(pathId);
    if (!path) return;
    const len = path.getTotalLength();
    const dot = document.createElement("div");
    dot.className = `signal-pulse ${tone}`;
    els.pulseLayer.appendChild(dot);

    const actualDuration = durationMs / state.speed;
    const start = performance.now();

    function frame(now) {
      const t = Math.min((now - start) / actualDuration, 1);
      const pt = path.getPointAtLength(t * len);
      dot.style.left = `${(pt.x / 1000) * 100}%`;
      dot.style.top = `${(pt.y / 500) * 100}%`;
      if (t < 1) {
        const id = requestAnimationFrame(frame);
        state.rafIds.push(id);
      } else {
        dot.remove();
      }
    }
    const id = requestAnimationFrame(frame);
    state.rafIds.push(id);
  }

  function setNodeClass(nodeId, stateClass) {
    const el = document.getElementById(`node-${nodeId}`);
    if (!el) return;
    el.classList.remove("running", "done-low", "done-medium", "done-high", "bypassed");
    if (stateClass) el.classList.add(stateClass);
  }

  function resetVisuals() {
    clearAnimations();
    state.playing = false;
    state.stageIndex = 0;
    state.completedStages.clear();
    const preset = getPreset();
    state.stages = getStagesForPreset(preset);

    els.globalLed.dataset.state = "idle";
    els.stagePill.textContent = `IDLE 0/${state.stages.length}`;
    els.btnRun.disabled = false;
    els.btnPause.disabled = true;
    els.btnStep.disabled = false;

    ["slither", "features", "ml", "router", "mythril", "echidna", "merger"].forEach((id) => {
      setNodeClass(id, null);
    });

    ["trace-1-2", "trace-2-3", "trace-3-4", "trace-4-5a", "trace-4-5b", "trace-4-6", "trace-5a-6", "trace-5b-6"].forEach((t) => {
      setTraceClass(t, "", "arrow-idle");
    });

    els.bypassRailBadge.classList.remove("visible");
    els.bfWasteBadge.classList.remove("visible");
    document.getElementById("bf-trace-5a").classList.remove("visible");
    document.getElementById("bf-trace-5b").classList.remove("visible");

    // Reset Node 1: Slither
    document.getElementById("time-slither").textContent = "--";
    document.getElementById("slither-raw").textContent = "--";
    ["h", "m", "l"].forEach((k) => {
      const chip = document.getElementById(`slither-${k}`);
      chip.textContent = `${k.toUpperCase()}:-`;
      chip.classList.remove("lit");
    });
    document.getElementById("slither-scan").style.width = "0%";

    // Reset Node 2: Features
    document.getElementById("time-features").textContent = "--";
    document.querySelectorAll(".f-cell").forEach((c) => c.classList.remove("on", "warn", "hot"));
    document.getElementById("featureTags").innerHTML = `<span class="ftag muted">AWAITING VECTOR</span>`;

    // Reset Node 3: ML
    document.getElementById("time-ml").textContent = "--";
    document.getElementById("gaugeNeedle").setAttribute("transform", "rotate(-90 70 64)");
    document.getElementById("ml-score").textContent = "0.0";
    const mlTier = document.getElementById("ml-tier");
    mlTier.textContent = "IDLE";
    mlTier.className = "tier-badge mono";

    // Reset Node 4: Router
    document.getElementById("time-router").textContent = "GATE";
    document.getElementById("switchArm").setAttribute("y2", "33");
    document.getElementById("switchArm").setAttribute("stroke", "#9C9990");
    ["term-bypass", "term-target", "term-fork"].forEach((id) => {
      document.getElementById(id).setAttribute("fill", "#D8D5CD");
    });
    const rState = document.getElementById("router-state");
    rState.textContent = "STANDBY";
    rState.className = "router-state mono";

    // Reset Node 5A: Mythril
    document.getElementById("time-mythril").textContent = "--";
    ["tn-1", "tn-2", "tn-3", "tn-4", "tn-5", "tn-6"].forEach((id) => {
      document.getElementById(id).setAttribute("class", "tree-node");
    });
    const mSolver = document.getElementById("mythril-solver");
    mSolver.textContent = "IDLE";
    mSolver.className = "mono val-badge";
    document.getElementById("mythril-paths").textContent = "0 / 0";
    document.getElementById("mythril-swc").innerHTML = "";

    // Reset Node 5B: Echidna
    document.getElementById("time-echidna").textContent = "--";
    document.getElementById("echidna-tx").textContent = "0 / 2,000";
    const eStatus = document.getElementById("echidna-status");
    eStatus.textContent = "IDLE";
    eStatus.className = "led-pill mono";
    document.getElementById("echidna-spark").setAttribute("points", "0,38 220,38");
    document.getElementById("echidna-ce").textContent = "AWAITING PROPERTY CHECK";

    // Reset Node 6: Merger
    document.getElementById("time-merger").textContent = "--";
    document.getElementById("merger-funnel").textContent = "-- RAW -> -- UNIQUE";
    const mVerdict = document.getElementById("merger-verdict");
    mVerdict.textContent = "PENDING";
    mVerdict.className = "verdict-box mono";

    // Reset Telemetry
    updateTelemetryBars({ slither: false, ml: false, mythril: false, echidna: false, done: false });
    document.getElementById("cnt-raw").textContent = "0";
    document.getElementById("cnt-dedup").textContent = "0";
    document.getElementById("cnt-confirmed").textContent = "0";

    renderCode(null);
    if (state.selectedInspector) {
      openInspector(state.selectedInspector);
    }
  }

  function updateTelemetryBars(progress) {
    const preset = getPreset();
    const hy = preset.timings.hyscav;
    const na = preset.timings.naive;
    const maxScale = Math.max(na.total, 32);

    const hySlither = progress.slither ? hy.slither : 0;
    const hyMl = progress.ml ? hy.ml : 0;
    const hyMythril = progress.mythril ? hy.mythril : 0;
    const hyEchidna = progress.echidna && hy.parallelDynamic ? 0 : (progress.echidna ? hy.echidna : 0);
    // Note: For parallel dynamic, show effective wall-clock span with Mythril + Echidna parallel indicator
    const hyWallTotal =
      (progress.slither ? hy.slither : 0) +
      (progress.ml ? hy.ml : 0) +
      (progress.mythril || progress.echidna
        ? (hy.parallelDynamic ? Math.max(progress.mythril ? hy.mythril : 0, progress.echidna ? hy.echidna : 0) : (progress.mythril ? hy.mythril : 0) + (progress.echidna ? hy.echidna : 0))
        : 0) +
      (progress.done ? preset.merger.timeSec : 0);

    document.getElementById("seg-hy-slither").style.width = `${(hySlither / maxScale) * 100}%`;
    document.getElementById("seg-hy-ml").style.width = `${(hyMl / maxScale) * 100}%`;
    document.getElementById("seg-hy-mythril").style.width = `${(hyMythril / maxScale) * 100}%`;
    document.getElementById("seg-hy-echidna").style.width = `${(hyEchidna / maxScale) * 100}%`;
    document.getElementById("totalHyscav").textContent = `${hyWallTotal.toFixed(2)}s`;

    // Always display Brute-Force Baseline bar cleanly for immediate contrast
    document.getElementById("seg-na-slither").style.width = `${(na.slither / maxScale) * 100}%`;
    document.getElementById("seg-na-mythril").style.width = `${(na.mythril / maxScale) * 100}%`;
    document.getElementById("seg-na-echidna").style.width = `${(na.echidna / maxScale) * 100}%`;
    document.getElementById("totalNaive").textContent = `${na.total.toFixed(2)}s`;

    const savedPct = progress.done ? (((na.total - hy.total) / na.total) * 100) : 0;
    document.getElementById("savedBadge").textContent = `${savedPct.toFixed(1)}% COMPUTE SAVED`;
  }

  function updateBruteForceOverlay() {
    const preset = getPreset();
    els.schematicStage.classList.toggle("compare-bf", state.compareBF);
    const hasBypassed = preset.router.mode === "BYPASS_DIRECT" || preset.router.mode === "TARGETED_SINGLE";
    const routedAlready = state.completedStages.has("router");

    const bf5a = document.getElementById("bf-trace-5a");
    const bf5b = document.getElementById("bf-trace-5b");

    if (state.compareBF && routedAlready && hasBypassed) {
      bf5a.classList.toggle("visible", !preset.router.mythrilEnabled);
      bf5b.classList.toggle("visible", !preset.router.echidnaEnabled);
      const wasted = (
        (!preset.router.mythrilEnabled ? preset.timings.naive.mythril : 0) +
        (!preset.router.echidnaEnabled ? preset.timings.naive.echidna : 0)
      ).toFixed(1);
      els.bfWasteBadge.textContent = `BRUTE-FORCE: +${wasted}s WASTED`;
      els.bfWasteBadge.classList.add("visible");
    } else {
      bf5a.classList.remove("visible");
      bf5b.classList.remove("visible");
      els.bfWasteBadge.classList.remove("visible");
    }
  }

  function executeStage(stageName) {
    const preset = getPreset();
    const tierClass = preset.riskTier === "HIGH" ? "done-high" : preset.riskTier === "MEDIUM" ? "done-medium" : "done-low";
    const semanticTone = preset.riskTier === "HIGH" ? "high" : preset.riskTier === "MEDIUM" ? "medium" : "low";

    if (stageName === "slither") {
      setNodeClass("slither", "running");
      renderCode("slither");
      document.getElementById("slither-scan").style.width = "100%";
      scheduleStageTimeout(() => {
        setNodeClass("slither", preset.slither.counts.H > 0 ? "done-high" : preset.slither.counts.M > 0 ? "done-medium" : "done-low");
        document.getElementById("time-slither").textContent = `${preset.slither.timeSec.toFixed(2)}s`;
        document.getElementById("slither-raw").textContent = preset.slither.rawCount;

        const ch = document.getElementById("slither-h");
        const cm = document.getElementById("slither-m");
        const cl = document.getElementById("slither-l");
        ch.textContent = `H:${preset.slither.counts.H}`;
        cm.textContent = `M:${preset.slither.counts.M}`;
        cl.textContent = `L:${preset.slither.counts.L}`;
        if (preset.slither.counts.H > 0) ch.classList.add("lit");
        if (preset.slither.counts.M > 0) cm.classList.add("lit");
        if (preset.slither.counts.L > 0) cl.classList.add("lit");

        setTraceClass("trace-1-2", "active", "arrow-active");
        animatePulse("trace-1-2", "active", 420);
        updateTelemetryBars({ slither: true, ml: false, mythril: false, echidna: false, done: false });
        document.getElementById("cnt-raw").textContent = preset.slither.rawCount;
      }, 240);
    }

    if (stageName === "features") {
      setNodeClass("features", "running");
      renderCode("features");
      scheduleStageTimeout(() => {
        setNodeClass("features", "done-low");
        if (Object.keys(preset.features.active).length > 2) {
          setNodeClass("features", tierClass);
        }
        document.getElementById("time-features").textContent = `${preset.features.timeSec.toFixed(2)}s`;

        document.querySelectorAll(".f-cell").forEach((cell) => {
          const val = preset.features.active[cell.dataset.key];
          if (val) {
            if (val >= 0.9 && preset.riskTier === "HIGH") cell.classList.add("hot");
            else if (val >= 0.8 && preset.riskTier === "MEDIUM") cell.classList.add("warn");
            else cell.classList.add("on");
          }
        });

        const tagWrap = document.getElementById("featureTags");
        tagWrap.innerHTML = preset.features.displayTags
          .slice(0, 4)
          .map((t) => `<span class="ftag">${t}</span>`)
          .join("");

        setTraceClass("trace-2-3", "active", "arrow-active");
        animatePulse("trace-2-3", "active", 420);
      }, 240);
    }

    if (stageName === "ml") {
      setNodeClass("ml", "running");
      renderCode("ml");
      scheduleStageTimeout(() => {
        setNodeClass("ml", tierClass);
        document.getElementById("time-ml").textContent = `${preset.ml.timeSec.toFixed(2)}s`;

        // Map score [0..30] to [-90deg .. +90deg]
        const deg = -90 + Math.min(preset.ml.score / preset.ml.maxScore, 1) * 180;
        document.getElementById("gaugeNeedle").setAttribute("transform", `rotate(${deg.toFixed(1)} 70 64)`);
        document.getElementById("ml-score").textContent = preset.ml.score.toFixed(1);
        const mlTier = document.getElementById("ml-tier");
        mlTier.textContent = preset.ml.tier;
        mlTier.className = `tier-badge mono ${preset.ml.tier}`;

        setTraceClass("trace-3-4", "active", "arrow-active");
        animatePulse("trace-3-4", semanticTone, 420);
        updateTelemetryBars({ slither: true, ml: true, mythril: false, echidna: false, done: false });
      }, 240);
    }

    if (stageName === "router") {
      setNodeClass("router", "running");
      renderCode("router");
      scheduleStageTimeout(() => {
        setNodeClass("router", tierClass);
        document.getElementById("time-router").textContent = preset.riskTier;
        const arm = document.getElementById("switchArm");
        const rState = document.getElementById("router-state");
        rState.textContent = preset.router.label;
        rState.className = `router-state mono ${preset.riskTier}`;

        if (preset.router.mode === "BYPASS_DIRECT") {
          arm.setAttribute("y2", "14");
          arm.setAttribute("stroke", "#15803D");
          document.getElementById("term-bypass").setAttribute("fill", "#15803D");
          setTraceClass("trace-4-6", "low", "arrow-low");
          setTraceClass("trace-4-5a", "bypassed", "arrow-idle");
          setTraceClass("trace-4-5b", "bypassed", "arrow-idle");
          setTraceClass("trace-5a-6", "bypassed", "arrow-idle");
          setTraceClass("trace-5b-6", "bypassed", "arrow-idle");

          setNodeClass("mythril", "bypassed");
          setNodeClass("echidna", "bypassed");
          document.getElementById("time-mythril").textContent = "0.00s";
          document.getElementById("mythril-solver").textContent = "BYPASSED";
          document.getElementById("mythril-solver").className = "mono val-badge bypass";
          document.getElementById("time-echidna").textContent = "0.00s";
          document.getElementById("echidna-status").textContent = "BYPASSED";
          document.getElementById("echidna-status").className = "led-pill mono skipped";
          document.getElementById("echidna-ce").textContent = "BYPASSED BY ML ROUTER (<5.0)";

          els.bypassRailBadge.textContent = preset.router.savedBanner;
          els.bypassRailBadge.classList.add("visible");
          animatePulse("trace-4-6", "low", 520);
        } else if (preset.router.mode === "TARGETED_SINGLE") {
          arm.setAttribute("y2", "33");
          arm.setAttribute("stroke", "#D97706");
          document.getElementById("term-target").setAttribute("fill", "#D97706");
          setTraceClass("trace-4-5a", "medium", "arrow-active");
          setTraceClass("trace-4-5b", "bypassed", "arrow-idle");
          setTraceClass("trace-5b-6", "bypassed", "arrow-idle");
          setNodeClass("echidna", "bypassed");
          document.getElementById("time-echidna").textContent = "0.00s";
          document.getElementById("echidna-status").textContent = "SKIPPED";
          document.getElementById("echidna-status").className = "led-pill mono skipped";
          document.getElementById("echidna-ce").textContent = "SKIPPED // TARGETED MYTHRIL ONLY";
          animatePulse("trace-4-5a", "medium", 520);
        } else {
          arm.setAttribute("y2", "52");
          arm.setAttribute("stroke", "#DC2626");
          document.getElementById("term-fork").setAttribute("fill", "#DC2626");
          setTraceClass("trace-4-5a", "high", "arrow-high");
          setTraceClass("trace-4-5b", "high", "arrow-high");
          animatePulse("trace-4-5a", "high", 520);
          animatePulse("trace-4-5b", "high", 520);
        }
        updateBruteForceOverlay();
      }, 220);
    }

    if (stageName === "dynamic") {
      const mData = preset.mythril;
      const eData = preset.echidna;

      if (mData.ran) {
        setNodeClass("mythril", "running");
        renderCode("mythril");
        document.getElementById("tn-1").setAttribute("class", "tree-node root");
        scheduleStageTimeout(() => {
          document.getElementById("tn-2").setAttribute("class", "tree-node safe");
          document.getElementById("tn-3").setAttribute("class", "tree-node vuln");
        }, 180);
        scheduleStageTimeout(() => {
          document.getElementById("tn-4").setAttribute("class", "tree-node safe");
          document.getElementById("tn-5").setAttribute("class", mData.swcHits.length > 1 ? "tree-node sat" : "tree-node safe");
          document.getElementById("tn-6").setAttribute("class", "tree-node sat");

          setNodeClass("mythril", preset.riskTier === "HIGH" ? "done-high" : "done-medium");
          document.getElementById("time-mythril").textContent = `${mData.timeSec.toFixed(2)}s`;
          const mSolver = document.getElementById("mythril-solver");
          mSolver.textContent = mData.solver;
          mSolver.className = "mono val-badge sat";
          document.getElementById("mythril-paths").textContent = mData.pathsExplored;
          document.getElementById("mythril-swc").innerHTML = mData.swcHits
            .map((swc) => `<span class="swc-tag">${swc}</span>`)
            .join("");

          setTraceClass("trace-5a-6", preset.riskTier === "HIGH" ? "high" : "medium", preset.riskTier === "HIGH" ? "arrow-high" : "arrow-active");
          animatePulse("trace-5a-6", preset.riskTier === "HIGH" ? "high" : "medium", 480);
          updateTelemetryBars({ slither: true, ml: true, mythril: true, echidna: eData.ran, done: false });
        }, 420);
      }

      if (eData.ran) {
        setNodeClass("echidna", "running");
        const start = performance.now();
        const animDur = 620 / state.speed;
        const txEl = document.getElementById("echidna-tx");
        const sparkEl = document.getElementById("echidna-spark");

        function fuzzTick(now) {
          const t = Math.min((now - start) / animDur, 1);
          const curTx = Math.round(t * eData.stoppedTx);
          txEl.textContent = `${curTx.toLocaleString()} / ${eData.targetTx.toLocaleString()}`;

          const ptsCount = Math.max(2, Math.ceil(t * eData.coverage.length));
          const pts = eData.coverage.slice(0, ptsCount).map((cov, idx) => {
            const x = (idx / Math.max(eData.coverage.length - 1, 1)) * 220;
            const y = 40 - (cov / 100) * 34;
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          });
          sparkEl.setAttribute("points", pts.join(" "));

          if (t < 1) {
            const id = requestAnimationFrame(fuzzTick);
            state.rafIds.push(id);
          } else {
            setNodeClass("echidna", eData.status === "FALSIFIED" ? "done-high" : "done-low");
            document.getElementById("time-echidna").textContent = `${eData.timeSec.toFixed(2)}s`;
            const eStatus = document.getElementById("echidna-status");
            eStatus.textContent = eData.status;
            eStatus.className = `led-pill mono ${eData.status === "FALSIFIED" ? "falsified" : "pass"}`;
            document.getElementById("echidna-ce").textContent = `${eData.property} -> ${eData.counterexample[1] || eData.counterexample[0]}`;
            renderCode("echidna");
            setTraceClass("trace-5b-6", "high", "arrow-high");
            animatePulse("trace-5b-6", "high", 480);
          }
        }
        const id = requestAnimationFrame(fuzzTick);
        state.rafIds.push(id);
      }
    }

    if (stageName === "merger") {
      setNodeClass("merger", "running");
      renderCode("merger");
      scheduleStageTimeout(() => {
        setNodeClass("merger", tierClass);
        document.getElementById("time-merger").textContent = `${preset.merger.timeSec.toFixed(2)}s`;
        document.getElementById("merger-funnel").textContent = `${preset.merger.rawFindings} RAW -> ${preset.merger.deduplicated} UNIQUE`;
        const vBox = document.getElementById("merger-verdict");
        vBox.textContent = preset.merger.verdict;
        vBox.className = `verdict-box mono ${preset.riskTier}`;

        document.getElementById("cnt-raw").textContent = preset.merger.rawFindings;
        document.getElementById("cnt-dedup").textContent = preset.merger.deduplicated;
        document.getElementById("cnt-confirmed").textContent = preset.merger.confirmedExploits;

        updateTelemetryBars({
          slither: true,
          ml: true,
          mythril: preset.mythril.ran,
          echidna: preset.echidna.ran,
          done: true
        });
      }, 240);
    }

    state.completedStages.add(stageName);
    if (state.selectedInspector) {
      openInspector(state.selectedInspector);
    }
  }

  function stepOnce() {
    if (state.stageIndex >= state.stages.length) return false;
    const stageName = state.stages[state.stageIndex];
    state.stageIndex += 1;
    els.stagePill.textContent = `STAGE ${state.stageIndex}/${state.stages.length} // ${stageName.toUpperCase()}`;
    executeStage(stageName);

    if (state.stageIndex >= state.stages.length) {
      const tier = getPreset().riskTier.toLowerCase();
      els.globalLed.dataset.state = `done-${tier}`;
      els.stagePill.textContent = `COMPLETE ${state.stages.length}/${state.stages.length}`;
      state.playing = false;
      els.btnRun.disabled = true;
      els.btnPause.disabled = true;
      els.btnStep.disabled = true;
      return false;
    }
    return true;
  }

  function scheduleNext() {
    if (!state.playing) return;
    const currentStage = state.stages[state.stageIndex - 1];
    const baseDelay = currentStage === "dynamic" ? 1150 : 780;
    state.timerId = setTimeout(() => {
      const hasMore = stepOnce();
      if (hasMore && state.playing) {
        scheduleNext();
      }
    }, baseDelay / state.speed);
  }

  function play() {
    if (state.stageIndex >= state.stages.length) {
      resetVisuals();
    }
    state.playing = true;
    els.globalLed.dataset.state = "running";
    els.btnRun.disabled = true;
    els.btnPause.disabled = false;

    const hasMore = stepOnce();
    if (hasMore && state.playing) {
      scheduleNext();
    }
  }

  function pause() {
    state.playing = false;
    if (state.timerId) {
      clearTimeout(state.timerId);
      state.timerId = null;
    }
    if (state.stageIndex < state.stages.length) {
      els.globalLed.dataset.state = "paused";
      els.btnRun.disabled = false;
      els.btnPause.disabled = true;
    }
  }

  function selectPreset(presetId) {
    state.presetId = presetId;
    els.presetBtns.forEach((b) => b.classList.toggle("active", b.dataset.preset === presetId));
    resetVisuals();
  }

  function openInspector(key) {
    state.selectedInspector = key;
    document.querySelectorAll(".pipe-node").forEach((n) => n.classList.remove("selected"));
    const nodeEl = document.getElementById(`node-${key}`);
    if (nodeEl) nodeEl.classList.add("selected");

    const preset = getPreset();
    els.inspectorDrawer.hidden = false;

    if (key === "slither") {
      els.drawerTitle.textContent = `NODE INSPECTOR // SLITHER (${preset.filename})`;
      els.drawerBody.innerHTML = `<pre class="drawer-pre">${escapeHtml(JSON.stringify({
        tool: "slither",
        elapsed_sec: preset.slither.timeSec,
        counts: preset.slither.counts,
        detectors: preset.slither.findings
      }, null, 2))}</pre>`;
      return;
    }

    if (key === "features") {
      els.drawerTitle.textContent = "NODE INSPECTOR // 18-FEATURE VECTOR";
      const rows = DATA.featureCatalog
        .filter((f) => preset.features.active[f.key])
        .map((f) => {
          const val = preset.features.active[f.key];
          return `<div class="weight-row mono">
            <span>${f.label}</span>
            <div class="weight-bar-bg"><div class="weight-bar-fill" style="width:${(val * 100).toFixed(0)}%"></div></div>
            <span>${val.toFixed(2)}</span>
          </div>`;
        })
        .join("");
      els.drawerBody.innerHTML = `<div class="drawer-kv">${rows || `<div class="mono">No risk flags active.</div>`}</div>`;
      return;
    }

    if (key === "ml") {
      els.drawerTitle.textContent = `NODE INSPECTOR // RANDOMFOREST (${preset.ml.tier})`;
      const rows = preset.ml.topContributors
        .map((c) => `<div class="weight-row mono">
          <span>${c.name}</span>
          <div class="weight-bar-bg"><div class="weight-bar-fill" style="width:${Math.min((c.val / 8) * 100, 100).toFixed(0)}%; background:${preset.riskTier === "HIGH" ? "#DC2626" : preset.riskTier === "MEDIUM" ? "#D97706" : "#15803D"}"></div></div>
          <span>+${c.val.toFixed(1)}</span>
        </div>`)
        .join("");
      els.drawerBody.innerHTML = `<div class="drawer-kv">
        <div class="mono">SCORE: ${preset.ml.score.toFixed(1)} / 30.0 | THRESHOLDS: LOW &lt;5, MED 5-15, HIGH &gt;=15</div>
        ${rows}
      </div>`;
      return;
    }

    if (key === "router") {
      els.drawerTitle.textContent = "NODE INSPECTOR // DECISION ENGINE";
      els.drawerBody.innerHTML = `<pre class="drawer-pre">${escapeHtml(JSON.stringify({
        ml_score: preset.ml.score,
        tier: preset.riskTier,
        route_mode: preset.router.mode,
        dispatch: {
          mythril: preset.router.mythrilEnabled,
          echidna: preset.router.echidnaEnabled
        },
        compute_saved_pct: Number((((preset.timings.naive.total - preset.timings.hyscav.total) / preset.timings.naive.total) * 100).toFixed(1))
      }, null, 2))}</pre>`;
      return;
    }

    if (key === "mythril") {
      els.drawerTitle.textContent = `NODE INSPECTOR // MYTHRIL (${preset.mythril.mode})`;
      if (!preset.mythril.ran) {
        els.drawerBody.innerHTML = `<div class="mono">BYPASSED BY DECISION ENGINE (ML RISK TIER: ${preset.riskTier})</div>`;
        return;
      }
      const rows = preset.mythril.details
        .map((d) => `<tr><td class="mono">${d.swc}</td><td>${escapeHtml(d.title)}</td><td class="mono">L${d.line}</td><td class="mono">${d.pc}</td><td class="mono">${d.status}</td></tr>`)
        .join("");
      els.drawerBody.innerHTML = `<table class="drawer-table">
        <thead><tr><th>SWC</th><th>Finding</th><th>Line</th><th>PC</th><th>State</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
      return;
    }

    if (key === "echidna") {
      els.drawerTitle.textContent = `NODE INSPECTOR // ECHIDNA (${preset.echidna.status})`;
      els.drawerBody.innerHTML = `<pre class="drawer-pre">${escapeHtml(
        `Property: ${preset.echidna.property}\nTransactions: ${preset.echidna.stoppedTx} / ${preset.echidna.targetTx}\n\nCall Trace:\n${preset.echidna.counterexample.join("\n")}`
      )}</pre>`;
      return;
    }

    if (key === "merger" || key === "json") {
      els.drawerTitle.textContent = key === "json" ? `EXPORT PREVIEW // JSON (${preset.filename})` : "NODE INSPECTOR // DEDUP & MERGER";
      if (key === "json") {
        els.drawerBody.innerHTML = `<pre class="drawer-pre">${escapeHtml(JSON.stringify({
          contract: preset.filename,
          verdict: preset.merger.verdict,
          ml_score: preset.ml.score,
          runtime_sec: preset.timings.hyscav.total,
          naive_sec: preset.timings.naive.total,
          unique_findings: preset.merger.dedupKeys
        }, null, 2))}</pre>`;
        return;
      }
      const rows = preset.merger.dedupKeys
        .map((k) => `<tr><td class="mono">${escapeHtml(k.key)}</td><td class="mono">${k.sources.join("+")}</td><td class="mono">${k.severity}</td><td class="mono">${k.status}</td></tr>`)
        .join("");
      els.drawerBody.innerHTML = `<table class="drawer-table">
        <thead><tr><th>Dedup Key (Tool, Type, Contract)</th><th>Tools</th><th>Sev</th><th>Status</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
      return;
    }

    if (key === "xlsx") {
      els.drawerTitle.textContent = `EXPORT PREVIEW // XLSX (${preset.filename})`;
      const rows = preset.merger.dedupKeys
        .map((k, i) => `<tr><td class="mono">${i + 1}</td><td class="mono">${preset.filename}</td><td class="mono">${k.sources.join(", ")}</td><td class="mono">${k.severity}</td><td class="mono">${k.status}</td></tr>`)
        .join("");
      els.drawerBody.innerHTML = `<table class="drawer-table">
        <thead><tr><th>#</th><th>Contract</th><th>Analyzers</th><th>Severity</th><th>Verification</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
    }
  }

  function closeInspector() {
    state.selectedInspector = null;
    els.inspectorDrawer.hidden = true;
    document.querySelectorAll(".pipe-node").forEach((n) => n.classList.remove("selected"));
  }

  // Event bindings
  els.presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => selectPreset(btn.dataset.preset));
  });

  els.btnRun.addEventListener("click", play);
  els.btnPause.addEventListener("click", pause);
  els.btnStep.addEventListener("click", () => {
    pause();
    stepOnce();
  });
  els.btnReset.addEventListener("click", resetVisuals);

  els.btnSpeed.addEventListener("click", () => {
    state.speed = state.speed === 1 ? 2 : 1;
    els.btnSpeed.textContent = `${state.speed}x`;
  });

  els.btnCompare.addEventListener("click", () => {
    state.compareBF = !state.compareBF;
    els.btnCompare.setAttribute("aria-pressed", String(state.compareBF));
    updateBruteForceOverlay();
  });

  document.querySelectorAll(".pipe-node").forEach((node) => {
    node.addEventListener("click", () => openInspector(node.dataset.node));
  });

  document.getElementById("btnExportJson").addEventListener("click", (e) => {
    e.stopPropagation();
    openInspector("json");
  });
  document.getElementById("btnExportXlsx").addEventListener("click", (e) => {
    e.stopPropagation();
    openInspector("xlsx");
  });
  els.btnCloseDrawer.addEventListener("click", closeInspector);

  // Keyboard shortcuts for live presenting
  window.addEventListener("keydown", (e) => {
    if (e.target && ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;

    if (e.code === "Space") {
      e.preventDefault();
      if (state.playing) pause();
      else play();
    } else if (e.code === "ArrowRight") {
      e.preventDefault();
      pause();
      stepOnce();
    } else if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      resetVisuals();
    } else if (e.key >= "1" && e.key <= "4") {
      e.preventDefault();
      selectPreset(PRESET_ORDER[Number(e.key) - 1]);
    } else if (e.code === "Escape") {
      closeInspector();
    }
  });

  // Init
  buildFeatureMatrixSkeleton();
  selectPreset("professor");
})();
