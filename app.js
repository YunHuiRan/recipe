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
const OVERLAY_KEY = "recipe.recipes.overlay.v1";

/* ---------- 随机规则 ---------- */
// 每餐需要的菜品类型组合
const RANDOM_RULES = {
  早餐: ["meal"],
  午餐: ["main", "staple"],
  晚餐: ["main", "staple"],
  加餐: ["snack"],
};

/* ---------- 全局状态 ---------- */
let recipesData = null;
let mealSections = [];
let selectedItems = []; // [{ category, name, ingredients, type }]
const checkedIngredients = new Set(); // 已勾选购买的食材名
let editMode = false; // 编辑模式开关
let overlay = { adds: {}, edits: {}, deletes: {} }; // 自定义菜谱覆盖层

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
const elEditBtn = $("#editBtn");
const elEditTip = $("#editTip");

/* ============================================================
 * 数据加载
 * ============================================================ */
async function loadRecipes() {
  try {
    const res = await fetch("recipes.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    recipesData = await res.json();

    loadOverlay();
    mealSections = getMergedSections();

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

      btn.addEventListener("click", () => {
        // 编辑模式下点击菜品进入修改表单，否则为选中/取消
        if (editMode) {
          openEditDialog(section.name, item.name);
          return;
        }
        toggleSelect(section.name, item, btn);
      });

      if (editMode) {
        btn.classList.add("edit-mode-item");
        const badge = document.createElement("span");
        badge.className = "edit-badge";
        badge.textContent = "✎";
        badge.setAttribute("aria-hidden", "true");
        btn.appendChild(badge);
      }

      body.appendChild(btn);
    }
  }

  // 编辑模式：新增菜品入口
  if (editMode) {
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "meal-add-btn";
    addBtn.textContent = "＋ 添加菜品";
    addBtn.addEventListener("click", () => openAddDialog(section.name));
    body.appendChild(addBtn);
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
 * 编辑模式：自定义菜谱（增 / 删 / 改）
 * 说明：纯静态站点无法写回 recipes.json，
 * 所有改动以「覆盖层」形式保存在 localStorage，
 * 加载时与内置数据合并，重启不丢失。
 * ============================================================ */
function loadOverlay() {
  try {
    const raw = localStorage.getItem(OVERLAY_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return;
    overlay = {
      adds:
        data.adds && typeof data.adds === "object" ? data.adds : {},
      edits:
        data.edits && typeof data.edits === "object" ? data.edits : {},
      deletes:
        data.deletes && typeof data.deletes === "object"
          ? data.deletes
          : {},
    };
  } catch (err) {
    console.warn("读取自定义菜谱失败：", err);
    overlay = { adds: {}, edits: {}, deletes: {} };
  }
}

function saveOverlay() {
  try {
    localStorage.setItem(OVERLAY_KEY, JSON.stringify(overlay));
  } catch (err) {
    console.warn("保存自定义菜谱失败：", err);
  }
}

/**
 * 合并内置数据与覆盖层，得到最终展示的餐次数据（浅拷贝，不污染 recipesData）
 * @returns {Array<{name:string, items:Array}>}
 */
function getMergedSections() {
  if (!recipesData) return [];
  return recipesData.categories.map((cat) => {
    const items = [];
    const deleted = new Set(overlay.deletes[cat.name] || []);
    const edits = overlay.edits[cat.name] || {};
    const added = overlay.adds[cat.name] || [];

    for (const baseItem of cat.items) {
      if (deleted.has(baseItem.name)) continue;
      const edited = edits[baseItem.name];
      items.push(edited ? { ...edited } : { ...baseItem });
    }
    for (const a of added) {
      if (!items.some((i) => i.name === a.name)) items.push({ ...a });
    }
    return { name: cat.name, items };
  });
}

/**
 * 判断某菜品是「内置菜」「已修改菜」还是「自新增菜」，用于增删改的身份定位
 * @returns {{kind:"base"|"edited"|"added", index?:number, originalName?:string}}
 */
function resolveItemIdentity(category, name) {
  const addedArr = overlay.adds[category];
  if (Array.isArray(addedArr)) {
    const index = addedArr.findIndex((i) => i.name === name);
    if (index >= 0) return { kind: "added", index };
  }
  const edits = overlay.edits[category] || {};
  for (const [orig, item] of Object.entries(edits)) {
    if (item.name === name) return { kind: "edited", originalName: orig };
  }
  return { kind: "base", originalName: name };
}

function findItemInMerged(category, name) {
  const sec = mealSections.find((c) => c.name === category);
  return sec ? sec.items.find((i) => i.name === name) : null;
}

/** 删除菜品（内置菜记录到 deletes，自新增菜直接从 adds 移除） */
function deleteDish(category, name) {
  const id = resolveItemIdentity(category, name);
  if (id.kind === "added") {
    const arr = overlay.adds[category];
    arr.splice(id.index, 1);
    if (!arr.length) delete overlay.adds[category];
  } else {
    overlay.deletes[category] = overlay.deletes[category] || [];
    if (!overlay.deletes[category].includes(id.originalName)) {
      overlay.deletes[category].push(id.originalName);
    }
    if (overlay.edits[category]) {
      delete overlay.edits[category][id.originalName];
    }
  }
  saveOverlay();
  afterDataChange();
}

/**
 * 保存菜品（新增或修改）
 * @param {{kind:string, category:string, currentName:string, originalName:string, item:Object}|null} identity
 *        null 表示新增；否则标识被编辑菜品的身份
 * @param {{name:string, category:string, type:string, ingredients:Array}} data
 */
function applyDishSave(identity, data) {
  const item = {
    name: data.name,
    type: data.type,
    ingredients: data.ingredients,
  };
  // 编辑表单不提供做法/小贴士：修改已有菜品时保留原值，新增菜品不写入
  if (identity && identity.item) {
    if (identity.item.method && identity.item.method.length) {
      item.method = identity.item.method.slice();
    }
    if (identity.item.tips) item.tips = identity.item.tips;
  }

  if (!identity) {
    // 新增菜品
    overlay.adds[data.category] = overlay.adds[data.category] || [];
    overlay.adds[data.category].push(item);
  } else if (identity.kind === "added") {
    // 修改自新增菜品
    const arr = overlay.adds[identity.category];
    const idx = arr.findIndex((i) => i.name === identity.currentName);
    if (idx < 0) return;
    if (identity.category === data.category) {
      arr[idx] = item;
    } else {
      // 跨餐次移动
      arr.splice(idx, 1);
      if (!arr.length) delete overlay.adds[identity.category];
      overlay.adds[data.category] = overlay.adds[data.category] || [];
      overlay.adds[data.category].push(item);
    }
  } else {
    // 修改内置菜（含已修改过的内置菜）
    if (identity.category === data.category) {
      overlay.edits[data.category] = overlay.edits[data.category] || {};
      overlay.edits[data.category][identity.originalName] = item;
      // 若该菜曾被我方删除，则恢复
      const del = overlay.deletes[data.category] || [];
      const di = del.indexOf(identity.originalName);
      if (di >= 0) del.splice(di, 1);
    } else {
      // 跨餐次移动：原餐次按删除处理，新餐次按新增处理
      overlay.deletes[identity.category] =
        overlay.deletes[identity.category] || [];
      if (!overlay.deletes[identity.category].includes(identity.originalName)) {
        overlay.deletes[identity.category].push(identity.originalName);
      }
      if (overlay.edits[identity.category]) {
        delete overlay.edits[identity.category][identity.originalName];
      }
      overlay.adds[data.category] = overlay.adds[data.category] || [];
      overlay.adds[data.category].push(item);
    }
  }
  saveOverlay();
  afterDataChange();
}

/** 数据变化后：清理失效的已选菜品 → 重新合并 → 重新渲染 */
function afterDataChange() {
  const before = selectedItems.length;
  selectedItems = selectedItems.filter((s) =>
    mealSections.some(
      (c) => c.name === s.category && c.items.some((i) => i.name === s.name),
    ),
  );
  if (selectedItems.length !== before) saveSelected();

  mealSections = getMergedSections();
  renderMealSections();
  updateUI();
}

function setEditMode(on) {
  editMode = on;
  document.body.classList.toggle("edit-mode", on);
  elEditBtn.classList.toggle("active", on);
  elEditBtn.textContent = on ? "完成" : "编辑";
  if (elEditTip) elEditTip.hidden = !on;
  renderMealSections();
  updateUI();
}

/* ============================================================
 * 弹窗（新增 / 修改菜品、删除确认）
 * ============================================================ */
function openDialog(titleText, content, footer) {
  closeDialog();

  const mask = document.createElement("div");
  mask.className = "modal-mask";
  mask.addEventListener("click", closeDialog);

  const modal = document.createElement("div");
  modal.className = "modal";
  modal.addEventListener("click", (e) => e.stopPropagation());

  const header = document.createElement("div");
  header.className = "modal-header";
  const title = document.createElement("h3");
  title.textContent = titleText;
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "icon-btn";
  closeBtn.textContent = "✕";
  closeBtn.setAttribute("aria-label", "关闭");
  closeBtn.addEventListener("click", closeDialog);
  header.appendChild(title);
  header.appendChild(closeBtn);
  modal.appendChild(header);

  const body = document.createElement("div");
  body.className = "modal-body";
  body.appendChild(content);
  modal.appendChild(body);

  if (footer) modal.appendChild(footer);

  mask.appendChild(modal);
  document.body.appendChild(mask);
}

function closeDialog() {
  document.querySelectorAll(".modal-mask").forEach((m) => m.remove());
}

function buildFormRow(labelText, control) {
  const row = document.createElement("div");
  row.className = "form-row";
  const label = document.createElement("label");
  label.className = "form-label";
  label.textContent = labelText;
  row.appendChild(label);
  row.appendChild(control);
  return row;
}

function showFormError(errorBox, msg) {
  errorBox.textContent = msg;
  errorBox.hidden = false;
}

function openConfirmDialog(
  message,
  onConfirm,
  okText = "确定",
  okClass = "el-btn--primary",
  title = "确认操作",
) {
  const content = document.createElement("p");
  content.className = "confirm-text";
  content.textContent = message;

  const footer = document.createElement("div");
  footer.className = "modal-footer";
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "el-btn el-btn--ghost";
  cancelBtn.textContent = "取消";
  cancelBtn.addEventListener("click", closeDialog);
  const okBtn = document.createElement("button");
  okBtn.type = "button";
  okBtn.className = `el-btn ${okClass}`;
  okBtn.textContent = okText;
  okBtn.addEventListener("click", () => {
    closeDialog();
    if (onConfirm) onConfirm();
  });
  footer.appendChild(cancelBtn);
  footer.appendChild(okBtn);

  openDialog(title, content, footer);
}

/**
 * 打开新增 / 修改菜品弹窗
 * @param {{kind:string, category:string, currentName:string, originalName:string, item:Object}|null} identity
 *        null 表示新增；否则标识被编辑菜品的身份
 * @param {string} defaultCategory 新增时的默认餐次
 */
function openDishDialog(identity, defaultCategory) {
  const isEdit = !!identity;
  const cat = isEdit ? identity.category : defaultCategory;

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.className = "form-input";
  nameInput.placeholder = "如：香煎鸡胸肉";
  nameInput.maxLength = 60;
  if (isEdit) nameInput.value = identity.item.name;

  const categorySelect = document.createElement("select");
  categorySelect.className = "form-input";
  for (const c of recipesData.categories) {
    const opt = document.createElement("option");
    opt.value = c.name;
    opt.textContent = c.name;
    categorySelect.appendChild(opt);
  }
  categorySelect.value = cat;

  const typeSelect = document.createElement("select");
  typeSelect.className = "form-input";
  for (const [value, label] of Object.entries(TYPE_TAGS)) {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = label;
    typeSelect.appendChild(opt);
  }
  if (isEdit) typeSelect.value = identity.item.type || "meal";

  const ingredientsInput = document.createElement("textarea");
  ingredientsInput.className = "form-input form-textarea";
  ingredientsInput.rows = 4;
  ingredientsInput.placeholder =
    "每行一种食材，如：\n鸡胸肉 1块(约200g)\n青椒 1个\n生抽 1勺";
  if (isEdit) {
    ingredientsInput.value = (identity.item.ingredients || []).join("\n");
  }

  const errorBox = document.createElement("div");
  errorBox.className = "form-error";
  errorBox.hidden = true;

  const content = document.createElement("div");
  content.appendChild(buildFormRow("菜品名称", nameInput));
  content.appendChild(buildFormRow("餐次", categorySelect));
  content.appendChild(buildFormRow("类型", typeSelect));
  content.appendChild(buildFormRow("食材", ingredientsInput));
  content.appendChild(errorBox);

  const footer = document.createElement("div");
  footer.className = "modal-footer";

  if (isEdit) {
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "el-btn el-btn--danger del-btn";
    delBtn.textContent = "删除菜品";
    delBtn.addEventListener("click", () => {
      openConfirmDialog(
        `确定删除「${identity.item.name}」吗？删除后无法恢复。`,
        () => deleteDish(identity.category, identity.currentName),
        "删除",
        "el-btn--danger",
        "删除菜品",
      );
    });
    footer.appendChild(delBtn);
  }

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "el-btn el-btn--ghost";
  cancelBtn.textContent = "取消";
  cancelBtn.addEventListener("click", closeDialog);
  footer.appendChild(cancelBtn);

  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "el-btn el-btn--primary";
  saveBtn.textContent = isEdit ? "保存修改" : "添加";
  saveBtn.addEventListener("click", () => {
    const name = nameInput.value.trim();
    const category = categorySelect.value;
    const ingredients = ingredientsInput.value
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    if (!name) {
      showFormError(errorBox, "请输入菜品名称");
      return;
    }
    if (!ingredients.length) {
      showFormError(errorBox, "请至少填写一种食材");
      return;
    }
    // 同餐次内重名校验（排除自身）
    const merged = getMergedSections();
    const target = merged.find((c) => c.name === category) || { items: [] };
    const duplicate = target.items.some(
      (i) =>
        i.name === name && i.name !== (isEdit ? identity.currentName : null),
    );
    if (duplicate) {
      showFormError(errorBox, `「${category}」下已存在同名菜品`);
      return;
    }

    applyDishSave(identity, {
      name,
      category,
      type: typeSelect.value,
      ingredients,
    });
    closeDialog();
  });
  footer.appendChild(saveBtn);

  openDialog(isEdit ? "修改菜品" : "添加菜品", content, footer);
}

function openEditDialog(category, name) {
  const id = resolveItemIdentity(category, name);
  const item = findItemInMerged(category, name);
  if (!item) return;
  openDishDialog(
    {
      kind: id.kind,
      category,
      currentName: name,
      originalName: id.kind === "added" ? null : id.originalName,
      item,
    },
    category,
  );
}

function openAddDialog(category) {
  openDishDialog(null, category);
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

elEditBtn.addEventListener("click", () => setEditMode(!editMode));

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

// ESC：先关闭弹窗，再关闭抽屉
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (document.querySelector(".modal-mask")) {
    closeDialog();
    return;
  }
  closeDrawer();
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
    // 弹窗打开时：关闭弹窗，不退出应用
    if (document.querySelector(".modal-mask")) {
      closeDialog();
      return;
    }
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
