// engine.js
// 俯视角无尽跑酷核心：循环 / 实体 / 碰撞 / 渲染。

const GameState = {
  IDLE: 'idle',
  PLAYING: 'playing',
  PAUSED: 'paused',
  OVER: 'over',
};

const C = {
  paper: '#F4E8D0',
  paperDeep: '#E8D5B0',
  paperDark: '#D9C29A',
  ink: '#3A2E1F',
  inkSoft: '#5C4A35',
  forest: '#5C7A5A',
  forestDeep: '#3A4F39',
  moss: '#8FA86A',
  mossDeep: '#6F8A50',
  terracotta: '#D4825C',
  terracottaD: '#B6643E',
  gold: '#E5B25D',
  goldD: '#C9923A',
  berry: '#A8453F',
  berryD: '#822F2A',
  cream: '#FBF3E0',
  shadow: 'rgba(58, 46, 31, 0.22)',
};

const rand = (a, b) => a + Math.random() * (b - a);
const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const OBS_TYPES = ['stump', 'rock', 'log'];
const COLLECT_TYPES = ['coin', 'coin', 'coin', 'crystal', 'heart']; // weighted

class Game {
  constructor(canvas, audio, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.audio = audio;
    this.callbacks = callbacks;

    this.state = GameState.IDLE;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.W = 0;
    this.H = 0;

    this.player = null;
    this.obstacles = [];
    this.collectibles = [];
    this.particles = [];
    this.decorations = [];

    this.scrollY = 0;
    this.speed = 240;
    this.elapsed = 0;
    this.spawnTimer = 0;
    this.spawnInterval = 1.4;
    this.collectTimer = 1.0;
    this.decorationTimer = 0;

    this.score = 0;
    this.distance = 0;
    this.lives = 3;
    this.maxLives = 3;
    this.invul = 0;
    this.bonus = 0;

    this.shakeT = 0;
    this.shakeMag = 0;
    this.flashT = 0;

    this.input = { left: false, right: false };

    this._raf = 0;
    this._lastTime = 0;
    this._laneCount = 5;
  }

  /* ---------------- public API ---------------- */

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.W = Math.max(1, rect.width);
    this.H = Math.max(1, rect.height);
    this.canvas.width = Math.floor(this.W * this.dpr);
    this.canvas.height = Math.floor(this.H * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.player) {
      this.player.y = this.H * 0.78;
      this.player.x = clamp(this.player.x, this.player.r, this.W - this.player.r);
    }
  }

  start() {
    this.resize();
    const r = Math.max(18, Math.min(26, this.W * 0.04));
    this.player = {
      x: this.W / 2,
      y: this.H * 0.78,
      r,
      vx: 0,
      bob: 0,
      facing: 0,
      blink: 0,
    };
    this.obstacles = [];
    this.collectibles = [];
    this.particles = [];
    this.decorations = [];
    this.scrollY = 0;
    this.speed = 240;
    this.elapsed = 0;
    this.spawnTimer = 0;
    this.spawnInterval = 1.4;
    this.collectTimer = 1.0;
    this.decorationTimer = 0;
    this.score = 0;
    this.distance = 0;
    this.lives = this.maxLives;
    this.invul = 0;
    this.bonus = 0;
    this.shakeT = 0;
    this.flashT = 0;
    this.state = GameState.PLAYING;
    this._lastTime = performance.now();
    cancelAnimationFrame(this._raf);
    this._raf = requestAnimationFrame(this._loop);
    this._emit();
    // seed some background decorations
    for (let i = 0; i < 14; i++) this._spawnDecoration(rand(-this.H, this.H));
  }

  pause() {
    if (this.state !== GameState.PLAYING) return;
    this.state = GameState.PAUSED;
    cancelAnimationFrame(this._raf);
  }

  resume() {
    if (this.state !== GameState.PAUSED) return;
    this.state = GameState.PLAYING;
    this._lastTime = performance.now();
    this._raf = requestAnimationFrame(this._loop);
  }

  stop() {
    cancelAnimationFrame(this._raf);
    this.state = GameState.OVER;
  }

  setMove(dir, down) {
    if (dir === 'left') this.input.left = down;
    if (dir === 'right') this.input.right = down;
  }

  /* ---------------- main loop ---------------- */

  _loop = (now) => {
    if (this.state !== GameState.PLAYING) return;
    let dt = (now - this._lastTime) / 1000;
    this._lastTime = now;
    if (dt > 0.05) dt = 0.05; // clamp to avoid huge jumps after tab switch
    this._update(dt);
    this._render();
    this._raf = requestAnimationFrame(this._loop);
  };

  /* ---------------- update ---------------- */

  _update(dt) {
    this.elapsed += dt;
    this.speed = Math.min(720, 240 + Math.floor(this.elapsed / 10) * 30);
    this.spawnInterval = Math.max(0.55, 1.4 - (this.speed - 240) / 600);

    // Player
    const p = this.player;
    const moveSpeed = Math.max(280, this.W * 0.9);
    let target = 0;
    if (this.input.left) target -= moveSpeed;
    if (this.input.right) target += moveSpeed;
    p.vx = target;
    p.x = clamp(p.x + p.vx * dt, p.r, this.W - p.r);
    p.bob += dt * 14;
    p.facing += (target * 0.00018 - p.facing) * 0.18;
    p.blink -= dt;
    if (p.blink < -2.5) p.blink = rand(0.06, 0.16);

    // Scroll world
    const dy = this.speed * dt;
    this.scrollY += dy;
    this.distance += dy / 28;

    // Spawn obstacles
    this.spawnTimer += dt;
    if (this.spawnTimer >= this.spawnInterval) {
      this.spawnTimer = 0;
      this._spawnObstacleRow();
    }

    // Spawn collectibles
    this.collectTimer += dt;
    if (this.collectTimer >= 1.0) {
      this.collectTimer = 0;
      if (Math.random() < 0.85) this._spawnCollectible();
    }

    // Decorations
    this.decorationTimer += dt;
    if (this.decorationTimer >= 0.18) {
      this.decorationTimer = 0;
      this._spawnDecoration();
    }

    // Update entities
    for (const o of this.obstacles) o.y += this.speed * dt;
    for (const c of this.collectibles) {
      c.y += this.speed * dt;
      c.t += dt;
    }
    for (const d of this.decorations) d.y += this.speed * dt;
    for (const pa of this.particles) {
      pa.x += pa.vx * dt;
      pa.y += pa.vy * dt + this.speed * dt * (pa.scroll ? 0.4 : 0);
      pa.vy += pa.g * dt;
      pa.life -= dt;
      pa.r *= 0.96;
      pa.rot = (pa.rot || 0) + (pa.spin || 0) * dt;
    }

    // Cull
    this.obstacles = this.obstacles.filter((o) => o.y < this.H + 80);
    this.collectibles = this.collectibles.filter((c) => c.y < this.H + 80 && !c.dead);
    this.decorations = this.decorations.filter((d) => d.y < this.H + 40);
    this.particles = this.particles.filter((pa) => pa.life > 0);

    // Invulnerability
    if (this.invul > 0) this.invul -= dt;

    // Collisions
    const pr = p.r * 0.66;
    if (this.invul <= 0) {
      for (const o of this.obstacles) {
        const dx = p.x - o.x;
        const dyy = p.y - o.y;
        const rr = (pr + o.r * 0.78);
        if (dx * dx + dyy * dyy < rr * rr) {
          this._hit(o);
          break;
        }
      }
    }
    for (const c of this.collectibles) {
      const dx = p.x - c.x;
      const dyy = p.y - c.y;
      const rr = pr + c.r + 6;
      if (dx * dx + dyy * dyy < rr * rr) {
        c.dead = true;
        this._collect(c);
      }
    }

    // Foot dust
    if (Math.random() < 0.5) {
      this.particles.push({
        x: p.x + rand(-8, 8),
        y: p.y + 14,
        vx: rand(-25, 25),
        vy: rand(-30, -10),
        g: 60,
        life: 0.45,
        r: rand(2, 4),
        color: C.paperDark,
        scroll: true,
      });
    }

    // Score
    this.score = Math.floor(this.distance) + this.bonus;

    // Effects timers
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.flashT > 0) this.flashT -= dt;

    this._emit();
  }

  /* ---------------- spawn ---------------- */

  _laneX(lane) {
    const laneW = this.W / this._laneCount;
    return laneW * (lane + 0.5);
  }

  _spawnObstacleRow() {
    // 占用 1-2 个车道，永远至少留 2 条空车道
    const laneCount = this._laneCount;
    const used = new Set();
    const blockCount = Math.random() < 0.25 ? 2 : 1;
    while (used.size < blockCount) {
      used.add(Math.floor(Math.random() * laneCount));
    }
    for (const lane of used) {
      const type = choice(OBS_TYPES);
      const r = type === 'log' ? 26 : 22;
      this.obstacles.push({
        x: this._laneX(lane) + rand(-6, 6),
        y: -40,
        r,
        type,
        rot: rand(-0.25, 0.25),
        seed: Math.random() * 100,
      });
    }
    // Sometimes spawn a collectible in a free lane next to obstacles
    if (Math.random() < 0.5) {
      const free = [];
      for (let i = 0; i < laneCount; i++) if (!used.has(i)) free.push(i);
      if (free.length) {
        const lane = choice(free);
        const type = Math.random() < 0.18 ? 'crystal' : 'coin';
        this.collectibles.push({
          x: this._laneX(lane),
          y: -20,
          r: 14,
          type,
          t: 0,
          rot: 0,
        });
      }
    }
  }

  _spawnCollectible() {
    const lane = Math.floor(Math.random() * this._laneCount);
    const type = choice(COLLECT_TYPES);
    // Don't spawn hearts if at max lives
    if (type === 'heart' && this.lives >= this.maxLives) {
      this.collectibles.push({
        x: this._laneX(lane),
        y: -20,
        r: 14,
        type: 'coin',
        t: 0,
        rot: 0,
      });
      return;
    }
    this.collectibles.push({
      x: this._laneX(lane),
      y: -20,
      r: type === 'crystal' ? 16 : 14,
      type,
      t: 0,
      rot: 0,
    });
  }

  _spawnDecoration(yOverride = null) {
    const types = ['grass', 'grass', 'grass', 'mushroom', 'flower', 'pebble'];
    this.decorations.push({
      x: rand(10, this.W - 10),
      y: yOverride === null ? -20 : yOverride,
      type: choice(types),
      size: rand(0.7, 1.3),
      rot: rand(-0.4, 0.4),
      hue: rand(-10, 10),
    });
  }

  /* ---------------- events ---------------- */

  _hit(o) {
    this.lives -= 1;
    this.invul = 1.4;
    this.shakeT = 0.32;
    this.shakeMag = 10;
    this.flashT = 0.18;
    this.audio.hurt();
    // Shard particles
    for (let i = 0; i < 14; i++) {
      this.particles.push({
        x: this.player.x + rand(-6, 6),
        y: this.player.y + rand(-6, 6),
        vx: rand(-180, 180),
        vy: rand(-180, 60),
        g: 280,
        life: rand(0.4, 0.7),
        r: rand(2, 5),
        color: i % 2 ? C.berry : C.terracotta,
        rot: 0,
        spin: rand(-8, 8),
        scroll: false,
      });
    }
    this._emit();
    if (this.lives <= 0) this._gameOver();
  }

  _collect(c) {
    if (c.type === 'coin') {
      this.bonus += 10;
      this.audio.coin();
      this._burst(c.x, c.y, C.gold, 10);
    } else if (c.type === 'crystal') {
      this.bonus += 50;
      this.audio.crystal();
      this._burst(c.x, c.y, C.gold, 18);
      this._burst(c.x, c.y, C.terracotta, 8);
    } else if (c.type === 'heart') {
      if (this.lives < this.maxLives) this.lives += 1;
      this.audio.heart();
      this._burst(c.x, c.y, C.berry, 14);
    }
    this._emit();
  }

  _burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2);
      const sp = rand(80, 220);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        g: 220,
        life: rand(0.4, 0.8),
        r: rand(2, 5),
        color,
        rot: 0,
        spin: rand(-10, 10),
        scroll: false,
      });
    }
  }

  _gameOver() {
    this.stop();
    this.audio.gameover();
    if (this.callbacks.onGameOver) this.callbacks.onGameOver(this.score, this.distance);
  }

  _emit() {
    if (this.callbacks.onUpdate) {
      this.callbacks.onUpdate({
        score: this.score,
        distance: Math.floor(this.distance),
        lives: this.lives,
        maxLives: this.maxLives,
        speed: this.speed,
      });
    }
  }

  /* ---------------- render ---------------- */

  _render() {
    const ctx = this.ctx;
    ctx.save();
    // Screen shake
    if (this.shakeT > 0) {
      const m = this.shakeMag * (this.shakeT / 0.32);
      ctx.translate(rand(-m, m), rand(-m, m));
    }

    // Background
    this._drawBackground();

    // Decorations (back layer)
    for (const d of this.decorations) this._drawDecoration(d);

    // Collectibles
    for (const c of this.collectibles) this._drawCollectible(c);

    // Obstacles
    for (const o of this.obstacles) this._drawObstacle(o);

    // Particles (back of player)
    for (const pa of this.particles) this._drawParticle(pa);

    // Player
    this._drawPlayer();

    // Damage flash
    if (this.flashT > 0) {
      ctx.fillStyle = `rgba(168, 69, 63, ${0.35 * (this.flashT / 0.18)})`;
      ctx.fillRect(0, 0, this.W, this.H);
    }

    ctx.restore();
  }

  _drawBackground() {
    const ctx = this.ctx;
    // Base paper
    ctx.fillStyle = C.paperDeep;
    ctx.fillRect(0, 0, this.W, this.H);

    // Vertical fade: top a bit darker (forest depth), bottom lighter (sunlit)
    const grad = ctx.createLinearGradient(0, 0, 0, this.H);
    grad.addColorStop(0, 'rgba(58, 79, 57, 0.18)');
    grad.addColorStop(0.5, 'rgba(244, 232, 208, 0)');
    grad.addColorStop(1, 'rgba(229, 178, 93, 0.10)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.W, this.H);

    // Scrolling dot grid (forest floor speckle)
    const spacing = 28;
    const offsetY = this.scrollY % spacing;
    ctx.fillStyle = 'rgba(58, 46, 31, 0.08)';
    for (let y = -spacing + offsetY; y < this.H + spacing; y += spacing) {
      for (let x = (Math.floor(this.scrollY / spacing) % 2) * (spacing / 2); x < this.W; x += spacing) {
        ctx.beginPath();
        ctx.arc(x + ((y / spacing) % 2) * 6, y, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Soft vignette top + bottom
    const vg = ctx.createLinearGradient(0, 0, 0, this.H);
    vg.addColorStop(0, 'rgba(58, 46, 31, 0.18)');
    vg.addColorStop(0.18, 'rgba(58, 46, 31, 0)');
    vg.addColorStop(0.82, 'rgba(58, 46, 31, 0)');
    vg.addColorStop(1, 'rgba(58, 46, 31, 0.20)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, this.W, this.H);
  }

  _drawDecoration(d) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);
    ctx.scale(d.size, d.size);

    if (d.type === 'grass') {
      ctx.strokeStyle = C.mossDeep;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 4, 4);
        ctx.quadraticCurveTo(i * 4 + 2, -4, i * 5 + 2, -10);
        ctx.stroke();
      }
    } else if (d.type === 'mushroom') {
      // stem
      ctx.fillStyle = C.cream;
      ctx.beginPath();
      ctx.moveTo(-3, 6);
      ctx.lineTo(-2, -2);
      ctx.lineTo(2, -2);
      ctx.lineTo(3, 6);
      ctx.closePath();
      ctx.fill();
      // cap
      ctx.fillStyle = C.berry;
      ctx.beginPath();
      ctx.ellipse(0, -4, 7, 5, 0, Math.PI, 0);
      ctx.fill();
      // dots
      ctx.fillStyle = C.cream;
      ctx.beginPath(); ctx.arc(-3, -5, 1.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(2, -6, 1, 0, Math.PI * 2); ctx.fill();
    } else if (d.type === 'flower') {
      ctx.fillStyle = C.gold;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 4, Math.sin(a) * 4 - 2, 2.4, 3.2, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = C.terracottaD;
      ctx.beginPath();
      ctx.arc(0, -2, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.type === 'pebble') {
      ctx.fillStyle = 'rgba(58, 46, 31, 0.20)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawObstacle(o) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(o.x, o.y);

    // Shadow
    ctx.save();
    ctx.translate(3, 5);
    ctx.fillStyle = 'rgba(58, 46, 31, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 0, o.r * 1.05, o.r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.rotate(o.rot);

    if (o.type === 'stump') {
      // Stump: brown circle with rings
      ctx.fillStyle = C.terracottaD;
      ctx.beginPath();
      ctx.arc(0, 0, o.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8B5A3C';
      ctx.beginPath();
      ctx.arc(0, 0, o.r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.terracottaD;
      ctx.beginPath();
      ctx.arc(0, 0, o.r * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6F4530';
      ctx.beginPath();
      ctx.arc(0, 0, o.r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      // sprout
      ctx.strokeStyle = C.mossDeep;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -o.r);
      ctx.lineTo(0, -o.r - 6);
      ctx.stroke();
      ctx.fillStyle = C.moss;
      ctx.beginPath();
      ctx.ellipse(-3, -o.r - 5, 3, 2, -0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(3, -o.r - 7, 3, 2, 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (o.type === 'rock') {
      // Rock: gray polygon
      ctx.fillStyle = '#8B8479';
      ctx.beginPath();
      const n = 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rr = o.r * (0.85 + Math.sin(o.seed + i * 1.7) * 0.18);
        const x = Math.cos(a) * rr;
        const y = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      // highlight
      ctx.fillStyle = 'rgba(251, 243, 224, 0.32)';
      ctx.beginPath();
      ctx.ellipse(-o.r * 0.3, -o.r * 0.4, o.r * 0.35, o.r * 0.18, -0.5, 0, Math.PI * 2);
      ctx.fill();
      // moss patch
      ctx.fillStyle = C.moss;
      ctx.beginPath();
      ctx.ellipse(o.r * 0.2, o.r * 0.3, o.r * 0.32, o.r * 0.16, 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (o.type === 'log') {
      // Log: horizontal cylinder
      ctx.fillStyle = '#8B5A3C';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-o.r * 1.2, -o.r * 0.55, o.r * 2.4, o.r * 1.1, o.r * 0.55)
                    : ctx.rect(-o.r * 1.2, -o.r * 0.55, o.r * 2.4, o.r * 1.1);
      ctx.fill();
      // end cap
      ctx.fillStyle = C.terracottaD;
      ctx.beginPath();
      ctx.arc(-o.r * 1.2, 0, o.r * 0.55, Math.PI / 2, Math.PI * 1.5);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(o.r * 1.2, 0, o.r * 0.55, Math.PI * 1.5, Math.PI * 2.5);
      ctx.fill();
      // rings on caps
      ctx.strokeStyle = '#6F4530';
      ctx.lineWidth = 1.2;
      for (let side of [-1, 1]) {
        for (let i = 1; i <= 2; i++) {
          ctx.beginPath();
          ctx.arc(side * o.r * 1.2, 0, o.r * 0.55 * (i / 3), side < 0 ? Math.PI / 2 : -Math.PI / 2, side < 0 ? Math.PI * 1.5 : Math.PI / 2);
          ctx.stroke();
        }
      }
      // bark lines
      ctx.strokeStyle = '#6F4530';
      ctx.lineWidth = 1;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(-o.r * 0.8, i * o.r * 0.25);
        ctx.lineTo(o.r * 0.8, i * o.r * 0.25);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawCollectible(c) {
    const ctx = this.ctx;
    ctx.save();
    const bob = Math.sin(c.t * 4) * 3;
    ctx.translate(c.x, c.y + bob);
    ctx.rotate(Math.sin(c.t * 2) * 0.15);

    // Shadow on ground (doesn't bob)
    ctx.save();
    ctx.translate(0, 12 - bob);
    ctx.fillStyle = 'rgba(58, 46, 31, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 0, c.r * 0.9, c.r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (c.type === 'coin') {
      ctx.fillStyle = C.goldD;
      ctx.beginPath();
      ctx.arc(0, 0, c.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.gold;
      ctx.beginPath();
      ctx.arc(0, 0, c.r * 0.82, 0, Math.PI * 2);
      ctx.fill();
      // star
      ctx.fillStyle = C.goldD;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
        const a2 = a + Math.PI / 5;
        ctx.lineTo(Math.cos(a) * c.r * 0.45, Math.sin(a) * c.r * 0.45);
        ctx.lineTo(Math.cos(a2) * c.r * 0.2, Math.sin(a2) * c.r * 0.2);
      }
      ctx.closePath();
      ctx.fill();
      // shine
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.beginPath();
      ctx.ellipse(-c.r * 0.35, -c.r * 0.35, c.r * 0.18, c.r * 0.08, -0.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (c.type === 'crystal') {
      // Amber crystal
      ctx.fillStyle = C.goldD;
      ctx.beginPath();
      ctx.moveTo(0, -c.r);
      ctx.lineTo(c.r * 0.7, -c.r * 0.2);
      ctx.lineTo(c.r * 0.5, c.r);
      ctx.lineTo(-c.r * 0.5, c.r);
      ctx.lineTo(-c.r * 0.7, -c.r * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = C.gold;
      ctx.beginPath();
      ctx.moveTo(0, -c.r * 0.85);
      ctx.lineTo(c.r * 0.5, -c.r * 0.15);
      ctx.lineTo(0, c.r * 0.3);
      ctx.lineTo(-c.r * 0.5, -c.r * 0.15);
      ctx.closePath();
      ctx.fill();
      // shine
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.beginPath();
      ctx.moveTo(-c.r * 0.2, -c.r * 0.6);
      ctx.lineTo(-c.r * 0.05, -c.r * 0.6);
      ctx.lineTo(-c.r * 0.15, c.r * 0.2);
      ctx.lineTo(-c.r * 0.3, c.r * 0.2);
      ctx.closePath();
      ctx.fill();
    } else if (c.type === 'heart') {
      ctx.fillStyle = C.berryD;
      const r = c.r;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.35);
      ctx.bezierCurveTo(-r * 1.1, -r * 0.5, -r * 0.5, -r * 1.1, 0, -r * 0.4);
      ctx.bezierCurveTo(r * 0.5, -r * 1.1, r * 1.1, -r * 0.5, 0, r * 0.35);
      ctx.fill();
      ctx.fillStyle = C.berry;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.2);
      ctx.bezierCurveTo(-r * 0.9, -r * 0.4, -r * 0.4, -r * 0.9, 0, -r * 0.3);
      ctx.bezierCurveTo(r * 0.4, -r * 0.9, r * 0.9, -r * 0.4, 0, r * 0.2);
      ctx.fill();
      // shine
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.35, -r * 0.45, r * 0.15, r * 0.08, -0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawParticle(pa) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = clamp(pa.life / 0.5, 0, 1);
    ctx.translate(pa.x, pa.y);
    if (pa.rot) ctx.rotate(pa.rot);
    ctx.fillStyle = pa.color;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.5, pa.r), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawPlayer() {
    const ctx = this.ctx;
    const p = this.player;
    const bob = Math.sin(p.bob) * 2.4;
    const flicker = this.invul > 0 && Math.floor(this.invul * 16) % 2 === 0;

    ctx.save();
    ctx.translate(p.x, p.y + bob);

    // Shadow (no bob)
    ctx.save();
    ctx.translate(2, 16 - bob);
    ctx.fillStyle = 'rgba(58, 46, 31, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r * 0.95, p.r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.rotate(p.facing);
    if (flicker) ctx.globalAlpha = 0.45;

    const r = p.r;

    // Tail
    ctx.save();
    ctx.translate(-r * 0.7, -r * 0.15);
    ctx.rotate(-0.5 + Math.sin(p.bob * 0.5) * 0.18);
    ctx.fillStyle = C.terracotta;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.55, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.cream;
    ctx.beginPath();
    ctx.ellipse(-r * 0.4, 0, r * 0.22, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Body
    ctx.fillStyle = C.terracotta;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.2, r * 0.75, r * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();

    // Belly
    ctx.fillStyle = C.cream;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.32, r * 0.42, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = '#E89060';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.32, r * 0.6, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ears (outer)
    ctx.fillStyle = C.terracotta;
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.62);
    ctx.lineTo(-r * 0.55, -r * 1.05);
    ctx.lineTo(-r * 0.2, -r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.42, -r * 0.62);
    ctx.lineTo(r * 0.55, -r * 1.05);
    ctx.lineTo(r * 0.2, -r * 0.72);
    ctx.closePath();
    ctx.fill();
    // Ears (inner)
    ctx.fillStyle = C.berry;
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.7);
    ctx.lineTo(-r * 0.48, -r * 0.95);
    ctx.lineTo(-r * 0.3, -r * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.42, -r * 0.7);
    ctx.lineTo(r * 0.48, -r * 0.95);
    ctx.lineTo(r * 0.3, -r * 0.78);
    ctx.closePath();
    ctx.fill();

    // Snout
    ctx.fillStyle = C.cream;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.12, r * 0.28, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Nose
    ctx.fillStyle = C.ink;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.22, r * 0.1, r * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = C.ink;
    const eyeY = -r * 0.42;
    const eyeR = r * 0.09;
    if (p.blink > 0) {
      // blink: thin line
      ctx.fillRect(-r * 0.22 - eyeR, eyeY, eyeR * 2, 1.2);
      ctx.fillRect(r * 0.22 - eyeR, eyeY, eyeR * 2, 1.2);
    } else {
      ctx.beginPath();
      ctx.ellipse(-r * 0.22, eyeY, eyeR, eyeR * 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(r * 0.22, eyeY, eyeR, eyeR * 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // eye shine
      ctx.fillStyle = C.cream;
      ctx.beginPath();
      ctx.arc(-r * 0.2, eyeY - eyeR * 0.3, eyeR * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(r * 0.24, eyeY - eyeR * 0.3, eyeR * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cheek blush
    ctx.fillStyle = 'rgba(212, 130, 92, 0.4)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.35, -r * 0.18, r * 0.1, r * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(r * 0.35, -r * 0.18, r * 0.1, r * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
