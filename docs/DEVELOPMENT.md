# 开发指南

## 项目架构

本项目是一个纯静态 Web 应用,通过 [Capacitor](https://capacitorjs.com/) 封装为 Android 原生应用。核心逻辑不依赖任何前端框架,使用原生 HTML / CSS / JavaScript 实现。

### 代码分层

```
┌─────────────────────────────────────────────┐
│                  index.html                  │  应用入口
├─────────────────────────────────────────────┤
│                   app.js                     │  应用逻辑
│  ├─ 数据加载    loadRecipes()                │
│  ├─ 渲染        renderMealSections()         │
│  ├─ 选择逻辑    toggleSelect() / randomPick()│
│  ├─ 购物清单    buildShoppingList()          │
│  ├─ FLIP 动画   renderShoppingList()         │
│  ├─ 编辑模式    loadOverlay() / getMergedSections() / applyDishSave() │
│  ├─ 弹窗        openDishDialog() / openConfirmDialog() │
│  ├─ 抽屉控制    openDrawer() / closeDrawer() │
│  └─ 主题控制    applyTheme()                 │
├─────────────────────────────────────────────┤
│                  style.css                   │  全局样式
│  ├─ CSS 变量    亮色/暗色主题                │
│  ├─ 布局        头部/餐次卡片/抽屉           │
│  └─ 动画        FLIP 过渡 / 抽屉过渡         │
├─────────────────────────────────────────────┤
│               recipes.json                   │  菜谱数据
└─────────────────────────────────────────────┘
```

## 核心模块解析

### 1. 状态管理

| 状态变量             | 类型   | 说明                                               |
| -------------------- | ------ | -------------------------------------------------- |
| `recipesData`        | Object | 从 recipes.json 加载的完整数据                     |
| `mealSections`       | Array  | 餐次分类数组（内置数据 + 自定义覆盖层合并结果）    |
| `selectedItems`      | Array  | 已选菜品 `[{ category, name, ingredients, type }]` |
| `checkedIngredients` | Set    | 已勾选购买的食材名集合                             |
| `overlay`            | Object | 自定义菜谱覆盖层 `{ adds, edits, deletes }`        |

### 2. 购物清单构建 (`buildShoppingList`)

从所有已选菜品的 `ingredients` 中收集食材,按名称聚合:

1. **汇总**:相同食材合并计数(`count`)并记录来源菜品(`recipes`)
2. **调味品识别**:通过 `CONDIMENT_KEYWORDS` 关键词判断是否为常备调味品
3. **排序规则**:
   - 未勾选的具体食材 → 未勾选的调味品 → 已勾选的具体食材 → 已勾选的调味品
   - 同级按使用频次降序

### 3. FLIP 过渡动画

食材勾选/移动使用 **FLIP 动画**(First → Invert → Play)实现平滑滑动:

```
第一步 First   : 记录每个食材行当前的位置 (getBoundingClientRect)
第二步 Invert  : 重排 DOM 后,将行瞬间 transform 回旧位置
第三步 Play    : 清除 transform,利用 CSS transition 平滑滑动到新位置
```

**关键实现** (`renderShoppingList`):

- 复用已有 DOM 行(`findShoppingRow` + `appendChild`),避免整体重建
- `requestAnimationFrame` 确保在重排完成后计算位移
- `transitionend` 事件清理动画残留样式
- `.flip-moving` 类在动画期间提升渲染层(`will-change: transform`)

### 4. 主题系统

| 模式 | 触发方式     | 实现                                   |
| ---- | ------------ | -------------------------------------- |
| 亮色 | 系统浅色模式 | `html` 无 `.dark` 类,使用默认 CSS 变量 |
| 暗色 | 系统深色模式 | `html.dark` 类,覆盖 CSS 变量           |

通过 `window.matchMedia("(prefers-color-scheme: dark)")` 监听系统主题变化,自动切换。

### 5. 编辑模式（自定义菜谱覆盖层）

纯静态站点无法在运行时写回 `recipes.json`,因此所有用户增删改以**覆盖层**形式保存在 `localStorage`（key:`recipe.recipes.overlay.v1`）:

```json
{
  "adds":    { "早餐": [{ "name": "...", "type": "meal", "ingredients": [...] }] },
  "edits":   { "午餐": { "西红柿炒鸡蛋": { "name": "西红柿炒鸡蛋（新）", ... } } },
  "deletes": { "晚餐": ["大白菜炖豆腐"] }
}
```

**合并流程** (`getMergedSections`):对每个餐次,先剔除 `deletes` 中的内置菜,再以 `edits`（键为内置原名）替换修改项,最后追加 `adds` 中的新增菜。

**身份定位** (`resolveItemIdentity`):按 `{ kind: "base" | "edited" | "added" }` 区分内置菜、已修改内置菜与自新增菜——内置菜以原始名称记录删除/修改,自新增菜直接操作 `adds` 数组;跨餐次移动时,原餐次记入删除、新餐次记入新增。

**入口**:头部「编辑」按钮切换编辑模式;点击菜品进入修改/删除表单,卡片底部「＋ 添加菜品」新增。表单仅编辑**名称 / 餐次 / 类型 / 食材**;修改已有菜品时,原有的做法与小贴士保持不变,新增菜品不包含这两项。

## 构建流程

### 本地运行

```bash
npm install
open index.html
```

### 原理说明

| 命令               | 作用                                                |
| ------------------ | --------------------------------------------------- |
| `npm run copy:web` | 将根目录静态文件复制到 `www/`(Capacitor webDir)     |
| `npm run sync`     | 同步 Web 资源到 Android 工程 + 修复 Java 版本兼容   |
| `npm run apk`      | 完整打包流程 → 生成 `recipe-app-debug.apk`          |
| `npm run fix:java` | 将 Gradle 配置中的 JavaVersion.VERSION_21 修正为 17 |

### 打包流程

```mermaid
graph LR
    A[根目录静态文件] -->|copy:web| B[www 目录]
    B -->|cap sync android| C[android/app/src/main/assets/public]
    C -->|gradlew assembleDebug| D[app-debug.apk]
    D -->|cp| E[recipe-app-debug.apk]
```

## 扩展指南

### 添加新菜品

**方式一（内置数据，随应用发布）**:编辑 `recipes.json`,在对应餐次的 `items` 数组中添加:

```json
{
  "name": "菜品名称",
  "type": "meal",
  "ingredients": ["食材1", "食材2"],
  "method": ["步骤1", "步骤2"],
  "tips": "小贴士"
}
```

**方式二（应用内编辑，仅本机生效）**:点击「编辑」进入编辑模式,通过「＋ 添加菜品」表单新增。该方式写入 localStorage 覆盖层,不会修改 `recipes.json`,也不会随 APK 分发到其他设备。

`type` 可选值:`meal`(正餐)、`main`(主菜)、`staple`(主食)、`soup`(汤品)、`snack`(加餐)

### 添加新的餐次分类

1. 在 `recipes.json` 的 `categories` 中添加新分类
2. 在 `app.js` 的 `RANDOM_RULES` 中添加对应的随机规则(如果需要)

### 调味品关键词维护

常备调味品在 `app.js` 的 `CONDIMENT_KEYWORDS` 数组中维护,命中关键词的食材在购物清单中会靠后显示。新增调味品时添加到该数组即可。

## 注意事项

- **Android 打包**需要 JDK 17,脚本已自动处理 Java 版本切换
- **`www/` 目录是构建产物**,修改源码后需执行 `npm run copy:web` 同步
- **深色模式完全跟随系统**,不支持手动切换
- 购物清单的 FLIP 动画依赖 `transform` 过渡,确保 WebView 支持 CSS transform
