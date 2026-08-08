/* ============================================================
 * 一日三餐搭配
 * app.js
 * ============================================================ */

const TYPE_TAGS = {
  meal: "正餐",
  main: "主菜",
  staple: "主食",
  soup: "汤品",
  snack: "加餐",
};

const SELECTED_KEY = "recipe.selected.v1";
const CHECKED_KEY = "recipe.checked.v1";

/* ---------- 随机规则 ---------- */
// 每餐需要的菜品类型组合
const RANDOM_RULES = {
  早餐: ["meal"],
  午餐: ["main", "staple", "soup"],
  晚餐: ["main", "staple"],
  加餐: ["snack"],
};

/* ---------- 全局状态 ---------- */
let recipesData = null;
let mealSections = [];
let selectedItems = []; // [{ category, name, ingredients, type }]
const checkedIngredients = new Set(); // 已勾选购买的食材名

/* ---------- DOM ---------- */
const $ = (sel) => document.querySelector(sel);

const elMealGrid = $("#mealGrid");
const elCount = $("#selectedCount");
const elRandomBtn = $("#randomAllBtn");
const elOpenDrawerBtn = $("#openDrawerBtn");
const elDrawer = $("#drawer");
const elMask = $("#drawerMask");
const elDrawerClose = $("#drawerCloseBtn");
const elMealTotal = $("#mealTotal");
const elSelectedMeals = $("#selectedMeals");
const elShoppingList = $("#shoppingList");
const elClearBtn = $("#clearBtn");

/* ============================================================
 * 数据加载
 * ============================================================ */
async function loadRecipes() {
  try {
    const res = await fetch("recipes.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    recipesData = await res.json();

    mealSections = recipesData.categories.map((c) => c);

    renderMealSections();
    updateUI(); // 同步已保存的选中状态到按钮
  } catch (err) {
    console.error("加载 recipes.json 失败：", err);
    elMealGrid.innerHTML = `<div class="empty-tip" style="padding:60px 0;">
      加载食谱数据失败，请检查 recipes.json 文件路径。<br>(${err.message})
    </div>`;
  }
}

/* ============================================================
 * 渲染：餐次卡片
 * ============================================================ */
function renderMealSections() {
  elMealGrid.innerHTML = "";

  for (const section of mealSections) {
    elMealGrid.appendChild(buildMealCard(section));
  }
}

/**
 * 构建一张餐次卡片
 * @param {{name:string, items:Array}} section
 */
function buildMealCard(section) {
  const card = document.createElement("section");
  card.className = "meal-card";
  card.dataset.category = section.name;

  const header = document.createElement("div");
  header.className = "meal-card-header";

  const title = document.createElement("h2");
  title.className = "meal-title";
  title.textContent = section.name;

  const count = document.createElement("span");
  count.className = "meal-count";
  count.textContent = `${section.items.length} 种选择`;

  header.appendChild(title);
  header.appendChild(count);

  const body = document.createElement("div");
  body.className = "meal-body";

  // 按 type 分类分组展示
  const grouped = {};
  for (const item of section.items) {
    const key = TYPE_TAGS[item.type] || "其他";
    (grouped[key] = grouped[key] || []).push(item);
  }

  for (const [tagName, items] of Object.entries(grouped)) {
    const tagGroup = document.createElement("div");
    tagGroup.className = "tag-group";
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = tagName;
    tagGroup.appendChild(tag);
    body.appendChild(tagGroup);

    for (const item of items) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "meal-item";
      btn.textContent = item.name;
      btn.dataset.name = item.name;
      btn.title = item.name;

      btn.addEventListener("click", () =>
        toggleSelect(section.name, item, btn),
      );
      body.appendChild(btn);
    }
  }

  card.appendChild(header);
  card.appendChild(body);
  return card;
}

/* ============================================================
 * 选择逻辑
 * ============================================================ */
function toggleSelect(category, item, btn) {
  const idx = selectedItems.findIndex((s) => s.name === item.name);
  if (idx >= 0) {
    selectedItems.splice(idx, 1);
    btn.classList.remove("selected");
  } else {
    selectedItems.push({
      category,
      name: item.name,
      ingredients: item.ingredients || [],
      type: item.type,
    });
    btn.classList.add("selected");
  }
  saveSelected();
  updateUI();
}

/* ============================================================
 * 本地保存（重启后恢复已选菜品 / 食材勾选状态）
 * ============================================================ */
function saveSelected() {
  try {
    localStorage.setItem(SELECTED_KEY, JSON.stringify(selectedItems));
  } catch (err) {
    console.warn("保存选中状态失败：", err);
  }
}

function loadSelected() {
  try {
    const raw = localStorage.getItem(SELECTED_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (Array.isArray(data)) {
      // 仅保留有效的菜品条目（name/category/type/ingredients）
      selectedItems = data.filter(
        (s) =>
          s &&
          typeof s.name === "string" &&
          typeof s.category === "string" &&
          typeof s.type === "string" &&
          Array.isArray(s.ingredients),
      );
    }
  } catch (err) {
    console.warn("读取选中状态失败：", err);
    selectedItems = [];
  }
}

function saveChecked() {
  try {
    localStorage.setItem(CHECKED_KEY, JSON.stringify([...checkedIngredients]));
  } catch (err) {
    console.warn("保存勾选状态失败：", err);
  }
}

function loadChecked() {
  try {
    const raw = localStorage.getItem(CHECKED_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (Array.isArray(data)) {
      checkedIngredients.clear();
      for (const name of data) {
        if (typeof name === "string") checkedIngredients.add(name);
      }
    }
  } catch (err) {
    console.warn("读取勾选状态失败：", err);
  }
}

function isSelected(name) {
  return selectedItems.some((s) => s.name === name);
}

/* ============================================================
 * 随机搭配
 * ============================================================ */
function randomPick() {
  selectedItems = [];

  // 清除所有按钮选中态
  elMealGrid.querySelectorAll(".meal-item").forEach((btn) => {
    btn.classList.remove("selected");
  });

  for (const section of mealSections) {
    const rule = RANDOM_RULES[section.name];
    if (!rule) continue;

    // 按 type 分组
    const groups = {};
    for (const item of section.items) {
      (groups[item.type] = groups[item.type] || []).push(item);
    }

    for (const type of rule) {
      const pool = groups[type] || [];
      if (!pool.length) continue;

      const picked = pool[Math.floor(Math.random() * pool.length)];
      selectedItems.push({
        category: section.name,
        name: picked.name,
        ingredients: picked.ingredients || [],
        type: picked.type,
      });
    }
  }

  // 同步按钮选中态
  elMealGrid.querySelectorAll(".meal-item").forEach((btn) => {
    if (isSelected(btn.dataset.name)) {
      btn.classList.add("selected");
    }
  });

  saveSelected();
  updateUI();
}

/* ============================================================
 * 食材清单统计
 * ============================================================ */
// 常备调味品 / 非具体食材关键词：命中则靠后显示
const CONDIMENT_KEYWORDS = [
  "盐",
  "生抽",
  "老抽",
  "酱油",
  "醋",
  "食用油",
  "橄榄油",
  "香油",
  "麻油",
  "蚝油",
  "黑胡椒",
  "白胡椒",
  "辣椒面",
  "辣椒粉",
  "代糖",
  "白糖",
  "冰糖",
  "料酒",
  "味精",
  "鸡精",
  "淀粉",
  "温水",
  "水",
  "葱花",
  "姜",
  "蒜",
  "葱",
  "小米辣",
  "干辣椒",
  "香菜",
  "虾皮",
];

function isCondiment(name) {
  return CONDIMENT_KEYWORDS.some((kw) => name.includes(kw));
}

function buildShoppingList() {
  const map = new Map();

  for (const sel of selectedItems) {
    for (const ing of sel.ingredients || []) {
      const normalized = ing.trim();
      if (!normalized) continue;

      if (!map.has(normalized)) {
        map.set(normalized, { total: 0, recipes: new Set() });
      }
      const entry = map.get(normalized);
      entry.total += 1;
      entry.recipes.add(sel.name);
    }
  }

  const list = [];
  for (const [name, info] of map) {
    list.push({
      name,
      count: info.total,
      recipes: [...info.recipes],
      condiment: isCondiment(name),
      checked: checkedIngredients.has(name),
    });
  }

  // 排序：未勾选的具体食材 → 未勾选的调味品 → 已勾选的具体食材 → 已勾选的调味品
  list.sort((a, b) => {
    if (a.checked !== b.checked) return a.checked ? 1 : -1;
    if (a.condiment !== b.condiment) return a.condiment ? 1 : -1;
    return b.count - a.count || b.recipes.length - a.recipes.length;
  });
  return list;
}

/* ============================================================
 * UI 更新
 * ============================================================ */
function updateUI() {
  const total = selectedItems.length;
  elCount.textContent = total;
  elOpenDrawerBtn.disabled = total === 0;
  elClearBtn.disabled = total === 0;

  elMealGrid.querySelectorAll(".meal-item").forEach((btn) => {
    btn.classList.toggle("selected", isSelected(btn.dataset.name));
  });

  renderShoppingList();
  renderSelectedMeals();
}

function renderSelectedMeals() {
  elMealTotal.textContent = selectedItems.length;

  if (!selectedItems.length) {
    elSelectedMeals.innerHTML = `<div class="empty-tip">还没有选择菜品</div>`;
    return;
  }

  elSelectedMeals.innerHTML = "";
  for (const sel of selectedItems) {
    const chip = document.createElement("span");
    chip.className = "meal-chip";
    chip.textContent = sel.name;
    elSelectedMeals.appendChild(chip);
  }
}

function createShoppingRow(item) {
  const row = document.createElement("label");
  row.className = "shopping-item";
  row.dataset.name = item.name;
  if (item.checked) row.classList.add("checked");

  const check = document.createElement("input");
  check.type = "checkbox";
  check.className = "shopping-check";
  check.checked = item.checked;

  // 勾选：变淡 + 移到最底部；取消勾选：恢复原位
  check.addEventListener("change", () => {
    if (check.checked) {
      checkedIngredients.add(item.name);
    } else {
      checkedIngredients.delete(item.name);
    }
    saveChecked();
    renderShoppingList();
  });

  const info = document.createElement("div");
  info.className = "shopping-info";

  const name = document.createElement("div");
  name.className = "shopping-name";
  name.textContent = item.name;

  const meta = document.createElement("div");
  meta.className = "shopping-meta";
  meta.textContent = `用于：${item.recipes.join("、")}`;

  info.appendChild(name);
  info.appendChild(meta);

  const qty = document.createElement("span");
  qty.className = "shopping-quantity";
  qty.textContent = `×${item.count}`;

  row.appendChild(check);
  row.appendChild(info);
  row.appendChild(qty);
  return row;
}

function findShoppingRow(name) {
  for (const row of elShoppingList.querySelectorAll(".shopping-item")) {
    if (row.dataset.name === name) return row;
  }
  return null;
}

function renderShoppingList() {
  const shopping = buildShoppingList();

  // 清理上次未完成动画的残留样式
  for (const row of elShoppingList.querySelectorAll(
    ".shopping-item.flip-moving",
  )) {
    row.classList.remove("flip-moving");
    row.style.transition = "";
    row.style.transform = "";
  }

  // FLIP 第一步（First）：记录每个食材行当前的位置
  const firstRects = new Map();
  for (const row of elShoppingList.querySelectorAll(".shopping-item")) {
    firstRects.set(row.dataset.name, row.getBoundingClientRect());
  }

  // 按新排序重排列表：复用已有行并更新状态，避免重建导致无法做过渡动画
  for (const item of shopping) {
    let row = findShoppingRow(item.name);
    if (!row) {
      row = createShoppingRow(item);
    } else {
      row.classList.toggle("checked", item.checked);
      row.querySelector(".shopping-check").checked = item.checked;
      const meta = row.querySelector(".shopping-meta");
      const metaText = `用于：${item.recipes.join("、")}`;
      if (meta.textContent !== metaText) meta.textContent = metaText;
      const qty = row.querySelector(".shopping-quantity");
      const qtyText = `×${item.count}`;
      if (qty.textContent !== qtyText) qty.textContent = qtyText;
    }
    elShoppingList.appendChild(row); // 自动将行移动到新排序位置
  }

  // 移除已不存在的行
  const validNames = new Set(shopping.map((i) => i.name));
  for (const row of [...elShoppingList.querySelectorAll(".shopping-item")]) {
    if (!validNames.has(row.dataset.name)) row.remove();
  }

  // FLIP 第二、三步（Invert + Play）：计算位移并播放平滑过渡动画
  requestAnimationFrame(() => {
    for (const row of elShoppingList.querySelectorAll(".shopping-item")) {
      const first = firstRects.get(row.dataset.name);
      if (!first) continue;

      const last = row.getBoundingClientRect();
      const dx = first.left - last.left;
      const dy = first.top - last.top;
      if (!dx && !dy) continue;

      // Invert：将行瞬间定位到旧位置
      row.classList.add("flip-moving");
      row.style.transform = `translate(${dx}px, ${dy}px)`;
      row.style.transition = "none";
      void row.offsetWidth; // 强制浏览器应用位移

      // Play：清除位移，让 transform 过渡平滑移动到新位置
      row.style.transition = "transform 0.35s cubic-bezier(0.4, 0, 0.2, 1)";
      row.style.transform = "";
      row.addEventListener(
        "transitionend",
        () => {
          row.classList.remove("flip-moving");
          row.style.transition = "";
          row.style.transform = "";
        },
        { once: true },
      );
    }
  });
}

/* ============================================================
 * 抽屉控制
 * ============================================================ */
function openDrawer() {
  elDrawer.classList.add("open");
  elMask.classList.add("show");
  elDrawer.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}

function closeDrawer() {
  elDrawer.classList.remove("open");
  elMask.classList.remove("show");
  elDrawer.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

/* ============================================================
 * 主题 / 暗色模式（完全跟随系统）
 * ============================================================ */
const darkMedia = window.matchMedia("(prefers-color-scheme: dark)");

function syncStatusBar(dark) {
  // 原生端：同步状态栏文字颜色与背景色
  if (window.Capacitor && window.Capacitor.isNativePlatform()) {
    const StatusBar = window.Capacitor.Plugins.StatusBar;
    if (StatusBar) {
      StatusBar.setStyle({ style: dark ? "DARK" : "LIGHT" });
      StatusBar.setBackgroundColor({
        color: dark ? "#1d1e1f" : "#ffffff",
      });
    }
  }
}

function applyTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  syncStatusBar(dark);
}

function initTheme() {
  applyTheme(darkMedia.matches);
}

// 监听系统暗色模式切换：手机系统切换深浅色时自动跟随
darkMedia.addEventListener("change", (e) => {
  applyTheme(e.matches);
});

/* ============================================================
 * 工具函数
 * ============================================================ */
function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

/* ============================================================
 * 事件绑定
 * ============================================================ */
elRandomBtn.addEventListener("click", randomPick);

elOpenDrawerBtn.addEventListener("click", () => {
  if (selectedItems.length) openDrawer();
});

elDrawerClose.addEventListener("click", closeDrawer);
elMask.addEventListener("click", closeDrawer);

elClearBtn.addEventListener("click", () => {
  selectedItems = [];
  checkedIngredients.clear();
  elMealGrid.querySelectorAll(".meal-item").forEach((btn) => {
    btn.classList.remove("selected");
  });
  saveSelected();
  saveChecked();
  updateUI();
  closeDrawer();
});

// ESC 关闭抽屉
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeDrawer();
});

/* ============================================================
 * 原生端：系统返回键 / 全局侧滑返回
 * ============================================================ */
function initBackButton() {
  // 仅原生端生效
  if (!(window.Capacitor && window.Capacitor.isNativePlatform())) return;

  const App = window.Capacitor.Plugins.App;
  if (!App) return;

  App.addListener("backButton", ({ canGoBack }) => {
    // 抽屉打开时：关闭抽屉，不退出应用
    const isDrawerOpen = elDrawer.classList.contains("open");
    if (isDrawerOpen) {
      closeDrawer();
      return;
    }
    // 抽屉未开：交回系统默认行为
    if (canGoBack) {
      return;
    }
  });
}

/* ============================================================
 * 启动
 * ============================================================ */
initTheme();
initBackButton();
loadSelected();
loadChecked();
loadRecipes();
