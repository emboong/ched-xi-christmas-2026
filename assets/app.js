/* CHED Region XI — Christmas Party 2026
   Reads window.CHED_CLIPS from data/clips.js so the page also works
   when opened straight from a folder (no web server needed). */

(function () {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const grid = $("#grid");
  const empty = $("#empty");
  const dialog = $("#player");
  const video = $("#video");
  const playerTitle = $("#playerTitle");
  const playerMeta = $("#playerMeta");
  const downloadBtn = $("#downloadBtn");
  const prevBtn = $("#prevBtn");
  const nextBtn = $("#nextBtn");
  const closeBtn = $("#closeBtn");
  const playerError = $("#playerError");
  const errorLink = $("#errorLink");

  const config = window.CHED_CLIPS || {};
  const clips = (config.clips || []).filter((c) => c && c.enabled !== false);
  let current = -1;

  /* ----------------------------- helpers ----------------------------- */

  const escapeHtml = (s) =>
    String(s).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[ch]));

  function clock(seconds) {
    const s = Math.round(Number(seconds) || 0);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return h
      ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`
      : `${m}:${String(r).padStart(2, "0")}`;
  }

  function runtimeLabel(totalSeconds) {
    if (totalSeconds < 60) return `${Math.round(totalSeconds)} sec`;
    const mins = Math.round(totalSeconds / 60);
    if (mins < 60) return `${mins} min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }

  function mediaUrl(clip) {
    const base = config.mediaBaseUrl || "../media/";
    const remote = /^https?:/i.test(base);
    // Hosted files use a readable name; local files keep clip-NN.mp4.
    const name = remote && clip.remoteFile ? clip.remoteFile : clip.file;
    return base.replace(/\/?$/, "/") + name;
  }

  function friendlyName(clip) {
    const prefix = config.downloadPrefix || "Clip";
    const safe = String(clip.title || clip.id || "clip")
      .replace(/[\\/:*?"<>|]+/g, "")
      .replace(/\s+/g, "-")
      .trim();
    return `${prefix}_${safe}.mp4`;
  }

  function downloadUrl(clip) {
    const url = mediaUrl(clip);
    const name = friendlyName(clip);
    if (/^https?:/i.test(url) && !/github\.com/i.test(url)) {
      // Ask the host (Cloudflare R2) to send it as an attachment so the
      // browser saves the file instead of opening a new tab.
      return `${url}?response-content-disposition=${encodeURIComponent(
        `attachment; filename="${name}"`
      )}`;
    }
    return url;
  }

  /* ------------------------------ render ----------------------------- */

  function card(clip, i) {
    const poster = clip.poster || "assets/posters/placeholder.jpg";
    const bits = [
      clip.time && `<span>${escapeHtml(clip.time)}</span>`,
      clip.sizeMb && `<span>${Number(clip.sizeMb).toFixed(0)} MB</span>`,
      `<span>1080p</span>`,
    ].filter(Boolean).join("");

    return `
      <article class="card" style="animation-delay:${i * 60}ms">
        <button class="thumb" type="button" data-index="${i}"
                aria-label="Play ${escapeHtml(clip.title || "clip")}">
          <img src="${escapeHtml(poster)}" alt="" width="1280" height="720"
               ${clips.length > 6 && i > 2 ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async">
          <span class="badge-index">${escapeHtml(clip.id || String(i + 1).padStart(2, "0"))}</span>
          <span class="badge-duration">${clock(clip.duration)}</span>
          <span class="play" aria-hidden="true"><svg><use href="#i-play"/></svg></span>
        </button>
        <div class="card-body">
          <h3 class="card-title">${escapeHtml(clip.title || `Clip ${i + 1}`)}</h3>
          ${clip.description ? `<p class="card-desc">${escapeHtml(clip.description)}</p>` : ""}
          <p class="card-meta">${bits}</p>
          <div class="card-actions">
            <button class="btn btn-primary" type="button" data-index="${i}">
              <svg><use href="#i-play"/></svg><span>Watch</span>
            </button>
            <a class="btn btn-ghost" href="${downloadUrl(clip)}"
               download="${escapeHtml(friendlyName(clip))}">
              <svg><use href="#i-download"/></svg><span>Download</span>
            </a>
          </div>
        </div>
      </article>`;
  }

  function render() {
    if (!clips.length) {
      grid.setAttribute("aria-busy", "false");
      empty.hidden = false;
      empty.textContent = config.emptyMessage ||
        "No clips have been added yet. Add them to data/clips.js.";
      return;
    }

    grid.innerHTML = clips.map(card).join("");
    grid.setAttribute("data-count", clips.length);
    grid.setAttribute("aria-busy", "false");

    grid.addEventListener("click", (event) => {
      const trigger = event.target.closest("[data-index]");
      if (!trigger || !grid.contains(trigger)) return;
      open(Number(trigger.dataset.index));
    });

    $("#statCount").textContent = clips.length;
    $("#statCount").nextElementSibling.textContent = clips.length === 1 ? "clip" : "clips";
    $("#statRuntime").textContent = runtimeLabel(
      clips.reduce((sum, c) => sum + (Number(c.duration) || 0), 0)
    );
  }

  /* ------------------------------ player ----------------------------- */

  function setHash(value) {
    try {
      const url = value ? "#" + value : location.pathname + location.search;
      history.replaceState(null, "", url);
    } catch (_) { /* blocked on file:// in some browsers - harmless */ }
  }

  function open(index) {
    const clip = clips[index];
    if (!clip) return;
    current = index;

    playerTitle.textContent = clip.title || `Clip ${index + 1}`;
    playerMeta.textContent = [
      clip.time,
      clock(clip.duration),
      clip.sizeMb ? `${Number(clip.sizeMb).toFixed(0)} MB` : null,
      "1080p",
    ].filter(Boolean).join(" \u00b7 ");

    video.poster = clip.poster || "";
    video.src = mediaUrl(clip);
    video.load();
    playerError.hidden = true;
    errorLink.href = mediaUrl(clip);

    downloadBtn.href = downloadUrl(clip);
    downloadBtn.setAttribute("download", friendlyName(clip));

    const many = clips.length > 1;
    prevBtn.disabled = !many;
    nextBtn.disabled = !many;

    if (!dialog.open) dialog.showModal();
    document.body.style.overflow = "hidden";
    setHash(clip.id || String(index + 1));

    const playing = video.play();
    if (playing && typeof playing.catch === "function") playing.catch(() => {});
  }

  function close() {
    video.pause();
    video.removeAttribute("src");
    video.load();
    document.body.style.overflow = "";
    setHash(null);
    if (dialog.open) dialog.close();
  }

  function step(dir) {
    if (clips.length < 2) return;
    open((current + dir + clips.length) % clips.length);
  }

  closeBtn.addEventListener("click", close);
  prevBtn.addEventListener("click", () => step(-1));
  nextBtn.addEventListener("click", () => step(1));

  dialog.addEventListener("close", () => {
    video.pause();
    video.removeAttribute("src");
    video.load();
    document.body.style.overflow = "";
    if (location.hash) setHash(null);
  });

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });

  video.addEventListener("error", () => {
    if (!dialog.open || !video.getAttribute("src")) return;
    playerError.hidden = false;
  });

  document.addEventListener("keydown", (event) => {
    if (!dialog.open) return;
    if (event.target === video) return; // let the player handle seeking
    if (event.key === "ArrowLeft") { event.preventDefault(); step(-1); }
    if (event.key === "ArrowRight") { event.preventDefault(); step(1); }
  });

  /* ------------------------------- boot ------------------------------ */

  if (!window.CHED_CLIPS) {
    grid.setAttribute("aria-busy", "false");
    empty.hidden = false;
    empty.textContent =
      "The clip list could not be loaded. Make sure data/clips.js is next to index.html.";
    return;
  }
  render();

  // Deep link: index.html#03 opens clip 03 straight away.
  const wanted = decodeURIComponent(location.hash.replace(/^#/, ""));
  if (wanted) {
    const hit = clips.findIndex((c) => c.id === wanted || c.file === wanted);
    if (hit >= 0) open(hit);
  }
})();
