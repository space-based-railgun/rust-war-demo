# 铁锈纪元·计划战争

纯静态 PVE 大战略游戏 Demo：不操控单位，只下达省份作战计划。

在线试玩：https://tiexiuzhanzhengjihuaban.traesite.cn

## 玩法

- 圈选目标省份、投入编制、确认计划，时间流动后自动推演
- 陆、海、空编制独立，受港口 / 机场与航程限制
- 四国可选，各有独立科技树与国策，其余三国由 AI 控制
- 支持存档、战役结算与重开，适配桌面与手机横屏

## 运行

直接打开 `index.html`，或启动任意静态服务器：

```bash
npx serve .
```

无需构建、无依赖。

## 结构

- `js/data.js`：单位、科技、建筑、国策数据
- `js/mapdata.js`：地图省份数据
- `js/engine.js`：经济、战斗、AI、存档逻辑
- `js/ui.js`：界面与交互
- `css/style.css`：样式
- `assets/`：图片与音效

## 说明

素材仅用于 Demo 演示。
