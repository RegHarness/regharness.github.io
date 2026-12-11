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

function videoFor(file, description, paired = false) {
  const video = el("video");
  video.muted = true;
  video.defaultMuted = true;
  video.loop = !paired;
  video.playsInline = true;
  video.preload = "metadata";
  video.controls = motion.matches;
  video.poster = "assets/media/" + file.replace(/\.mp4$/, ".jpg");
  video.src = "assets/media/" + file;
  video.setAttribute("aria-label", description);
  if (!paired) videoObserver.observe(video);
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

function syncComparison(videos, badges) {
  let visible = false;
  let holdTimer = null;
  const active = () => visible && !document.hidden && !motion.matches;
  const bothEnded = () => videos.every(video => video.ended);
  function update() {
    badges.forEach((badge, i) => { badge.hidden = !motion.matches && !videos[i].ended; });
    if (!active() || !bothEnded()) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    if (!active()) {
      videos.forEach(video => video.pause());
      return;
    }
    if (bothEnded()) {
      if (holdTimer === null) holdTimer = setTimeout(() => {
        holdTimer = null;
        const box = ui("hero").getBoundingClientRect();
        if (!active() || !bothEnded() || box.bottom <= 0 || box.top >= innerHeight) return;
        videos.forEach(video => { video.currentTime = 0; });
        update();
      }, 3000);
      return;
    }
    if (videos.some(video => !video.ended && video.readyState < 3)) {
      videos.forEach(video => video.pause());
      return;
    }
    for (const video of videos) {
      if (!video.ended && video.paused) video.play().catch(error => {
        if (error.name === "NotAllowedError") video.controls = true;
      });
    }
  }
  for (const video of videos) {
    for (const event of ["canplay", "waiting", "ended", "seeked"]) video.addEventListener(event, update);
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio > 0;
    update();
  }, {threshold: [0, 0.01]}).observe(ui("hero"));
  motion.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  update();
}

function showHero(data) {
  const ratios = [];
  for (const item of data.hero_reel) {
    const panel = el("figure", "reel-panel");
    const video = videoFor(item.file, item.task + " · " + item.caption);
    const size = clipSizes[item.file] || Object.values(media_overrides).find(clip => clip.file === item.file);
    const ratio = size.width / size.height;
    ratios.push(ratio);
    panel.style.setProperty("--clip-ratio", ratio);
    const caption = el("figcaption");
    caption.append(el("strong", "", item.label), el("span", "", item.task), el("small", "", item.caption));
    panel.append(video, caption);
    ui("reel").append(panel);
  }
  ui("reel").style.setProperty("--real-ratio", ratios[0]);
  ui("reel").style.setProperty("--right-height-factor", 1 / ratios[1] + 1 / ratios[2]);
  const trial = data.hero_trial;
  const videos = [];
  const badges = [];
  for (const [key, system] of [["rats", "RATs"], ["regharness", "RegHarness"]]) {
    const clip = el("div", "hero-clip");
    const frame = el("div", "compare-frame");
    const solved = trial[key].solved;
    const badge = el("span", "end-badge " + (solved ? "solved" : "unsolved"));
    const mark = el("span", "", solved ? "✓" : "✕");
    mark.setAttribute("aria-hidden", "true");
    badge.append(mark, " " + trial[key].caption);
    const video = videoFor(trial[key].file, system + " · " + trial.task + " · " + trial[key].caption, true);
    frame.append(video, badge);
    const caption = el("div", "hero-caption");
    caption.append(el("strong", "", system), el("span", "", trial[key].caption));
    clip.append(frame, caption);
    ui("hero").append(clip);
    videos.push(video);
    badges.push(badge);
  }
  syncComparison(videos, badges);
  const ledger = trial.regharness.ledger;
  for (const entry of ledger) {
    ui("ledger").append(cell(entry.slice(0, -1), entry.slice(-1), data.walkthrough.cell_legend));
  }
  const commits = ledger.filter(entry => entry.endsWith("c")).length;
  const retries = ledger.filter(entry => entry.endsWith("r")).length;
  ui("ledger-summary").textContent = commits + (commits === 1 ? " step" : " steps") + " committed" +
    (retries ? " · " + retries + (retries === 1 ? " retry" : " retries") : "");
  for (const code of ["c", "r"]) {
    const item = el("span");
    const swatch = el("span", "step-cell " + code);
    swatch.setAttribute("aria-hidden", "true");
    item.append(swatch, data.walkthrough.cell_legend[code]);
    ui("ledger-legend").append(item);
  }
  ui("task").textContent = trial.suite + " · “" + trial.task + "”";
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

function realClip(item, gallery) {
  const wrapper = el("div", gallery ? "" : "real-clip");
  const change = gallery ? null : media_overrides[item.file];
  const caption = el("div", gallery ? "clip-caption" : "real-caption");
  const speed = el("span");
  if (!gallery) caption.append(el("strong", "", item.task));
  caption.append(speed);
  function label(text) {
    speed.textContent = text;
  }
  label(change ? item.caption.replace(/\d+×/, change.speed) : item.caption);
  const video = videoFor(change ? change.file : item.file, item.task + " · " + speed.textContent);
  if (gallery) {
    const size = clipSizes[item.file];
    video.style.aspectRatio = size ? "auto " + size.width + " / " + size.height : "auto 16 / 9";
  }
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

function galleryTile(item) {
  const tile = el("article", "tile lift");
  tile.dataset.set = item.set;
  if (item.kind === "pair") {
    const pair = el("div", "video-pair");
    for (const clip of [item.rats, item.regharness]) {
      const block = el("div");
      block.append(videoFor(clip.file, item.task + " · " + clip.caption), el("div", "clip-caption", clip.caption));
      pair.append(block);
    }
    tile.append(pair);
  } else {
    tile.append(realClip(item, true));
  }
  const copy = el("div", "tile-copy");
  copy.append(el("div", "tile-tag", item.tag), el("div", "tile-task", item.task));
  tile.append(copy);
  return tile;
}

function showGallery(items) {
  const gallery = ui("gallery");
  const clips = items.filter(item => item.kind === "pair" || item.kind === "single");
  const tiles = clips.map(galleryTile);
  gallery.append(...tiles);
  ui("real-clips").append(...items.filter(item => item.kind === "single" && item.set === "real").map(item => realClip(item, false)));
  const previous = ui("previous-clip");
  const next = ui("next-clip");
  function edges() {
    previous.disabled = gallery.scrollLeft < 2;
    next.disabled = gallery.scrollLeft + gallery.clientWidth >= gallery.scrollWidth - 2;
  }
  function scroll(direction) {
    const left = gallery.getBoundingClientRect().left;
    const offsets = tiles.filter(tile => !tile.hidden).map(tile => tile.getBoundingClientRect().left - left);
    const distance = direction > 0 ? offsets.find(x => x > 2) : offsets.reverse().find(x => x < -2);
    if (distance !== undefined) gallery.scrollBy({left: distance, behavior: motion.matches ? "instant" : "smooth"});
  }
  previous.onclick = () => scroll(-1);
  next.onclick = () => scroll(1);
  gallery.addEventListener("scroll", edges, {passive: true});
  new ResizeObserver(edges).observe(gallery);
  const labels = {libero: "LIBERO-PRO", molmo: "MolmoSpaces", real: "Real robot"};
  const notes = {
    all: "Pairs show RATs on the left and RegHarness on the right, from the same initial state. Single clips are RegHarness runs. Scroll sideways for more.",
    libero: "RATs on the left, RegHarness on the right, from the same initial state. Scroll sideways for more.",
    molmo: "Solved RegHarness trials in MolmoSpaces. Scroll sideways for more.",
    real: "RegHarness on the Kinova Gen3 arm, sped up as marked. Scroll sideways for more."
  };
  const sets = [...new Set(clips.map(item => item.set))];
  const filters = [["all", "All"], ...sets.map(set => [set, labels[set] ?? set])];
  switchGroup(ui("filters"), filters, "all", key => {
    ui("gallery-note").textContent = notes[key];
    for (const tile of tiles) tile.hidden = key !== "all" && tile.dataset.set !== key;
    gallery.scrollLeft = 0;
    edges();
  });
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
    showGallery(data.gallery);
    enableCopy(data.bibtex);
  } catch {
    ui("error").textContent = "The project data could not be loaded. Please reload the page.";
    ui("error").hidden = false;
  }
}
init();
