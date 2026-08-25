# 一日三餐搭配

一个基于 **Capacitor + Android** 的轻食搭配应用,帮助你轻松规划一日三餐,并自动生成食材购买清单。

## ✨ 功能特性

- 🍽️ **餐次分类**:早餐、午餐、晚餐、加餐四大餐次分类
- 🎲 **随机三餐**:一键随机搭配一日三餐,省去选择困难
- ✏️ **编辑模式**:可视化增删改菜品,支持跨餐次移动
- 🛒 **购物清单**:根据已选菜品自动汇总所有需要购买的食材
- ✅ **勾选购买**:勾选后食材移至底部并变淡,支持取消恢复
- 🌓 **自动深色模式**:完全跟随系统深浅色切换
- 📱 **原生打包**:基于 Capacitor 打包 Android APK
- 💾 **本地持久化**:已选菜品、勾选状态与自定义菜谱自动保存,重启不丢失

## 📦 项目结构

```
recipe/
├── index.html              # 应用入口页面
├── app.js                  # 应用逻辑(选择/清单/动画/主题)
├── style.css               # 全局样式(亮色/暗色/动画)
├── recipes.json            # 菜谱数据(餐次分类 + 菜品 + 食材 + 做法)
├── package.json            # npm 脚本与依赖
├── capacitor.config.json   # Capacitor 配置(webDir: www)
├── android/                # Android 原生工程(由 Capacitor 生成)
├── www/                    # Web 资源(构建产物,由 npm run copy:web 生成)
└── docs/                   # 开发文档
```

## 🚀 快速开始

### 环境要求

- [Node.js](https://nodejs.org/) ≥ 18
- [Android Studio](https://developer.android.com/studio)(打包 APK 需要)
- JDK 17

### 本地开发

```bash
# 安装依赖
npm install

# 本地预览(浏览器打开 index.html 即可)
open index.html
```

### 构建 Web 资源

```bash
npm run copy:web    # 复制 index.html / app.js / style.css / recipes.json 到 www/
```

### 同步到 Android

```bash
npm run sync        # copy:web + cap sync android + 修复 Java 版本
```

### 打包 APK

```bash
npm run apk         # 同步 + Gradle 构建 + 复制 APK 到项目根目录
```

打包完成后,APK 位于项目根目录 `recipe-app-debug.apk`,可直接安装到 Android 手机。

## 📖 使用说明

1. **选择菜品**:在餐次卡片中点击菜品按钮即选中,再次点击取消
2. **随机搭配**:点击「随机三餐」自动为每个餐次随机挑选一道菜
3. **查看清单**:点击「购物清单」打开抽屉,查看所有需要购买的食材
4. **勾选购买**:勾选食材后该项变淡并移至底部;取消勾选则恢复原位
5. **编辑菜谱**:点击「编辑」进入编辑模式,点击菜品可修改或删除,点击「＋ 添加菜品」新增菜品
6. **清空已选**:点击「清空已选」一键重置所有选择与勾选状态

## 🛠️ 技术实现

| 技术                                  | 用途                        |
| ------------------------------------- | --------------------------- |
| HTML / CSS / JavaScript               | 应用本体(纯静态,无框架)     |
| [Capacitor](https://capacitorjs.com/) | Web 应用打包为原生 Android  |
| FLIP 动画                             | 食材勾选/移动的平滑过渡动画 |
| CSS 变量                              | 亮色/暗色主题切换           |
| localStorage                          | 本地持久化状态              |

## 📄 文档

- [开发指南](docs/DEVELOPMENT.md) — 项目架构、核心逻辑、动画实现、扩展指南
- [数据格式说明](docs/DATA_FORMAT.md) — recipes.json 菜谱数据格式详细说明

## 🧾 许可证

私有项目,仅供个人使用。
