# 架构与重要决策

## 文件结构
```
网页小游戏2/
├── AGENTS.md                  # Memory Bank 协议
├── memory-bank/               # 项目记忆库
├── index.html                 # 入口，含三屏 DOM
├── css/
│   └── style.css              # 全部样式
└── js/
    ├── main.js                # 入口、屏幕编排、事件绑定
    ├── engine.js              # 游戏循环、实体、碰撞、渲染
    └── audio.js               # Web Audio 合成音效
```

## 三屏架构
1. **StartScreen**：标题、副标题、开始按钮、最高分显示、玩法说明
2. **GameScreen**：Canvas + 顶部 HUD（分数、生命、距离）
3. **OverScreen**：本局成绩、最高分、是否破纪录、重玩按钮、回首页按钮

通过 `data-screen` 属性 + CSS 切换，单页应用式无刷新。

## 游戏循环
- `requestAnimationFrame` 驱动
- 状态机：`IDLE → PLAYING → OVER`
- 固定逻辑步长 + 渲染插值（防止高频屏速度过快）

## 实体系统
- `Player`：固定 Y，可左右移动，碰撞盒略小于绘制尺寸（手感友好）
- `Obstacle`：树桩 / 石头 / 倒木，随机生成，从顶部向下滚动
- `Collectible`：金币（+10）/ 水晶（+50）/ 爱心（+1 命，最多 3）
- `Particle`：收集爆裂、受伤碎屑、奔跑脚下扬尘

## 难度曲线
- 初始速度 240 px/s，每 10 秒 +24 px/s，封顶 720 px/s
- 障碍生成间隔随速度反比缩短，最小 0.6s
- 收集物概率随分数缓慢降低（增加紧张感）

## 颜色系统（手绘森林）
```
--paper:        #F4E8D0   /* 纸质底 */
--paper-deep:   #E8D5B0   /* 深纸色 */
--ink:          #3A2E1F   /* 墨棕，文字 */
--forest:       #5C7A5A   /* 林绿 */
--forest-deep:  #3A4F39   /* 深林绿 */
--moss:         #8FA86A   /* 苔藓绿 */
--terracotta:   #D4825C   /* 陶土橙 */
--gold:         #E5B25D   /* 暖金 */
--berry:        #A8453F   /* 浆果红 */
--cream:        #FBF3E0   /* 奶油 */
```

## 重要决策
- **不使用图片资源**：所有图形 Canvas 程序化绘制，零加载、易调色
- **音效用 Web Audio 合成**：无外部音频文件，零加载
- **localStorage 存最高分**：key 为 `forest_runner_highscore`
- **Canvas 自适应**：根据窗口尺寸动态调整逻辑分辨率，移动端竖屏友好
- **触屏双控**：左半屏左移、右半屏右移；同时支持滑动持续移动
