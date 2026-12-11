"use strict";

const ui = name => document.querySelector('[data-ui="' + name + '"]');
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const media_overrides = {
  "real_ketchup_basket_L1_x6.mp4": { file: "real_ketchup_basket_fullview_sdr_x4.mp4", speed: "4×", width: 720, height: 960 },
  "real_creamcheese_bowl_L3_x6.mp4": { file: "real_creamcheese_bowl_fullview_sdr_x4.mp4", speed: "4×", width: 720, height: 960 },
  "real_cube_swap_E3_x10.mp4": { file: "real_cube_swap_fullview_sdr_x8.mp4", speed: "8×", width: 720, height: 960 }
};

const clipSizes = {
  "gallery_object_os0_regharness.mp4": {width: 800, height: 512},
  "molmo_open_cabinet.mp4": {width: 624, height: 352},
  "molmo_pick_bell.mp4": {width: 624, height: 352},
  "molmo_spanner_bowl.mp4": {width: 624, height: 352}
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function switchGroup(container, items, initial, onSelect) {
  const buttons = new Map();
  function choose(key) {
    for (const [value, button] of buttons) button.setAttribute("aria-pressed", String(key === value));
    onSelect(key);
  }
  for (const [key, label] of items) {
    const button = el("button", "switch t", label);
    button.type = "button";
    button.addEventListener("click", () => choose(key));
    buttons.set(key, button);
    container.append(button);
  }
  choose(initial);
}

const theme = ui("theme");
theme.setAttribute("aria-pressed", String(document.documentElement.dataset.theme === "dark"));
theme.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  theme.setAttribute("aria-pressed", String(next === "dark"));
  try { localStorage.setItem("regharness-theme", next); } catch {}
});

const visibleVideos = new Set();
function syncVideo(video) {
  const visible = visibleVideos.has(video) && !document.hidden;
  if (!visible) video.pause();
  else if (!motion.matches) video.play().catch(error => {
    if (error.name === "NotAllowedError") video.controls = true;
  });
}
const videoObserver = new IntersectionObserver(entries => {
  for (const {target, isIntersecting, intersectionRatio} of entries) {
    if (isIntersecting && intersectionRatio > 0) visibleVideos.add(target);
    else visibleVideos.delete(target);
    syncVideo(target);
  }
}, {threshold: [0, 0.01]});
document.addEventListener("visibilitychange", () => visibleVideos.forEach(syncVideo));
motion.addEventListener("change", () => {
  for (const video of document.querySelectorAll("video")) {
    video.controls = motion.matches;
    if (motion.matches) video.pause();
    else if (video.loop) syncVideo(video);
  }
});

function videoFor(file, description, stageClip = false) {
  const video = el("video");
  video.muted = true;
  video.defaultMuted = true;
  video.loop = !stageClip;
  video.playsInline = true;
  video.preload = stageClip ? "auto" : "metadata";
  video.controls = motion.matches;
  video.poster = "assets/media/" + file.replace(/\.mp4$/, ".jpg");
  video.src = "assets/media/" + file;
  video.setAttribute("aria-label", description);
  if (!stageClip) videoObserver.observe(video);
  return video;
}

function showPaper(data) {
  document.title = data.paper.title;
  ui("paper").href = data.paper.arxiv_url;
  for (const node of document.querySelectorAll("[data-value]")) {
    node.textContent = node.dataset.value.split(".").reduce((value, key) => value[key], data);
  }
  data.paper.authors.forEach((author, i) => {
    const name = el("span", "aligned-author", author.name);
    name.append(el("sup", "", author.aff.join(",") + author.marks.join("")));
    if (i) ui("authors").append(" · ");
    ui("authors").append(name);
  });
  for (const [id, name] of Object.entries(data.paper.affiliations)) {
    const span = el("span", "affiliation");
    span.append(el("sup", "", id), " " + name);
    ui("affiliations").append(span, " \u00a0");
  }
  ui("affiliations").append(" · ", Object.entries(data.paper.marks).map(pair => pair.join(" ")).join(" \u00a0"));
}

function cell(number, code, legend) {
  const node = el("span", "step-cell " + code, number);
  node.setAttribute("aria-label", number + " · " + legend[code]);
  node.title = legend[code];
  return node;
}

function controlStage(container, videos, badges) {
  const listeners = new AbortController();
  const options = {signal: listeners.signal};
  const started = new Set();
  const stalled = new Set();
  const heldBack = new Set();
  let visible = false;
  let timer = null;
  const active = () => visible && !document.hidden && !motion.matches && !listeners.signal.aborted;
  const allEnded = () => videos.every(video => video.ended);

  function play(video) {
    video.play().catch(error => {
      if (error.name === "NotAllowedError") video.controls = true;
    });
  }
  function cancelHold() {
    clearTimeout(timer);
    timer = null;
  }
  function update() {
    badges.forEach((badge, i) => { badge.hidden = !motion.matches && !videos[i].ended; });
    if (!active()) {
      cancelHold();
      stalled.clear();
      heldBack.clear();
      videos.forEach(video => video.pause());
      return;
    }
    if (!allEnded()) {
      cancelHold();
      videos.filter(video => !video.ended && video.paused && !heldBack.has(video)).forEach(play);
      return;
    }
    if (timer !== null) return;
    timer = setTimeout(() => {
      timer = null;
      const box = container.getBoundingClientRect();
      if (!active() || !allEnded() || box.bottom <= 0 || box.top >= innerHeight) return;
      started.clear();
      videos.forEach(video => { video.currentTime = 0; });
      update();
    }, 3000);
  }

  function syncStall() {
    if (!active()) return;
    for (const video of videos) {
      if (video.ended || stalled.has(video)) continue;
      const ahead = [...stalled].some(other => video.currentTime - other.currentTime > 0.25);
      if (ahead && !video.paused) {
        heldBack.add(video);
        video.pause();
      } else if (!ahead && heldBack.delete(video)) {
        play(video);
      }
    }
  }
  for (const video of videos) {
    video.addEventListener("waiting", () => {
      if (active() && started.has(video) && !video.paused) stalled.add(video);
      syncStall();
    }, options);
    video.addEventListener("timeupdate", syncStall, options);
    video.addEventListener("playing", () => {
      started.add(video);
      stalled.delete(video);
      syncStall();
    }, options);
    video.addEventListener("ended", () => {
      stalled.delete(video);
      syncStall();
      update();
    }, options);
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio > 0;
    update();
  }, {threshold: [0, 0.01]});
  observer.observe(container);
  motion.addEventListener("change", update, options);
  document.addEventListener("visibilitychange", update, options);
  update();
  return () => {
    listeners.abort();
    observer.disconnect();
    cancelHold();
    for (const video of videos) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
  };
}

function showHero(data) {
  const reel = ui("reel");
  const ratios = data.hero_reel.map(item => {
    const size = clipSizes[item.file];
    return size ? size.width / size.height : 25 / 16;
  });
  function setRowRatio() {
    reel.style.setProperty("--ratio-sum", ratios.reduce((sum, ratio) => sum + ratio, 0));
  }
  setRowRatio();
  reel.style.setProperty("--row-gaps", Math.max(0, ratios.length - 1) * 16 + "px");
  for (const [index, item] of data.hero_reel.entries()) {
    const panel = el("figure", "reel-panel");
    const video = videoFor(item.file, item.task + " · " + item.caption);
    panel.style.setProperty("--clip-ratio", ratios[index]);
    if (!clipSizes[item.file]) video.addEventListener("loadedmetadata", () => {
      if (!video.videoHeight) return;
      ratios[index] = video.videoWidth / video.videoHeight;
      panel.style.setProperty("--clip-ratio", ratios[index]);
      setRowRatio();
    }, {once: true});
    const caption = el("figcaption");
    caption.append(el("strong", "", item.label), el("span", "", item.task), el("small", "", item.caption));
    panel.append(video, caption);
    reel.append(panel);
  }
}

function renderLedger(ledger, legend) {
  ui("ledger-row").hidden = !ledger;
  ui("ledger").replaceChildren();
  if (!ledger) return;
  for (const entry of ledger) {
    ui("ledger").append(cell(entry.slice(0, -1), entry.slice(-1), legend));
  }
  const commits = ledger.filter(entry => entry.endsWith("c")).length;
  const retries = ledger.filter(entry => entry.endsWith("r")).length;
  ui("ledger-summary").textContent = commits + (commits === 1 ? " step" : " steps") + " committed" +
    (retries ? " · " + retries + (retries === 1 ? " retry" : " retries") : "");
}

function showStage(data) {
  const stage = ui("hero");
  const buttons = new Map();
  let release;
  function select(item) {
    if (release) release();
    stage.replaceChildren();
    const pair = item.kind === "pair";
    const videos = [];
    const badges = [];
    for (const take of pair ? [item.rats, item.regharness] : [item]) {
      const split = take.caption.indexOf(" · ");
      const system = take.caption.slice(0, split);
      const outcome = take.caption.slice(split + 3);
      const clip = el("div", "hero-clip");
      const frame = el("div", "compare-frame");
      const solved = pair ? take.solved : true;
      const badge = el("span", "end-badge " + (solved ? "solved" : "unsolved"));
      const mark = el("span", "", solved ? "✓" : "✕");
      mark.setAttribute("aria-hidden", "true");
      badge.append(mark, " " + outcome);
      const video = videoFor(take.file, item.task + " · " + take.caption, true);
      const size = clipSizes[take.file];
      video.style.aspectRatio = size ? size.width + " / " + size.height : "25 / 16";
      if (!size) video.addEventListener("loadedmetadata", () => {
        if (video.videoHeight) video.style.aspectRatio = video.videoWidth + " / " + video.videoHeight;
      }, {once: true});
      frame.append(video, badge);
      const caption = el("div", "hero-caption");
      caption.append(el("strong", "", system), el("span", "", outcome));
      clip.append(frame, caption);
      stage.append(clip);
      videos.push(video);
      badges.push(badge);
    }
    for (const [trial, button] of buttons) button.setAttribute("aria-pressed", String(trial === item));
    ui("pair-note").hidden = !pair;
    ui("task").textContent = item.tag + " · “" + item.task + "”";
    renderLedger(item.regharness?.ledger, data.walkthrough.cell_legend);
    release = controlStage(stage, videos, badges);
  }

  const first = {...data.hero_trial, tag: data.hero_trial.suite, kind: "pair"};
  const pairs = [first, ...data.gallery.filter(item => item.set === "libero")];
  const singles = data.gallery.filter(item => item.set === "molmo");
  for (const [heading, items] of [
    ["LIBERO-PRO · RATs and RegHarness from the same initial state", pairs],
    ["MolmoSpaces · RegHarness", singles]
  ]) {
    const group = el("div", "trial-group");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", heading);
    group.append(el("h3", "", heading));
    for (const item of items) {
      const button = el("button", "trial-choice");
      button.type = "button";
      button.title = item.task;
      button.setAttribute("aria-label", item.task);
      const poster = el("img");
      poster.src = "assets/media/" + (item.regharness || item).file.replace(/\.mp4$/, ".jpg");
      poster.loading = "lazy";
      poster.alt = "";
      button.append(poster, el("span", "", item.task));
      button.addEventListener("click", () => select(item));
      buttons.set(item, button);
      group.append(button);
    }
    ui("selector").append(group);
  }
  for (const code of ["c", "r"]) {
    const item = el("span");
    const swatch = el("span", "step-cell " + code);
    swatch.setAttribute("aria-hidden", "true");
    item.append(swatch, data.walkthrough.cell_legend[code]);
    ui("ledger-legend").append(item);
  }
  select(first);
}

function showHeadline(items) {
  const numbers = items.map(item => {
    const block = el("div", "headline-item");
    const number = el("div", "s headline-number", item.value);
    number.setAttribute("aria-label", item.value);
    block.append(number, el("div", "headline-label", item.label), el("div", "headline-detail", item.detail));
    ui("headline").append(block);
    return {node: number, value: item.value};
  });
  if (motion.matches) return;
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    const start = performance.now();
    function animate(time) {
      const fraction = motion.matches ? 1 : Math.min(1, Math.max(0, (time - start) / 1300));
      const ease = 1 - (1 - fraction) ** 3;
      for (const {node, value} of numbers) {
        if (fraction === 1) { node.textContent = value; continue; }
        const [, digits, suffix] = value.match(/^([\d.]+)(.*)$/);
        const places = (digits.split(".")[1] || "").length;
        node.textContent = (Number(digits) * ease).toFixed(places) + suffix;
      }
      if (fraction < 1) requestAnimationFrame(animate);
    }
    animate(start);
  });
  observer.observe(ui("headline"));
}

function walkThrough(walk) {
  let index = 0;
  let inView = false;
  let playing = !motion.matches;
  let timer;
  const stages = walk.stages.map((name, i) => {
    const node = el("div", "stage t");
    node.append(el("small", "", String(i + 1).padStart(2, "0")), name);
    ui("stages").append(node);
    return node;
  });
  function draw() {
    const frame = walk.frames[index];
    stages.forEach((stage, i) => {
      stage.classList.toggle("active", i === frame.stage);
      stage.classList.toggle("pu", i === frame.stage && playing && inView);
    });
    ui("cells").replaceChildren(...Array.from(frame.cells, (key, i) => cell(i + 1, key, walk.cell_legend)));
    ui("reading").textContent = frame.reading;
    ui("note").textContent = frame.note;
    ui("progress").textContent = (index + 1) + " / " + walk.frames.length;
    ui("play").textContent = playing ? "Pause" : "Play";
  }
  function next() { index = (index + 1) % walk.frames.length; draw(); }
  function sync() {
    clearInterval(timer);
    if (playing && inView && !document.hidden) timer = setInterval(next, 1700);
    draw();
  }
  ui("play").onclick = () => { playing = !playing; sync(); };
  ui("next").onclick = () => { playing = false; next(); sync(); };
  ui("replay").onclick = () => { index = 0; playing = true; sync(); };
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); }).observe(document.getElementById("player"));
  motion.addEventListener("change", () => { playing = !motion.matches; sync(); });
  document.addEventListener("visibilitychange", sync);
  draw();
}

function barRow(label, value, width, selected = false) {
  const row = el("div", selected ? "bar-row selected" : "bar-row");
  const track = el("span", "bar-track");
  const fill = el("span", "bar-fill t");
  fill.style.width = width;
  track.setAttribute("aria-hidden", "true");
  track.append(fill);
  row.append(el("span", "", label), track, el("span", "bar-value", value));
  return row;
}

function showMatrix(ablation) {
  const grid = ui("matrix");
  const buttons = new Map();
  const cells = ablation.cells;
  const loops = [...new Set(cells.map(c => c.loop))];
  const skills = [...new Set(cells.map(c => c.skills))];
  const capital = label => label.charAt(0).toUpperCase() + label.slice(1);
  function choose(item) {
    buttons.forEach((button, id) => button.setAttribute("aria-pressed", String(id === item.id)));
    ui("selected-name").textContent = item.name;
    ui("selected-text").textContent = item.text;
    ui("bars").replaceChildren(...[ablation.reference_bar, ...cells].map(row =>
      barRow(row.name, row.solved, row.pct, row.id === item.id)));
  }
  grid.append(el("div"), ...loops.map(loop => el("div", "axis column", capital(loop))));
  for (const skill of skills) {
    grid.append(el("div", "axis", capital(skill) + " skills"));
    for (const loop of loops) {
      const item = cells.find(c => c.skills === skill && c.loop === loop);
      const button = el("button", "t lift");
      button.type = "button";
      button.append(el("span", "system", item.name), el("span", "s percent", item.pct),
        el("span", "solved", item.solved + " of " + ablation.denominator));
      button.onclick = () => choose(item);
      buttons.set(item.id, button);
      grid.append(button);
    }
  }
  choose(cells.find(c => c.id === "regharness"));
}

function populateTable(table, headings, rows) {
  const head = table.createTHead().insertRow();
  headings.forEach(text => {
    const th = el("th", "", text);
    th.scope = "col";
    head.append(th);
  });
  const body = table.createTBody();
  for (const {values, highlight} of rows) {
    const row = body.insertRow();
    if (highlight) row.className = "highlight";
    values.forEach((value, i) => {
      const node = el(i === 0 ? "th" : "td", "", value);
      if (i === 0) node.scope = "row";
      row.append(node);
    });
  }
}

function showResults(data) {
  showMatrix(data.ablation_2x2);
  populateTable(ui("suite"), ["System", ...data.table1.columns], data.table1.rows.map(row =>
    ({values: [row.system, ...row.cells, row.all], highlight: row.highlight})));
  const states = data.initial_states;
  ui("state-bars").append(...states.values.map(row => barRow(row.label, row.solved + "/" + states.denominator,
    (100 * row.solved / states.denominator) + "%")));
  switchGroup(ui("tabs"), [["suite", "By suite"], ["states", "Five initial states"], ["molmo", "MolmoSpaces"]], "suite", key => {
    document.querySelectorAll("[data-panel]").forEach(panel => { panel.hidden = panel.dataset.panel !== key; });
  });
  switchGroup(ui("cases"), data.cases.map((item, i) => [i, item.label]), 0, key => {
    for (const node of document.querySelectorAll("[data-case]")) node.textContent = data.cases[key][node.dataset.case];
  });
  populateTable(ui("real-table"), ["Task", "RATs", "RegHarness"], data.real_robot.rows.map(row =>
    ({values: [row.task, row.rats, row.regharness], highlight: row.total})));
}

function realClip(item) {
  const wrapper = el("div", "real-clip");
  const change = media_overrides[item.file];
  const caption = el("div", "real-caption");
  const speed = el("span");
  caption.append(el("strong", "", item.task));
  caption.append(speed);
  function label(text) {
    speed.textContent = text;
  }
  label(change ? item.caption.replace(/\d+×/, change.speed) : item.caption);
  const video = videoFor(change ? change.file : item.file, item.task + " · " + speed.textContent);
  if (change) {
    video.style.aspectRatio = change.width + " / " + change.height;
    video.addEventListener("error", () => {
      // Both views are H.264. Keep the full-view poster on a browser without that decoder.
      if (!video.canPlayType('video/mp4; codecs="avc1.640028"')) return;
      label(item.caption);
      video.style.removeProperty("aspect-ratio");
      video.setAttribute("aria-label", item.task + " · " + speed.textContent);
      video.poster = "assets/media/" + item.file.replace(/\.mp4$/, ".jpg");
      video.src = "assets/media/" + item.file;
      syncVideo(video);
    }, {once: true});
  }
  wrapper.append(video, caption);
  return wrapper;
}

function enableCopy(text) {
  const button = ui("copy");
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "Copied";
    } catch {
      const selection = getSelection();
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('[data-value="bibtex"]'));
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = document.execCommand("copy") ? "Copied" : "Select and copy";
    }
  };
}

async function init() {
  try {
    const response = await fetch("assets/data/site-data.json");
    if (!response.ok) throw new Error("Missing data");
    const data = await response.json();
    showPaper(data);
    showHero(data);
    showHeadline(data.headline);
    walkThrough(data.walkthrough);
    showResults(data);
    showStage(data);
    ui("real-clips").append(...data.gallery.filter(item => item.set === "real").map(realClip));
    enableCopy(data.bibtex);
  } catch {
    ui("error").textContent = "The project data could not be loaded. Please reload the page.";
    ui("error").hidden = false;
  }
}
init();
