# 技术栈与依赖

## 核心技术
- **HTML5 Canvas 2D**：渲染游戏世界、角色、障碍、粒子
- **原生 JavaScript（ES6+）**：无框架，无构建工具
- **CSS3**：UI 三屏样式、动画、响应式
- **Web Audio API**：合成式音效（无外部音频文件）

## 字体
- Google Fonts：
  - `Caveat`（标题手写体）
  - `Patrick Hand`（次级手写体）
  - `Inter` 或系统无衬线（UI 数字、按钮）

## 外部资源
- 无打包依赖，无 CDN JS 库
- 仅通过 Google Fonts CDN 引入字体
- 所有图形用 Canvas 程序化绘制（无图片资源）

## 目标浏览器
- Chrome / Edge / Safari / Firefox 现代版本
- 移动端 Safari iOS 14+
- 移动端 Chrome Android 10+

## 输入方式
- PC：方向键 / WASD / 鼠标点击屏幕区域移动
- 移动：触摸屏左右半屏点击 + 滑动
