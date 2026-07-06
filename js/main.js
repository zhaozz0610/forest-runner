// main.js
// 入口：屏幕编排 / 输入 / 高分 / 资源协调。

const HS_KEY = 'forest_runner_highscore';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

class App {
  constructor() {
    this.audio = new AudioSystem();
    this.game = null;
    this.highscore = this._loadHighscore();

    // Elements
    this.screens = {};
    for (const el of $$('[data-screen]')) this.screens[el.dataset.screen] = el;
    this.canvas = $('[data-canvas]');
    this.scoreEl = $('[data-score]');
    this.distanceEl = $('[data-distance]');
    this.livesEl = $('[data-lives]');
    this.highscoreEl = $('[data-highscore]');
    this.finalScoreEl = $('[data-final-score]');
    this.finalHighEl = $('[data-final-high]');
    this.newRecordEl = $('[data-new-record]');
    this.pauseOverlay = $('[data-pause-overlay]');
    this.touchHint = $('[data-touch-hint]');
    this.soundIcon = $('[data-sound-icon]');
    this.gameScreen = this.screens.game;

    this._lastLives = 3;
    this._touchHeld = { left: false, right: false };

    this._init();
  }

  _init() {
    this._renderHighscore();
    this._setupGame();
    this._bindActions();
    this._bindKeyboard();
    this._bindTouch();
    this._bindResize();
    this._detectTouch();
  }

  /* ---------------- highscore ---------------- */

  _loadHighscore() {
    try {
      const v = parseInt(localStorage.getItem(HS_KEY) || '0', 10);
      return Number.isFinite(v) ? v : 0;
    } catch {
      return 0;
    }
  }

  _saveHighscore(v) {
    try { localStorage.setItem(HS_KEY, String(v)); } catch {}
  }

  _renderHighscore() {
    if (this.highscoreEl) this.highscoreEl.textContent = this.highscore;
  }

  /* ---------------- game setup ---------------- */

  _setupGame() {
    this.game = new Game(this.canvas, this.audio, {
      onUpdate: (s) => this._onUpdate(s),
      onGameOver: (score, dist) => this._onGameOver(score, dist),
    });
  }

  /* ---------------- screen switching ---------------- */

  showScreen(name) {
    for (const [key, el] of Object.entries(this.screens)) {
      if (key === name) el.setAttribute('data-active', 'true');
      else el.removeAttribute('data-active');
    }
  }

  /* ---------------- actions ---------------- */

  _bindActions() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      console.log('[Forest Runner] action:', action);
      try {
        this.audio.unlock();
        this.audio.resume();
        this.audio.click();
        this._dispatch(action);
      } catch (err) {
        console.error('[Forest Runner] action failed:', action, err);
      }
    });
  }

  _dispatch(action) {
    switch (action) {
      case 'start':
        this.audio.start();
        this.showScreen('game');
        this.game.start();
        break;
      case 'restart':
        this.showScreen('game');
        this.game.start();
        break;
      case 'home':
        this.game.stop();
        this.showScreen('start');
        this._renderHighscore();
        break;
      case 'pause':
        this.game.pause();
        this.pauseOverlay.hidden = false;
        break;
      case 'resume':
        this.pauseOverlay.hidden = true;
        this.game.resume();
        break;
      case 'quit':
        this.pauseOverlay.hidden = true;
        this.game.stop();
        this.showScreen('start');
        this._renderHighscore();
        break;
      case 'toggle-sound': {
        const muted = this.audio.toggle();
        const toggle = document.querySelector('[data-action="toggle-sound"]');
        if (toggle) toggle.setAttribute('data-muted', String(muted));
        break;
      }
    }
  }

  /* ---------------- keyboard ---------------- */

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      // Unlock audio on first interaction
      this.audio.unlock();
      this.audio.resume();

      switch (e.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          this.game.setMove('left', true);
          e.preventDefault();
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          this.game.setMove('right', true);
          e.preventDefault();
          break;
        case ' ':
        case 'p':
        case 'P':
          e.preventDefault();
          if (this.game.state === GameState.PLAYING) this._dispatch('pause');
          else if (this.game.state === GameState.PAUSED) this._dispatch('resume');
          break;
        case 'Enter':
          if (this.game.state === GameState.IDLE) this._dispatch('start');
          else if (this.game.state === GameState.OVER) this._dispatch('restart');
          break;
      }
    });
    window.addEventListener('keyup', (e) => {
      switch (e.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          this.game.setMove('left', false);
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          this.game.setMove('right', false);
          break;
      }
    });
  }

  /* ---------------- touch ---------------- */

  _detectTouch() {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (isTouch) this.gameScreen.setAttribute('data-show-touch', 'true');
  }

  _bindTouch() {
    const canvas = this.canvas;
    let leftId = null, rightId = null;

    const handleStart = (e) => {
      this.audio.unlock();
      this.audio.resume();
      for (const t of e.changedTouches) {
        const isLeft = t.clientX < window.innerWidth / 2;
        if (isLeft && leftId === null) {
          leftId = t.identifier;
          this.game.setMove('left', true);
        } else if (!isLeft && rightId === null) {
          rightId = t.identifier;
          this.game.setMove('right', true);
        }
      }
      e.preventDefault();
    };

    const handleEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === leftId) {
          leftId = null;
          this.game.setMove('left', false);
        } else if (t.identifier === rightId) {
          rightId = null;
          this.game.setMove('right', false);
        }
      }
      e.preventDefault();
    };

    canvas.addEventListener('touchstart', handleStart, { passive: false });
    canvas.addEventListener('touchend', handleEnd, { passive: false });
    canvas.addEventListener('touchcancel', handleEnd, { passive: false });

    // Mouse fallback: hold-to-move
    let mouseDown = false;
    canvas.addEventListener('mousedown', (e) => {
      if (this.game.state !== GameState.PLAYING) return;
      this.audio.unlock();
      mouseDown = true;
      const isLeft = e.clientX < window.innerWidth / 2;
      this.game.setMove(isLeft ? 'left' : 'right', true);
    });
    window.addEventListener('mouseup', () => {
      if (!mouseDown) return;
      mouseDown = false;
      this.game.setMove('left', false);
      this.game.setMove('right', false);
    });
  }

  /* ---------------- resize ---------------- */

  _bindResize() {
    let to = null;
    const onResize = () => {
      clearTimeout(to);
      to = setTimeout(() => {
        this.game.resize();
      }, 100);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
  }

  /* ---------------- HUD updates ---------------- */

  _onUpdate(s) {
    if (this.scoreEl) this.scoreEl.textContent = s.score;
    if (this.distanceEl) this.distanceEl.textContent = s.distance;
    if (s.lives !== this._lastLives) {
      this._lastLives = s.lives;
      this._renderLives(s.lives, s.maxLives);
    }
  }

  _renderLives(lives, max) {
    if (!this.livesEl) return;
    const hearts = $$('.hud__heart', this.livesEl);
    hearts.forEach((h, i) => {
      if (i < lives) h.removeAttribute('data-lost');
      else h.setAttribute('data-lost', 'true');
    });
  }

  _onGameOver(score, dist) {
    const isNew = score > this.highscore;
    if (isNew) {
      this.highscore = score;
      this._saveHighscore(score);
      this._renderHighscore();
    }
    if (this.finalScoreEl) this.finalScoreEl.textContent = score;
    if (this.finalHighEl) this.finalHighEl.textContent = this.highscore;
    if (this.newRecordEl) this.newRecordEl.hidden = !isNew;

    // Delay screen switch so the player sees the final frame briefly
    setTimeout(() => {
      this.showScreen('over');
    }, 650);
  }
}

// Boot — module 脚本默认 defer，DOMContentLoaded 可能已触发
function boot() {
  try {
    new App();
    console.log('[Forest Runner] App started');
  } catch (err) {
    console.error('[Forest Runner] Boot failed:', err);
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
