const grid = document.querySelector("#iconGrid");
const template = document.querySelector("#iconCardTemplate");
const currentIconEl = document.querySelector("#currentIcon");
const configPathEl = document.querySelector("#configPath");
const noticeEl = document.querySelector("#notice");
const refreshButton = document.querySelector("#refreshButton");
const openConfigButton = document.querySelector("#openConfigButton");

let state = {
  icons: [],
  currentIcon: "official"
};

function setNotice(message, tone = "normal") {
  noticeEl.textContent = message;
  noticeEl.dataset.tone = tone;
}

function render() {
  currentIconEl.textContent = state.currentIcon;
  grid.replaceChildren();

  for (const icon of state.icons) {
    const card = template.content.firstElementChild.cloneNode(true);
    const image = card.querySelector("img");
    const title = card.querySelector("h2");
    const code = card.querySelector("code");
    const button = card.querySelector("button");
    const buttonText = button.querySelector("span");

    card.classList.toggle("active", icon.id === state.currentIcon);
    image.src = `/assets/${icon.asset}`;
    image.alt = `${icon.name} 图标预览`;
    title.textContent = icon.name;
    code.textContent = icon.id;
    button.dataset.icon = icon.id;
    button.title = `应用 ${icon.name}`;
    button.querySelector("svg").setAttribute("focusable", "false");
    buttonText.textContent = icon.id === state.currentIcon ? "已选" : "应用";
    button.disabled = icon.id === state.currentIcon;
    grid.append(card);
  }
}

async function loadState() {
  const response = await fetch("/api/state");
  if (!response.ok) throw new Error("读取状态失败");
  state = await response.json();
  configPathEl.textContent = state.configPath;
  render();
}

async function applyIcon(icon) {
  setNotice(`正在写入 ${icon} ...`);
  const response = await fetch("/api/icon", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ icon })
  });
  const result = await response.json();

  if (!response.ok || !result.ok) {
    throw new Error(result.message || "写入失败");
  }

  state.currentIcon = result.currentIcon;
  render();
  setNotice(result.message, "success");
}

grid.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-icon]");
  if (!button) return;

  button.disabled = true;
  try {
    await applyIcon(button.dataset.icon);
  } catch (error) {
    setNotice(error.message, "error");
    button.disabled = false;
  }
});

refreshButton.addEventListener("click", async () => {
  try {
    await loadState();
    setNotice("已刷新当前配置。", "success");
  } catch (error) {
    setNotice(error.message, "error");
  }
});

openConfigButton.addEventListener("click", async () => {
  await fetch("/api/open-config", { method: "POST" });
});

loadState().catch((error) => {
  setNotice(error.message, "error");
});
