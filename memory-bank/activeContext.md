# 当前断点

## 状态
MVP 完成，已通过本地预览（http://localhost:8000）打开无报错。
本地服务器进程 ID: 126444（python -m http.server 8000）

## 项目文件结构
```
网页小游戏2/
├── AGENTS.md
├── memory-bank/
│   ├── brief.md
│   ├── techContext.md
│   ├── architecture.md
│   ├── progress.md
│   └── activeContext.md
├── index.html
├── css/style.css
└── js/
    ├── main.js     # 屏幕编排 + 输入 + 高分
    ├── engine.js   # 游戏循环 + 实体 + 碰撞 + 渲染
    └── audio.js    # Web Audio 合成音效
```

## 操作要点
- 重启预览：`python -m http.server 8000`（在项目根目录）
- 浏览器打开 http://localhost:8000
- 移动端测试：手机浏览器访问电脑局域网 IP:8000

## 关键约定
- localStorage key: `forest_runner_highscore`
- 状态机: IDLE → PLAYING ⇄ PAUSED → OVER → IDLE
- 调色板见 architecture.md
- 难度: 速度 240→720 px/s，每 10 秒 +30

## 下一步可能
- 真机测试后根据手感调整：障碍生成节奏 / 玩家移动速度 / 碰撞半径
- 若想加 BGM：在 audio.js 加一个循环 oscillator + lowpass 即可
- 若想加皮肤：在 player 对象加 skin 字段，_drawPlayer 里分支
