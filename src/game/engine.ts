// 《麻豆社 1620s》Canvas 2.5D 等角像素引擎
// 單一滿版 canvas、60fps requestAnimationFrame、Y-sorting 深度排序。
// 地圖 10x10 等角 2:1 菱形地塊；西南側為倒風內海水岸。

import { getSprites, buildingSprite, type SpriteSet } from './sprites'

export type BuildingType = 'house' | 'publicHall' | 'granary' | 'road'

export const BUILDINGS: Record<BuildingType, { name: string; cost: number }> = {
  house: { name: '土台主屋', cost: 100 },
  publicHall: { name: '公廨', cost: 120 },
  granary: { name: '禾間', cost: 80 },
  road: { name: '土路', cost: 10 },
}

export interface HudState {
  year: number
  month: number // 1..10（遊戲機制：10 個月為一循環）
  monthProgress: number // 0..1
  deerHide: number
}

interface Building {
  type: Exclude<BuildingType, 'road'>
  gx: number
  gy: number
  state: 'building' | 'done'
  buildT: number // 施工剩餘秒數
}

interface Tree {
  kind: 'bamboo' | 'palm'
  gx: number
  gy: number
  scale: number
}

interface Floater {
  x: number
  y: number // 世界座標（格）
  text: string
  t: number
  color: string
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  t: number
  life: number
  color: string
  size: number
}

type AgentKind = 'hunter' | 'villagerA' | 'villagerB' | 'villagerC'

interface Agent {
  kind: AgentKind
  x: number
  y: number
  path: [number, number][]
  speed: number
  facing: 1 | -1
  animT: number
  moving: boolean
  waitT: number
  hidden: boolean // 進建築中
  // 行為狀態
  state: string
  stateT: number
  targetBuilding?: Building
}

const MAP = 10
const TILE_W = 80
const TILE_H = 40
const MONTH_SECONDS = 10
const BUILD_SECONDS = 3

const hash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635
  h = (h ^ (h >> 13)) * 1274126177
  return ((h ^ (h >> 16)) >>> 0) / 4294967295
}

const isWater = (gx: number, gy: number) => gx >= 8 || gy >= 8
const isSand = (gx: number, gy: number) => !isWater(gx, gy) && (gx === 7 || gy === 7)

export class Game {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private sprites: SpriteSet
  private raf = 0
  private lastT = 0
  private time = 0
  private destroyed = false

  // 視口 / 鏡頭
  private viewW = 0
  private viewH = 0
  private camX = 0
  private camY = 0
  private zoom = 0.8
  private baseZoom = 0.8

  // 世界狀態
  private buildings: Building[] = []
  private roads = new Set<string>()
  private trees: Tree[] = []
  private agents: Agent[] = []
  private dog = { x: 5.4, y: 4.6, facing: 1 as 1 | -1, animT: 0, moving: false }
  private floaters: Floater[] = []
  private particles: Particle[] = []

  private deerHide = 300
  private monthFloat = 0 // 累計月數（浮點）

  // 建造互動
  selected: BuildingType | null = null
  private preview: { gx: number; gy: number; valid: boolean } | null = null
  private highlight: { gx: number; gy: number } | null = null

  onHud: ((hud: HudState) => void) | null = null
  onToast: ((msg: string) => void) | null = null
  private lastHudKey = ''

  // 指標拖曳
  private pointer: { id: number; startX: number; startY: number; lastX: number; lastY: number; moved: boolean } | null = null

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.sprites = getSprites()
    this.initWorld()
    this.bindPointer()
  }

  // ---------- 世界初始化 ----------

  private initWorld() {
    // 開局預建土台主屋 1 棟（中央偏北）
    this.buildings.push({ type: 'house', gx: 4, gy: 3, state: 'done', buildT: 0 })
    // 初始紅土小徑（十字）
    for (const [x, y] of [[4, 4], [4, 5], [4, 6], [3, 4], [5, 4], [6, 4], [2, 4]] as const) {
      this.roads.add(`${x},${y}`)
    }
    // 外圍莿竹林與檳榔樹
    const bambooAt: [number, number][] = [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2], [0, 3], [6, 0], [7, 0], [0, 6]]
    const palmAt: [number, number][] = [[3, 0], [5, 1], [1, 5], [6, 2], [2, 6], [6, 6]]
    for (const [gx, gy] of bambooAt) this.trees.push({ kind: 'bamboo', gx, gy, scale: 0.9 + hash(gx, gy) * 0.35 })
    for (const [gx, gy] of palmAt) this.trees.push({ kind: 'palm', gx, gy, scale: 0.85 + hash(gy, gx) * 0.3 })

    // 麻達獵人 + 3 位族人
    this.agents.push(this.makeAgent('hunter', 5, 5, 1.15))
    this.agents.push(this.makeAgent('villagerA', 3, 5, 0.8))
    this.agents.push(this.makeAgent('villagerB', 6, 3, 0.85))
    this.agents.push(this.makeAgent('villagerC', 2, 3, 0.75))
    const hunter = this.agents[0]
    hunter.state = 'patrolOut'
    this.sendHunterPatrol()
    for (const a of this.agents.slice(1)) this.sendVillagerWander(a)
  }

  private makeAgent(kind: AgentKind, gx: number, gy: number, speed: number): Agent {
    return {
      kind, x: gx + 0.5, y: gy + 0.5, path: [], speed,
      facing: 1, animT: Math.random() * 4, moving: false,
      waitT: 0, hidden: false, state: 'idle', stateT: 0,
    }
  }

  // ---------- 座標 ----------

  private iso(x: number, y: number): [number, number] {
    return [(x - y) * (TILE_W / 2), (x + y) * (TILE_H / 2)]
  }

  private toScreen(wx: number, wy: number): [number, number] {
    return [wx * this.zoom + this.camX, wy * this.zoom + this.camY]
  }

  private screenToTile(sx: number, sy: number): { gx: number; gy: number } | null {
    const wx = (sx - this.camX) / this.zoom
    const wy = (sy - this.camY) / this.zoom
    const gx = Math.floor(wx / TILE_W + wy / TILE_H)
    const gy = Math.floor(wy / TILE_H - wx / TILE_W)
    if (gx < 0 || gy < 0 || gx >= MAP || gy >= MAP) return null
    return { gx, gy }
  }

  resize(w: number, h: number) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.viewW = w
    this.viewH = h
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    this.canvas.style.width = `${w}px`
    this.canvas.style.height = `${h}px`
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    // 基準縮放：地圖寬約為視口 1.45 倍（可拖曳探索），角色夠大
    this.baseZoom = Math.max(0.55, Math.min(1.1, (w * 1.45) / (MAP * TILE_W)))
    if (this.camX === 0 && this.camY === 0) {
      this.zoom = this.baseZoom
      this.centerOn(4.5, 4.2)
    }
    this.clampCamera()
  }

  private centerOn(gx: number, gy: number) {
    const [wx, wy] = this.iso(gx, gy)
    this.camX = this.viewW / 2 - wx * this.zoom
    this.camY = this.viewH / 2 - wy * this.zoom
  }

  private clampCamera() {
    // 地圖等角包圍盒
    const corners = [this.iso(0, 0), this.iso(MAP, 0), this.iso(0, MAP), this.iso(MAP, MAP)]
    const minX = Math.min(...corners.map((c) => c[0])) * this.zoom
    const maxX = Math.max(...corners.map((c) => c[0])) * this.zoom
    const minY = Math.min(...corners.map((c) => c[1])) * this.zoom - 90 * this.zoom
    const maxY = Math.max(...corners.map((c) => c[1])) * this.zoom
    const margin = 60
    // 地圖比視口小時置中，否則限制拖曳範圍不露出過多空白
    if (maxX - minX <= this.viewW) this.camX = (this.viewW - (maxX + minX)) / 2
    else this.camX = Math.min(margin - minX, Math.max(this.viewW - margin - maxX, this.camX))
    if (maxY - minY <= this.viewH) this.camY = (this.viewH - (maxY + minY)) / 2
    else this.camY = Math.min(margin - minY, Math.max(this.viewH - margin - maxY, this.camY))
  }

  zoomBy(factor: number) {
    const cx = this.viewW / 2
    const cy = this.viewH / 2
    const wx = (cx - this.camX) / this.zoom
    const wy = (cy - this.camY) / this.zoom
    this.zoom = Math.max(this.baseZoom * 0.6, Math.min(this.baseZoom * 2.2, this.zoom * factor))
    this.camX = cx - wx * this.zoom
    this.camY = cy - wy * this.zoom
    this.clampCamera()
  }

  // ---------- 尋路（BFS，道路優先） ----------

  private blocked(gx: number, gy: number): boolean {
    if (gx < 0 || gy < 0 || gx >= MAP || gy >= MAP) return true
    if (isWater(gx, gy)) return true
    if (this.buildings.some((b) => b.gx === gx && b.gy === gy)) return true
    if (this.trees.some((t) => t.gx === gx && t.gy === gy)) return true
    return false
  }

  private findPath(sx: number, sy: number, tx: number, ty: number): [number, number][] {
    if (this.blocked(tx, ty)) return []
    const key = (x: number, y: number) => y * MAP + x
    const dist = new Map<number, number>()
    const prev = new Map<number, number>()
    const pq: [number, number, number][] = [[0, sx, sy]] // cost, x, y
    dist.set(key(sx, sy), 0)
    while (pq.length) {
      pq.sort((a, b) => a[0] - b[0])
      const [cost, x, y] = pq.shift()!
      if (x === tx && y === ty) break
      if (cost > (dist.get(key(x, y)) ?? Infinity)) continue
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx
        const ny = y + dy
        if (this.blocked(nx, ny)) continue
        // 道路成本低，族人優先沿路走
        const step = this.roads.has(`${nx},${ny}`) ? 0.45 : 1
        const nc = cost + step
        if (nc < (dist.get(key(nx, ny)) ?? Infinity)) {
          dist.set(key(nx, ny), nc)
          prev.set(key(nx, ny), key(x, y))
          pq.push([nc, nx, ny])
        }
      }
    }
    if (!dist.has(key(tx, ty))) return []
    const path: [number, number][] = []
    let cur = key(tx, ty)
    while (cur !== key(sx, sy)) {
      path.unshift([cur % MAP, Math.floor(cur / MAP)])
      cur = prev.get(cur)!
      if (cur === undefined) return []
    }
    return path
  }

  private sendTo(a: Agent, tx: number, ty: number): boolean {
    const sx = Math.floor(a.x)
    const sy = Math.floor(a.y)
    const path = this.findPath(sx, sy, tx, ty)
    if (!path.length && !(sx === tx && sy === ty)) return false
    a.path = path
    return true
  }

  // ---------- 行為 ----------

  private sendHunterPatrol() {
    const hunter = this.agents[0]
    // 巡視點：水岸沙洲或林緣，交替
    const spots: [number, number][] = [[7, 4], [1, 4], [5, 7], [2, 1], [7, 6], [1, 6]]
    const spot = spots[Math.floor(Math.random() * spots.length)]
    if (!this.sendTo(hunter, spot[0], spot[1])) {
      hunter.stateT = 1
    }
    hunter.state = 'patrolOut'
  }

  private sendVillagerWander(a: Agent) {
    // 偶爾進建築，其餘漫步（優先道路格）
    const done = this.buildings.filter((b) => b.state === 'done')
    if (done.length && Math.random() < 0.35) {
      const b = done[Math.floor(Math.random() * done.length)]
      const doors: [number, number][] = [[b.gx + 1, b.gy], [b.gx, b.gy + 1], [b.gx - 1, b.gy], [b.gx, b.gy - 1]]
      const door = doors.find(([x, y]) => !this.blocked(x, y))
      if (door && this.sendTo(a, door[0], door[1])) {
        a.state = 'toBuilding'
        a.targetBuilding = b
        return
      }
    }
    for (let i = 0; i < 12; i++) {
      const gx = Math.floor(Math.random() * 7) + 1
      const gy = Math.floor(Math.random() * 7) + 1
      if (this.blocked(gx, gy) || isSand(gx, gy)) continue
      if (this.sendTo(a, gx, gy)) {
        a.state = 'wander'
        return
      }
    }
    a.state = 'idle'
    a.stateT = 1.5
  }

  private onAgentArrived(a: Agent) {
    if (a.kind === 'hunter') {
      if (a.state === 'patrolOut') {
        a.state = 'patrolPause'
        a.stateT = 1.6
      } else if (a.state === 'patrolReturn') {
        // 巡視完成：鹿皮 +5
        this.deerHide += 5
        this.addFloater(a.x, a.y, '+5 鹿皮', '#fff3c4')
        a.state = 'rest'
        a.stateT = 2.2
      }
      return
    }
    if (a.state === 'toBuilding' && a.targetBuilding) {
      a.hidden = true
      a.state = 'inside'
      a.stateT = 2.4
      this.addFloater(a.targetBuilding.gx + 0.5, a.targetBuilding.gy + 0.5, '入內', '#ffffff')
    } else {
      a.state = 'idle'
      a.stateT = 0.8 + Math.random() * 1.8
    }
  }

  private updateAgent(a: Agent, dt: number) {
    if (a.hidden) {
      a.stateT -= dt
      if (a.stateT <= 0) {
        a.hidden = false
        a.state = 'idle'
        a.stateT = 0.4
      }
      return
    }
    if (a.path.length) {
      const [tx, ty] = a.path[0]
      const targetX = tx + 0.5
      const targetY = ty + 0.5
      const dx = targetX - a.x
      const dy = targetY - a.y
      const dist = Math.hypot(dx, dy)
      const step = a.speed * dt
      a.moving = true
      a.animT += dt * 7
      // 朝向以螢幕 x 方向判斷
      const screenDx = dx - dy
      if (Math.abs(screenDx) > 0.01) a.facing = screenDx > 0 ? 1 : -1
      if (dist <= step) {
        a.x = targetX
        a.y = targetY
        a.path.shift()
        if (!a.path.length) {
          a.moving = false
          this.onAgentArrived(a)
        }
      } else {
        a.x += (dx / dist) * step
        a.y += (dy / dist) * step
      }
      return
    }
    a.moving = false
    a.stateT -= dt
    if (a.stateT > 0) return
    // 狀態推進
    if (a.kind === 'hunter') {
      if (a.state === 'patrolPause') {
        // 回聚落（主屋旁）
        if (this.sendTo(a, 5, 4)) a.state = 'patrolReturn'
        else { a.state = 'rest'; a.stateT = 1 }
      } else {
        this.sendHunterPatrol()
      }
    } else {
      this.sendVillagerWander(a)
    }
  }

  private updateDog(dt: number) {
    const hunter = this.agents[0]
    // 跟隨點：獵人側後方
    const tx = hunter.x - hunter.facing * 0.55
    const ty = hunter.y + 0.45
    const dx = tx - this.dog.x
    const dy = ty - this.dog.y
    const dist = Math.hypot(dx, dy)
    if (dist > 0.35) {
      const speed = dist > 2 ? 2.4 : 1.5 // 遠了小跑追上
      const step = Math.min(dist, speed * dt)
      this.dog.x += (dx / dist) * step
      this.dog.y += (dy / dist) * step
      this.dog.moving = true
      this.dog.animT += dt * 10
      const screenDx = dx - dy
      if (Math.abs(screenDx) > 0.01) this.dog.facing = screenDx > 0 ? 1 : -1
    } else {
      this.dog.moving = false
      this.dog.facing = hunter.facing
    }
  }

  // ---------- 建造 ----------

  setSelected(type: BuildingType | null) {
    this.selected = type
    this.preview = null
  }

  private canBuild(type: BuildingType, gx: number, gy: number): boolean {
    if (isWater(gx, gy) || isSand(gx, gy)) return false
    if (this.buildings.some((b) => b.gx === gx && b.gy === gy)) return false
    if (this.trees.some((t) => t.gx === gx && t.gy === gy)) return false
    if (type === 'road') return !this.roads.has(`${gx},${gy}`)
    if (this.roads.has(`${gx},${gy}`)) return false
    return true
  }

  private confirmBuild(gx: number, gy: number) {
    const type = this.selected!
    const cost = BUILDINGS[type].cost
    if (this.deerHide < cost) {
      this.onToast?.(`鹿皮不足（需要 ${cost}）`)
      return
    }
    this.deerHide -= cost
    // 把格上/途經該格的角色移開，避免卡死
    for (const a of this.agents) {
      const onTile = Math.floor(a.x) === gx && Math.floor(a.y) === gy
      const throughTile = a.path.some(([x, y]) => x === gx && y === gy)
      if (onTile) {
        const escape: [number, number][] = [[gx + 1, gy], [gx, gy + 1], [gx - 1, gy], [gx, gy - 1]]
        const spot = escape.find(([x, y]) => !this.blocked(x, y) && !(x === gx && y === gy))
        if (spot) { a.x = spot[0] + 0.5; a.y = spot[1] + 0.5 }
        a.path = []
        a.state = 'idle'
        a.stateT = 0.5
      } else if (throughTile && type !== 'road') {
        a.path = []
        a.state = 'idle'
        a.stateT = 0.3
      }
    }
    if (type === 'road') {
      this.roads.add(`${gx},${gy}`)
      this.spawnDust(gx + 0.5, gy + 0.5, 8)
      this.addFloater(gx + 0.5, gy + 0.5, '土路鋪成', '#ffe9b8')
    } else {
      this.buildings.push({ type, gx, gy, state: 'building', buildT: BUILD_SECONDS })
      this.spawnDust(gx + 0.5, gy + 0.5, 10)
    }
    this.preview = null
    this.emitHud(true)
  }

  private addFloater(x: number, y: number, text: string, color: string) {
    this.floaters.push({ x, y, text, t: 0, color })
  }

  private spawnDust(gx: number, gy: number, n: number) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: gx + (Math.random() - 0.5) * 0.9,
        y: gy + (Math.random() - 0.5) * 0.9,
        vx: (Math.random() - 0.5) * 0.7,
        vy: (Math.random() - 0.5) * 0.7,
        t: 0,
        life: 0.7 + Math.random() * 0.6,
        color: ['#d8b98a', '#c49a5e', '#e8d3a8'][i % 3],
        size: 3 + Math.random() * 4,
      })
    }
  }

  // ---------- 指標操作（拖曳平移 / 點擊） ----------

  private bindPointer() {
    const el = this.canvas
    el.style.touchAction = 'none'
    el.addEventListener('pointerdown', (e) => {
      if (this.destroyed) return
      el.setPointerCapture(e.pointerId)
      this.pointer = { id: e.pointerId, startX: e.offsetX, startY: e.offsetY, lastX: e.offsetX, lastY: e.offsetY, moved: false }
    })
    el.addEventListener('pointermove', (e) => {
      const p = this.pointer
      if (!p || p.id !== e.pointerId) return
      const dx = e.offsetX - p.lastX
      const dy = e.offsetY - p.lastY
      if (Math.hypot(e.offsetX - p.startX, e.offsetY - p.startY) > 7) p.moved = true
      if (p.moved) {
        this.camX += dx
        this.camY += dy
        this.clampCamera()
      }
      p.lastX = e.offsetX
      p.lastY = e.offsetY
    })
    const up = (e: PointerEvent) => {
      const p = this.pointer
      this.pointer = null
      if (!p || p.id !== e.pointerId || p.moved) return
      this.handleTap(e.offsetX, e.offsetY)
    }
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', () => { this.pointer = null })
  }

  private handleTap(sx: number, sy: number) {
    const tile = this.screenToTile(sx, sy)
    if (!tile) {
      this.preview = null
      this.highlight = null
      return
    }
    this.highlight = tile
    if (!this.selected) return
    const { gx, gy } = tile
    // 兩段式：已預覽同一格且可建 → 確認建造
    if (this.preview && this.preview.gx === gx && this.preview.gy === gy && this.preview.valid) {
      this.confirmBuild(gx, gy)
      return
    }
    this.preview = { gx, gy, valid: this.canBuild(this.selected, gx, gy) }
    if (!this.preview.valid) this.onToast?.('這裡不能建造')
    else if (this.deerHide < BUILDINGS[this.selected].cost) this.onToast?.(`鹿皮不足（需要 ${BUILDINGS[this.selected].cost}）`)
    else this.onToast?.(`再點一次確認建造${BUILDINGS[this.selected].name}`)
  }

  // ---------- 主迴圈 ----------

  start() {
    this.lastT = performance.now()
    const loop = (now: number) => {
      if (this.destroyed) return
      const dt = Math.min(0.05, (now - this.lastT) / 1000)
      this.lastT = now
      this.update(dt)
      this.render()
      this.raf = requestAnimationFrame(loop)
    }
    this.raf = requestAnimationFrame(loop)
    this.emitHud(true)
  }

  destroy() {
    this.destroyed = true
    cancelAnimationFrame(this.raf)
  }

  private update(dt: number) {
    this.time += dt
    this.monthFloat += dt / MONTH_SECONDS
    for (const a of this.agents) this.updateAgent(a, dt)
    this.updateDog(dt)
    // 施工
    for (const b of this.buildings) {
      if (b.state === 'building') {
        b.buildT -= dt
        if (Math.random() < dt * 6) this.spawnDust(b.gx + 0.5, b.gy + 0.5, 2)
        if (b.buildT <= 0) {
          b.state = 'done'
          this.spawnDust(b.gx + 0.5, b.gy + 0.5, 22)
          this.addFloater(b.gx + 0.5, b.gy + 0.5, `${BUILDINGS[b.type].name}落成`, '#fff3c4')
        }
      }
    }
    this.floaters = this.floaters.filter((f) => (f.t += dt) < 1.6)
    this.particles = this.particles.filter((p) => {
      p.t += dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      return p.t < p.life
    })
    this.emitHud(false)
  }

  private emitHud(force: boolean) {
    if (!this.onHud) return
    const totalMonths = Math.floor(this.monthFloat)
    const hud: HudState = {
      year: Math.floor(totalMonths / 10) + 1,
      month: (totalMonths % 10) + 1,
      monthProgress: this.monthFloat - totalMonths,
      deerHide: this.deerHide,
    }
    const key = `${hud.year}-${hud.month}-${Math.floor(hud.monthProgress * 20)}-${hud.deerHide}`
    if (force || key !== this.lastHudKey) {
      this.lastHudKey = key
      this.onHud(hud)
    }
  }

  // ---------- 渲染 ----------

  private diamondPath(cx: number, cy: number, w: number, h: number) {
    const ctx = this.ctx
    ctx.beginPath()
    ctx.moveTo(cx, cy - h / 2)
    ctx.lineTo(cx + w / 2, cy)
    ctx.lineTo(cx, cy + h / 2)
    ctx.lineTo(cx - w / 2, cy)
    ctx.closePath()
  }

  private render() {
    const ctx = this.ctx
    ctx.imageSmoothingEnabled = false
    this.drawBackdrop()
    this.drawGround()
    this.drawEntities()
    this.drawOverlays()
  }

  private drawBackdrop() {
    const ctx = this.ctx
    // 倒風內海藍漸層底 + 遠處像素水紋
    const grad = ctx.createLinearGradient(0, 0, 0, this.viewH)
    grad.addColorStop(0, '#7fb069')
    grad.addColorStop(0.45, '#4e9a6a')
    grad.addColorStop(0.75, '#2e7fa8')
    grad.addColorStop(1, '#1f6a94')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, this.viewW, this.viewH)
    ctx.fillStyle = 'rgba(255,255,255,0.18)'
    for (let i = 0; i < 40; i++) {
      const x = hash(i, 7) * this.viewW
      const y = this.viewH * 0.72 + hash(i, 13) * this.viewH * 0.26
      const drift = ((this.time * 14 + i * 37) % 60) - 30
      ctx.fillRect(x + drift, y, 14, 2)
    }
  }

  private drawGround() {
    const ctx = this.ctx
    const tw = TILE_W * this.zoom
    const th = TILE_H * this.zoom
    for (let gy = 0; gy < MAP; gy++) {
      for (let gx = 0; gx < MAP; gx++) {
        const [wx, wy] = this.iso(gx + 0.5, gy + 0.5)
        const [sx, sy] = this.toScreen(wx, wy)
        if (sx < -tw || sx > this.viewW + tw || sy < -th * 2 || sy > this.viewH + th * 2) continue
        const h = hash(gx, gy)
        if (isWater(gx, gy)) {
          // 倒風內海：深淺交錯 + 動態水波
          const depth = Math.max(gx, gy) - 7
          ctx.fillStyle = ['#3a9bc4', '#2e87b0', '#22719c'][Math.min(2, depth)]
          this.diamondPath(sx, sy, tw + 1, th + 1)
          ctx.fill()
          ctx.fillStyle = 'rgba(255,255,255,0.55)'
          for (let i = 0; i < 3; i++) {
            const phase = (this.time * 0.7 + h * 3 + i * 0.33) % 1
            const ox = (hash(gx * 3 + i, gy) - 0.5) * tw * 0.55 + phase * tw * 0.18
            const oy = (hash(gx, gy * 3 + i) - 0.5) * th * 0.5
            const len = tw * 0.16 * (1 - Math.abs(phase - 0.5))
            ctx.fillRect(sx + ox - len / 2, sy + oy, len, Math.max(2, 2.5 * this.zoom))
          }
        } else if (isSand(gx, gy)) {
          ctx.fillStyle = h > 0.5 ? '#ecd9a0' : '#e3cd8d'
          this.diamondPath(sx, sy, tw + 1, th + 1)
          ctx.fill()
          ctx.fillStyle = 'rgba(180,140,70,0.5)'
          ctx.fillRect(sx - tw * 0.2 + h * tw * 0.3, sy, 4 * this.zoom, 2 * this.zoom)
          ctx.fillRect(sx + tw * 0.1, sy + th * 0.18, 3 * this.zoom, 2 * this.zoom)
        } else if (this.roads.has(`${gx},${gy}`)) {
          // 紅土小徑
          ctx.fillStyle = h > 0.5 ? '#c07a45' : '#b56f3d'
          this.diamondPath(sx, sy, tw + 1, th + 1)
          ctx.fill()
          ctx.fillStyle = 'rgba(120,70,30,0.55)'
          ctx.fillRect(sx - tw * 0.25, sy - 1, tw * 0.5, Math.max(2, 2 * this.zoom))
          ctx.fillStyle = 'rgba(230,180,120,0.6)'
          ctx.fillRect(sx - tw * 0.12 + h * tw * 0.2, sy + th * 0.15, 5 * this.zoom, 2 * this.zoom)
        } else {
          // 草地（棋盤深淺 + 草叢像素點）
          ctx.fillStyle = (gx + gy) % 2 === 0 ? '#69b455' : '#5da84c'
          if (h > 0.82) ctx.fillStyle = '#74bd5e'
          this.diamondPath(sx, sy, tw + 1, th + 1)
          ctx.fill()
          ctx.fillStyle = 'rgba(38,96,44,0.65)'
          for (let i = 0; i < 3; i++) {
            const ox = (hash(gx * 7 + i, gy * 3) - 0.5) * tw * 0.6
            const oy = (hash(gx * 3, gy * 7 + i) - 0.5) * th * 0.55
            const s = Math.max(2, 3 * this.zoom)
            ctx.fillRect(sx + ox, sy + oy - s, s * 0.7, s)
          }
        }
      }
    }
  }

  private drawEntities() {
    const ctx = this.ctx
    interface Drawable { depth: number; draw: () => void }
    const list: Drawable[] = []

    // 建築陰影先畫在地面（不參與排序）
    for (const b of this.buildings) {
      const [wx, wy] = this.iso(b.gx + 0.5, b.gy + 0.5)
      const [sx, sy] = this.toScreen(wx, wy)
      ctx.fillStyle = 'rgba(30,50,20,0.28)'
      this.diamondPath(sx + 6 * this.zoom, sy + 4 * this.zoom, TILE_W * this.zoom * 1.05, TILE_H * this.zoom * 1.05)
      ctx.fill()
    }

    for (const t of this.trees) {
      list.push({
        depth: t.gx + t.gy + 0.9,
        draw: () => {
          const [wx, wy] = this.iso(t.gx + 0.5, t.gy + 0.5)
          const [sx, sy] = this.toScreen(wx, wy)
          const img = buildingSprite(this.sprites, t.kind)
          const w = (t.kind === 'bamboo' ? 62 : 52) * t.scale * this.zoom
          const h = w * (img.height / img.width)
          ctx.drawImage(img, sx - w / 2, sy + TILE_H * this.zoom * 0.32 - h, w, h)
        },
      })
    }

    for (const b of this.buildings) {
      list.push({
        depth: b.gx + b.gy + 1,
        draw: () => {
          const [wx, wy] = this.iso(b.gx + 0.5, b.gy + 0.5)
          const [sx, sy] = this.toScreen(wx, wy)
          const img = b.state === 'building'
            ? buildingSprite(this.sprites, 'scaffold')
            : buildingSprite(this.sprites, b.type)
          const w = TILE_W * 1.28 * this.zoom
          const h = w * (img.height / img.width)
          ctx.drawImage(img, sx - w / 2, sy + TILE_H * this.zoom * 0.5 - h, w, h)
          if (b.state === 'building') {
            // 施工進度條
            const prog = 1 - b.buildT / BUILD_SECONDS
            const bw = 44 * this.zoom
            ctx.fillStyle = 'rgba(40,26,12,0.75)'
            ctx.fillRect(sx - bw / 2, sy - h - 12 * this.zoom, bw, 6 * this.zoom)
            ctx.fillStyle = '#ffd75e'
            ctx.fillRect(sx - bw / 2 + 1, sy - h - 12 * this.zoom + 1, (bw - 2) * prog, 6 * this.zoom - 2)
          }
        },
      })
    }

    for (const a of this.agents) {
      if (a.hidden) continue
      list.push({
        depth: a.x + a.y,
        draw: () => this.drawAgent(a),
      })
    }

    list.push({
      depth: this.dog.x + this.dog.y,
      draw: () => this.drawDog(),
    })

    // Y-sorting：depth 小（後方）先畫
    list.sort((a, b) => a.depth - b.depth)
    for (const d of list) d.draw()

    // 粒子
    for (const p of this.particles) {
      const [wx, wy] = this.iso(p.x, p.y)
      const [sx, sy] = this.toScreen(wx, wy)
      const rise = p.t * 26 * this.zoom
      ctx.globalAlpha = 1 - p.t / p.life
      ctx.fillStyle = p.color
      const s = p.size * this.zoom
      ctx.fillRect(sx - s / 2, sy - rise, s, s)
    }
    ctx.globalAlpha = 1
  }

  private drawAgent(a: Agent) {
    const ctx = this.ctx
    const [wx, wy] = this.iso(a.x, a.y)
    const [sx, sy] = this.toScreen(wx, wy)
    // 影子
    ctx.fillStyle = 'rgba(30,50,20,0.3)'
    ctx.beginPath()
    ctx.ellipse(sx, sy + 2 * this.zoom, 11 * this.zoom, 4.5 * this.zoom, 0, 0, Math.PI * 2)
    ctx.fill()
    const frames = this.sprites[a.kind]
    const frame = a.moving ? Math.floor(a.animT) % 4 : 0
    const img = frames[frame]
    const h = 52 * this.zoom
    const w = h * (img.width / img.height)
    ctx.save()
    ctx.translate(sx, sy + 3 * this.zoom)
    ctx.scale(a.facing, 1)
    ctx.drawImage(img, -w / 2, -h, w, h)
    ctx.restore()
  }

  private drawDog() {
    const ctx = this.ctx
    const [wx, wy] = this.iso(this.dog.x, this.dog.y)
    const [sx, sy] = this.toScreen(wx, wy)
    ctx.fillStyle = 'rgba(30,50,20,0.3)'
    ctx.beginPath()
    ctx.ellipse(sx, sy + 2 * this.zoom, 10 * this.zoom, 4 * this.zoom, 0, 0, Math.PI * 2)
    ctx.fill()
    const frame = this.dog.moving ? Math.floor(this.dog.animT) % 4 : 0
    const img = this.sprites.dog[frame]
    const w = 38 * this.zoom
    const h = w * (img.height / img.width)
    ctx.save()
    ctx.translate(sx, sy + 3 * this.zoom)
    ctx.scale(this.dog.facing, 1)
    ctx.drawImage(img, -w / 2, -h, w, h)
    ctx.restore()
  }

  private drawOverlays() {
    const ctx = this.ctx
    const tw = TILE_W * this.zoom
    const th = TILE_H * this.zoom
    // 點擊高亮菱形
    if (this.highlight && !this.preview) {
      const [wx, wy] = this.iso(this.highlight.gx + 0.5, this.highlight.gy + 0.5)
      const [sx, sy] = this.toScreen(wx, wy)
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'
      ctx.lineWidth = Math.max(2, 2.5 * this.zoom)
      this.diamondPath(sx, sy, tw * 0.96, th * 0.96)
      ctx.stroke()
    }
    // 建造預覽（綠可建 / 紅不可建）
    if (this.preview && this.selected) {
      const { gx, gy, valid } = this.preview
      const [wx, wy] = this.iso(gx + 0.5, gy + 0.5)
      const [sx, sy] = this.toScreen(wx, wy)
      const pulse = 0.35 + Math.sin(this.time * 6) * 0.12
      ctx.fillStyle = valid ? `rgba(70,220,90,${pulse})` : `rgba(230,60,50,${pulse})`
      this.diamondPath(sx, sy, tw, th)
      ctx.fill()
      ctx.strokeStyle = valid ? '#2fae4e' : '#c22e24'
      ctx.lineWidth = Math.max(2, 3 * this.zoom)
      this.diamondPath(sx, sy, tw * 0.98, th * 0.98)
      ctx.stroke()
      if (valid && this.selected !== 'road') {
        // 半透明建築預覽
        const img = buildingSprite(this.sprites, this.selected)
        const w = TILE_W * 1.28 * this.zoom
        const h = w * (img.height / img.width)
        ctx.globalAlpha = 0.65
        ctx.drawImage(img, sx - w / 2, sy + th * 0.5 - h, w, h)
        ctx.globalAlpha = 1
      }
    }
    // 浮動文字（像素風：粗體 + 深色描邊）
    for (const f of this.floaters) {
      const [wx, wy] = this.iso(f.x, f.y)
      const [sx, sy] = this.toScreen(wx, wy)
      const rise = f.t * 34 * this.zoom
      const alpha = f.t < 1.1 ? 1 : 1 - (f.t - 1.1) / 0.5
      ctx.globalAlpha = Math.max(0, alpha)
      const fontSize = Math.max(13, 17 * this.zoom)
      ctx.font = `bold ${fontSize}px "Noto Sans TC", sans-serif`
      ctx.textAlign = 'center'
      ctx.lineWidth = 4
      ctx.strokeStyle = 'rgba(43,28,10,0.9)'
      const y = sy - 58 * this.zoom - rise
      ctx.strokeText(f.text, sx, y)
      ctx.fillStyle = f.color
      ctx.fillText(f.text, sx, y)
    }
    ctx.globalAlpha = 1
  }
}
