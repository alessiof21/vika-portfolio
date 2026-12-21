"use strict";

const root = document.documentElement;
const menu = document.querySelector("#menu");
const toggle = document.querySelector("#toggle");
const back = document.querySelector(".back");
const viewer = document.querySelector("#viewer");
const mobile = matchMedia("(max-width: 900px)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function setMenu(open) {
  root.classList.toggle("menu-open", open);
  toggle.setAttribute("aria-expanded", String(open));
  document.querySelector("main").inert = open;
  document.querySelector("footer").inert = open;
  if (open) menu.scrollTop = 0;
}

toggle.hidden = false;
toggle.addEventListener("click", () => setMenu(!root.classList.contains("menu-open")));
document.querySelector(".site-header").addEventListener("click", event => {
  if (event.target.closest("a")) setMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && root.classList.contains("menu-open")) {
    setMenu(false);
    toggle.focus();
  }
});
mobile.addEventListener("change", () => setMenu(false));
window.addEventListener("hashchange", () => setMenu(false));

function updateBackLink() {
  back.hidden = window.scrollY < window.innerHeight;
}
window.addEventListener("scroll", updateBackLink, { passive: true });
window.addEventListener("resize", updateBackLink);
updateBackLink();

// Стрелки дополняют обычную прокрутку пальцем и трекпадом.
function setupRail(rail) {
  const arrows = rail.closest("article").querySelector(".arrows");
  const [previous, next] = arrows.querySelectorAll("button");

  function update() {
    const limit = rail.scrollWidth - rail.clientWidth;
    arrows.hidden = limit <= 1;
    previous.disabled = rail.scrollLeft < 1;
    next.disabled = rail.scrollLeft >= limit - 1;
  }

  function move(direction) {
    const [first, second] = rail.children;
    const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    rail.scrollBy({ left: direction * step });
  }

  previous.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  rail.addEventListener("scroll", update, { passive: true });
  new ResizeObserver(update).observe(rail);
  update();
}

document.querySelectorAll(".posters, .slides").forEach(setupRail);

// Загружаем только видимые превью. Полноразмерное видео открывается по клику.
function setupPreviews(button) {
  const videos = button.closest("article").querySelectorAll("video");
  const visible = new Set();
  let paused = reducedMotion.matches || Boolean(navigator.connection?.saveData);

  function update() {
    button.textContent = paused ? "Включить видео" : "Пауза";
    for (const video of videos) {
      if (paused || document.hidden || viewer.open || !visible.has(video)) {
        video.pause();
        continue;
      }
      if (!video.src) video.src = video.dataset.src;
      // При запрете автозапуска остаётся кликабельная обложка.
      video.play().catch(() => video.parentElement.classList.remove("playing"));
    }
  }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    update();
  });
  for (const video of videos) {
    video.addEventListener("playing", () => video.parentElement.classList.add("playing"));
    video.addEventListener("pause", () => video.parentElement.classList.remove("playing"));
    observer.observe(video);
  }

  button.hidden = false;
  button.addEventListener("click", () => {
    paused = !paused;
    update();
  });
  reducedMotion.addEventListener("change", () => {
    paused = reducedMotion.matches || Boolean(navigator.connection?.saveData);
    update();
  });
  document.addEventListener("visibilitychange", update);
  viewer.addEventListener("close", update);
  update();
}

document.querySelectorAll(".motion").forEach(setupPreviews);

// Ссылки ведут на исходные файлы и работают даже без JavaScript.
const stage = viewer.querySelector(".stage");
const zoom = viewer.querySelector("#zoom");
const original = viewer.querySelector("#original");
let works = [];
let current = 0;

function setZoom(enabled, point) {
  const image = stage.querySelector("img");
  const x = point?.x ?? 0.5;
  const y = point?.y ?? 0;
  stage.classList.toggle("zoomed", enabled);
  zoom.setAttribute("aria-pressed", String(enabled));
  zoom.setAttribute("aria-label", enabled ? "Уменьшить" : "Увеличить");
  zoom.textContent = enabled ? "−" : "+";
  if (enabled && image) {
    stage.scrollLeft = x * image.clientWidth - stage.clientWidth / 2;
    stage.scrollTop = y * image.clientHeight - stage.clientHeight / 2;
  } else {
    stage.scrollTo(0, 0);
  }
}

function clearStage() {
  const video = stage.querySelector("video");
  if (video) {
    video.pause();
    video.removeAttribute("src");
    video.load();
  }
  stage.replaceChildren();
}

// Учитываем поля вокруг изображения с object-fit: contain.
function imagePoint(event) {
  const image = event.currentTarget;
  const scale = Math.min(image.clientWidth / image.naturalWidth, image.clientHeight / image.naturalHeight);
  return {
    x: 0.5 + (event.offsetX - image.clientWidth / 2) / (image.naturalWidth * scale),
    y: 0.5 + (event.offsetY - image.clientHeight / 2) / (image.naturalHeight * scale),
  };
}

function showWork(index) {
  current = (index + works.length) % works.length;
  const link = works[current];
  const description = link.querySelector("img").alt;
  const isVideo = link.classList.contains("clip");
  clearStage();
  setZoom(false);
  zoom.hidden = isVideo;
  original.href = link.href;
  viewer.querySelector("#counter").textContent = `${current + 1} / ${works.length}`;
  viewer.querySelector("#caption").textContent = description;

  if (isVideo) {
    const video = document.createElement("video");
    video.controls = true;
    video.playsInline = true;
    video.poster = link.querySelector("img").src;
    video.setAttribute("aria-label", description);
    video.src = link.href;
    stage.append(video);
    video.play().catch(() => {}); // Остаются встроенные кнопки плеера.
  } else {
    const image = new Image();
    image.alt = description;
    // Пока оригинал загружается, показываем уже доступное превью.
    const preview = link.querySelector("img");
    image.src = preview.src;
    image.style.setProperty("--image-width", preview.getAttribute("width") + "px");
    image.addEventListener("click", event => {
      if (image.naturalWidth) setZoom(!stage.classList.contains("zoomed"), imagePoint(event));
    });
    stage.append(image);
    const full = new Image();
    full.onload = () => {
      if (image.isConnected) image.src = full.src;
    };
    full.onerror = () => {
      if (image.isConnected) viewer.querySelector("#caption").textContent = "Оригинал недоступен. Показано превью.";
    };
    full.src = link.href;
  }
}

document.querySelectorAll(".gallery").forEach(gallery => {
  gallery.addEventListener("click", event => {
    const link = event.target.closest("a");
    if (!link || !viewer.showModal || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    event.preventDefault();
    works = [...gallery.querySelectorAll("a")];
    viewer.showModal();
    document.querySelectorAll(".clip video").forEach(video => video.pause());
    showWork(works.indexOf(link));
  });
});

zoom.addEventListener("click", () => setZoom(!stage.classList.contains("zoomed")));
viewer.querySelector("#close").addEventListener("click", () => viewer.close());
viewer.querySelector("#prev").addEventListener("click", () => showWork(current - 1));
viewer.querySelector("#next").addEventListener("click", () => showWork(current + 1));
viewer.addEventListener("close", clearStage);
viewer.addEventListener("keydown", event => {
  if (event.target.matches("video") || stage.classList.contains("zoomed")) return;
  if (event.key === "ArrowLeft") showWork(current - 1);
  if (event.key === "ArrowRight") showWork(current + 1);
});
