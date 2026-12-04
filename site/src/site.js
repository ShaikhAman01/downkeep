const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

const top = document.querySelector(".top");
const edge = () => top.classList.toggle("scrolled", scrollY > 8);
addEventListener("scroll", edge, { passive: true });
edge();

const art = document.querySelector("[data-art]");
const tidy = document.querySelector("[data-tidy]");
const film = document.querySelector("#film");

/* Hero: the drawers fill once, the first time they are on screen, then rest */
if (art) {
  if (!reduced.matches) {
    art.classList.add("waiting");
    const watch = new IntersectionObserver((seen) => {
      if (!seen.some((entry) => entry.isIntersecting)) return;
      watch.disconnect();
      art.classList.replace("waiting", "play");
      art.addEventListener("animationend", (event) => {
        if (event.target.classList.contains("copy")) art.dataset.settled = "true";
      });
    }, { threshold: 0.35 });
    watch.observe(art);
  } else {
    art.dataset.settled = "true";
  }
}

/* One click: a small folder that really tidies and really undoes */
if (tidy) {
  const rows = [...document.querySelectorAll("[data-files] li")];
  const bins = new Map([...document.querySelectorAll("[data-bin]")].map((bin) => [bin.dataset.bin, bin]));
  const area = document.querySelector(".files-area");
  const undo = document.querySelector("[data-undo]");
  const status = document.querySelector("[data-status]");
  const left = document.querySelector("[data-left]");
  let moves = [];

  const count = (bin, by) => {
    const n = bin.querySelector("[data-n]");
    n.textContent = String(Number(n.textContent) + by);
    bin.classList.toggle("got", Number(n.textContent) > 0);
  };
  const remaining = (n) => { left.textContent = n === 1 ? "1 file" : `${n} files`; };

  function fly(row) {
    const bin = bins.get(row.dataset.to);
    const from = row.getBoundingClientRect();
    const to = bin.getBoundingClientRect();
    const x = to.left + to.width / 2 - (from.left + from.width / 2);
    const y = to.top + to.height / 2 - (from.top + from.height / 2);
    const frames = reduced.matches
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [{ transform: "none", opacity: 1 }, { transform: `translate(${x}px, ${y}px) scale(0.25)`, opacity: 0 }];
    row.classList.add("flying");
    const motion = row.animate(frames, { duration: reduced.matches ? 200 : 560, easing: "cubic-bezier(0.77, 0, 0.175, 1)", fill: "forwards" });
    return { row, bin, motion };
  }

  tidy.addEventListener("click", async () => {
    tidy.disabled = true;
    status.textContent = "Checking each file again, then moving it.";
    const order = [...rows.filter((row) => row.dataset.to === "Trash"), ...rows.filter((row) => row.dataset.to !== "Trash")];
    let here = rows.length;
    moves = [];
    await Promise.all(order.map(async (row, at) => {
      await wait(at * (reduced.matches ? 20 : 70));
      const move = fly(row);
      moves.push(move);
      await move.motion.finished;
      row.classList.remove("flying");
      row.inert = true;
      count(move.bin, 1);
      here -= 1;
      remaining(here);
    }));
    area.classList.add("done");
    status.textContent = "All clear. Moved 3 copies to the Trash and 6 files into folders.";
    undo.hidden = false;
    undo.focus();
  });

  undo.addEventListener("click", async () => {
    undo.hidden = true;
    area.classList.remove("done");
    status.textContent = "Putting everything back.";
    let here = 0;
    await Promise.all([...moves].reverse().map(async ({ row, bin, motion }, at) => {
      await wait(at * (reduced.matches ? 20 : 50));
      count(bin, -1);
      row.classList.add("flying");
      motion.reverse();
      await motion.finished;
      motion.cancel();
      row.classList.remove("flying");
      row.inert = false;
      here += 1;
      remaining(here);
    }));
    moves = [];
    status.textContent = "Everything is back where it was.";
    tidy.disabled = false;
    tidy.focus();
  });
}

/* The film: muted, only while it is on screen, and never by itself when motion is reduced */
if (film) {
  let ours = false;
  let declined = false;

  film.addEventListener("pause", () => {
    if (!ours) declined = true;
    ours = false;
  });
  film.addEventListener("play", () => { declined = false; });

  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
      if (!reduced.matches && !declined && film.paused) {
        film.muted = true;
        film.play().catch(() => {});
      }
    } else if (!film.paused) {
      ours = true;
      film.pause();
    }
  }, { threshold: [0, 0.6] }).observe(film);
}
