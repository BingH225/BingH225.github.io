const $ = (sel) => document.querySelector(sel);

/* ---------------- theme ---------------- */
export const theme = {
  init() {
    const saved = safeGet("theme");
    if (saved === "light" || saved === "dark") document.documentElement.dataset.theme = saved;
    $("#theme-toggle").addEventListener("click", () => {
      const next = this.effective() === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      safeSet("theme", next);
    });
  },
  effective() {
    const t = document.documentElement.dataset.theme;
    if (t === "light" || t === "dark") return t;
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  },
};

export function safeGet(key) { try { return localStorage.getItem(key); } catch { return null; } }
export function safeSet(key, value) { try { localStorage.setItem(key, value); } catch { /* 隐私模式 */ } }

const slot = (name) => `[data-slot="${name}"]`;
const text = (value) => typeof value === "string" ? value : "";

function renderList(name, items, fill) {
  if (!Array.isArray(items)) return;
  const templates = Array.from(document.querySelector(`#template-${name}`).content.children);
  const rows = items.map((item, index) => {
    const row = templates[Math.min(index, templates.length - 1)].cloneNode(true);
    fill(row, item);
    return row;
  });
  document.querySelector(slot(name)).replaceChildren(...rows);
}

function renderFields(row, fields) {
  for (const [selector, value] of Object.entries(fields)) {
    row.querySelector(selector).textContent = text(value);
  }
}

function updateSections(content) {
  const hasContent = (container) => Array.from(container.querySelectorAll("[data-slot]")).some((el) => {
    const value = content[el.dataset.slot];
    return Array.isArray(value) ? value.length > 0 : text(value).trim() !== "";
  });

  const about = $("#about .about");
  const now = $("#about .now");
  about.hidden = !hasContent(about);
  now.hidden = !hasContent(now);

  let number = 0;
  for (const section of document.querySelectorAll("#view-home .section")) {
    section.hidden = !hasContent(section);
    if (!section.hidden) section.querySelector(".idx").textContent = String(++number).padStart(2, "0");
  }

  const actions = $(".hero-actions");
  const buttons = Array.from(actions.querySelectorAll('a[href^="#"]'));
  for (const link of [...document.querySelectorAll('.nav a[href^="#"]'), ...buttons]) {
    const target = document.getElementById(link.getAttribute("href").slice(1));
    if (target?.classList.contains("section")) link.hidden = target.hidden;
  }
  actions.hidden = buttons.every((link) => link.hidden);
}

function render(content) {
  const heroTitle = text(content["hero-title"]).trim() || content.name;
  for (const el of document.querySelectorAll("[data-slot]")) {
    const value = el.dataset.slot === "hero-title" ? heroTitle : content[el.dataset.slot];
    if (typeof value === "string") el.textContent = value;
  }
  if (typeof content.name === "string") {
    document.title = content.name;
    document.querySelector('meta[name="description"]').content = `${content.name} 的个人主页`;
  }

  renderList("hero-meta", content["hero-meta"], (row, item) => renderFields(row, { span: item }));
  renderList("now", content.now, (row, item) => renderFields(row, {
    ".k": item?.label, "span:last-child": item?.text,
  }));
  renderList("timeline", content.timeline, (row, item) => renderFields(row, {
    time: item?.period, h3: item?.title, p: item?.description,
  }));
  renderList("projects", content.projects, (row, item) => {
    renderFields(row, { ".tag": item?.tag, ".year": item?.year, h3: item?.title, p: item?.description });
    const href = text(item?.href).trim();
    if (/^https?:\/\//i.test(href)) {
      const link = document.createElement("a");
      link.href = href;
      link.textContent = text(item.title);
      row.querySelector("h3").replaceChildren(link);
    }
  });
  renderList("interests", content.interests, (row, item) => { row.textContent = text(item); });
  renderList("links", content.links, (row, item) => {
    renderFields(row, { span: item?.label });
    const href = text(item?.href).trim();
    if (/^(#|https?:\/\/|mailto:)/i.test(href)) row.setAttribute("href", href);
  });
  updateSections(content);
}

export async function loadHomeContent(paths) {
  for (const path of paths) {
    try {
      const response = await fetch(path);
      if (!response.ok) continue;
      const content = await response.json();
      render(content);
      return content;
    } catch { /* 继续尝试调用方提供的备用内容。 */ }
  }
}

export function scrollToHomeAnchor() {
  const id = location.hash.slice(1);
  if (id && !id.startsWith("/")) document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
}

/* ---------------- home effects ---------------- */
export function initHome() {
  $("#year").textContent = new Date().getFullYear();

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

  let lastY = 0;
  addEventListener("scroll", () => {
    if (document.body.dataset.route !== "home") return;
    const y = scrollY;
    $("#topbar").classList.toggle("tucked", y > 240 && y > lastY + 4);
    if (y < lastY - 4 || y < 240) $("#topbar").classList.remove("tucked");
    lastY = y;
  }, { passive: true });

  if (matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) {
    document.querySelectorAll(".tilt").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(800px) rotateX(${(-y * 6).toFixed(2)}deg) rotateY(${(x * 8).toFixed(2)}deg) translateY(-3px)`;
      });
      card.addEventListener("pointerleave", () => { card.style.transform = ""; });
    });
  }
}

function staticChatUrl(value) {
  const href = text(value).trim();
  if (!/^https:\/\/[^/?#]/i.test(href) || /[\s\\]/.test(href)) return null;
  try {
    const url = new URL(href);
    if (!url.username && !url.password) return url.href;
  } catch { /* 无效地址。 */ }
  return null;
}

function navigateStaticHome() {
  if (location.hash.startsWith("#/") && location.hash !== "#/") {
    history.replaceState(null, "", "#/");
  }
  if (location.hash === "" || location.hash === "#/") window.scrollTo({ top: 0 });
  else scrollToHomeAnchor();
}

async function startStaticHome() {
  theme.init();
  document.body.dataset.route = "home";
  $("#view-home").hidden = false;
  addEventListener("hashchange", navigateStaticHome);
  navigateStaticHome();

  const content = await loadHomeContent(["content.json"]);
  const href = staticChatUrl(content?.chat_url);
  if (href) {
    const entry = $(".chat-entry");
    entry.href = href;
    entry.querySelector(".chat-entry-label").textContent = text(content.chat_label).trim() || "Talk to me";
    entry.hidden = false;
  }
  initHome();
  scrollToHomeAnchor();
}

if (document.documentElement.dataset.mode === "static") startStaticHome();
