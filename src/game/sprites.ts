// 程式化離屏像素精靈圖（Offscreen Canvas Pixel Art Sprites）
// 所有建築、樹木、角色皆以低解析度離屏 canvas 逐像素塊繪製，
// 渲染時以 imageSmoothingEnabled = false 放大，保留銳利像素邊緣。
//
// 外部 PNG Sprite 載入介面：未來有正式素材時，呼叫
//   await loadExternalSprite('house', '/sprites/house.png')
// 即可覆蓋同名程序化精靈，引擎不需改動。

export type SpriteName =
  | 'house'
  | 'publicHall'
  | 'granary'
  | 'scaffold'
  | 'bamboo'
  | 'palm'
  | 'hunter'
  | 'villagerA'
  | 'villagerB'
  | 'villagerC'
  | 'dog'

export type SpriteCanvas = HTMLCanvasElement | HTMLImageElement

const externalSprites = new Map<SpriteName, HTMLImageElement>()

/** 載入外部 PNG 精靈並覆蓋同名程序化精靈（未來替換素材用）。 */
export function loadExternalSprite(name: SpriteName, url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      externalSprites.set(name, img)
      resolve()
    }
    img.onerror = () => reject(new Error(`sprite load failed: ${url}`))
    img.src = url
  })
}

export function getExternalSprite(name: SpriteName): HTMLImageElement | undefined {
  return externalSprites.get(name)
}

// ---------- 繪圖小工具（像素塊） ----------

type Ctx = CanvasRenderingContext2D

function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  return [c, ctx]
}

/** 像素矩形 */
function r(ctx: Ctx, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

/** 像素多邊形（低解析度下自然呈現階梯邊緣） */
function poly(ctx: Ctx, pts: [number, number][], color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
  ctx.closePath()
  ctx.fill()
}

/** 像素線段（以小方塊逐點繪製） */
function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, color: string, thick = 1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    r(ctx, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, thick, thick, color)
  }
}

// 色票：溫暖土色 / 刺竹綠 / 倒風內海藍
export const PALETTE = {
  thatchLight: '#e8c476',
  thatch: '#d9a94e',
  thatchDark: '#b57f2e',
  thatchShadow: '#8a5a1d',
  bambooWall: '#c9a86a',
  bambooWallDark: '#a07f45',
  wood: '#7a4f26',
  woodDark: '#54350f',
  earth: '#b07a45',
  earthDark: '#8a5a2e',
  earthLight: '#c98f55',
  leaf: '#3e8e4f',
  leafDark: '#2b6b3a',
  leafLight: '#5cb36a',
  skin: '#c98a5a',
  skinDark: '#a66a3e',
  hair: '#241a12',
  red: '#c0392b',
  white: '#f5efe0',
  black: '#2b2320',
} as const

const P = PALETTE

/** 茅草屋頂紋理：沿斜面畫短斜線 */
function thatchTexture(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, rows: number) {
  for (let i = 0; i < rows; i++) {
    const t = i / rows
    const x = x0 + (x1 - x0) * t
    const y = y0 + (y1 - y0) * t
    line(ctx, x, y, x + 3, y + 4, i % 2 ? P.thatchDark : P.thatchLight, 1)
  }
}

// ---------- 建築精靈（基準點：canvas 底部中央 = 地塊中心） ----------
// 精靈尺寸 72x72，對應地塊寬 80 的等角菱形，繪製時等比放大。

function drawHouse(): HTMLCanvasElement {
  // 土台主屋（囤）：夯土台基 + 倒扣船形茅屋頂 + 斜木梯
  const [c, ctx] = makeCanvas(72, 72)
  // 夯土台基（等角台座）
  poly(ctx, [[36, 44], [62, 57], [36, 70], [10, 57]], P.earthLight)
  poly(ctx, [[10, 57], [36, 70], [36, 72], [10, 59]], P.earthDark)
  poly(ctx, [[36, 70], [62, 57], [62, 59], [36, 72]], P.earth)
  // 台基頂面陰影
  poly(ctx, [[36, 46], [58, 57], [36, 68], [14, 57]], '#a06a38')
  // 竹編牆身（左右兩面）
  poly(ctx, [[18, 38], [36, 47], [36, 62], [18, 53]], P.bambooWall)
  poly(ctx, [[36, 47], [54, 38], [54, 53], [36, 62]], P.bambooWallDark)
  // 編竹紋理
  for (let i = 0; i < 5; i++) {
    line(ctx, 20 + i * 4, 40 + i * 2, 20 + i * 4, 54 + i * 2, P.wood, 1)
    line(ctx, 52 - i * 4, 40 + i * 2, 52 - i * 4, 54 + i * 2, P.woodDark, 1)
  }
  // 門（右面）
  poly(ctx, [[40, 49], [47, 45], [47, 56], [40, 60]], P.woodDark)
  // 倒扣船形屋頂：兩端上翹
  poly(ctx, [[8, 34], [16, 22], [36, 14], [56, 22], [64, 34], [54, 42], [36, 51], [18, 42]], P.thatch)
  // 屋頂右半陰影面
  poly(ctx, [[36, 14], [56, 22], [64, 34], [54, 42], [36, 51]], P.thatchDark)
  // 屋脊
  line(ctx, 14, 23, 36, 14, P.thatchShadow, 2)
  line(ctx, 36, 14, 58, 23, P.thatchShadow, 2)
  thatchTexture(ctx, 16, 26, 34, 44, 6)
  thatchTexture(ctx, 56, 26, 38, 44, 6)
  // 屋簷下緣
  line(ctx, 8, 34, 18, 42, P.thatchShadow, 2)
  line(ctx, 18, 42, 36, 51, P.thatchShadow, 2)
  line(ctx, 36, 51, 54, 42, P.thatchShadow, 2)
  line(ctx, 54, 42, 64, 34, P.thatchShadow, 2)
  // 斜木梯（門前）
  line(ctx, 43, 57, 50, 68, P.wood, 2)
  line(ctx, 48, 55, 55, 66, P.wood, 2)
  for (let i = 0; i < 4; i++) line(ctx, 44 + i * 2, 59 + i * 3, 49 + i * 2, 57 + i * 3, P.woodDark, 1)
  return c
}

function drawPublicHall(): HTMLCanvasElement {
  // 公廨：開敞式竹木高架屋頂（環堵編竹、前面敞開），旁立竹叢（僅視覺）
  const [c, ctx] = makeCanvas(72, 72)
  // 地面台座
  poly(ctx, [[36, 48], [62, 61], [36, 72], [10, 61]], P.earth)
  poly(ctx, [[36, 50], [58, 61], [36, 70], [14, 61]], P.earthLight)
  // 後牆編竹（左後）
  poly(ctx, [[16, 34], [36, 44], [36, 60], [16, 50]], P.bambooWall)
  for (let i = 0; i < 5; i++) line(ctx, 19 + i * 4, 36 + i * 2, 19 + i * 4, 52 + i * 2, P.wood, 1)
  // 敞開的正面：僅立柱
  r(ctx, 35, 44, 3, 17, P.woodDark)
  r(ctx, 52, 36, 3, 17, P.woodDark)
  r(ctx, 15, 34, 3, 17, P.wood)
  // 內部陰影與長凳
  poly(ctx, [[36, 44], [54, 35], [54, 52], [36, 61]], 'rgba(60,38,16,0.55)')
  line(ctx, 40, 56, 52, 50, P.wood, 2)
  // 高架大屋頂（比主屋更高聳）
  poly(ctx, [[6, 32], [18, 14], [36, 6], [54, 14], [66, 32], [54, 40], [36, 49], [18, 40]], P.thatch)
  poly(ctx, [[36, 6], [54, 14], [66, 32], [54, 40], [36, 49]], P.thatchDark)
  line(ctx, 16, 15, 36, 6, P.thatchShadow, 2)
  line(ctx, 36, 6, 56, 15, P.thatchShadow, 2)
  thatchTexture(ctx, 15, 20, 33, 42, 6)
  thatchTexture(ctx, 57, 20, 39, 42, 6)
  line(ctx, 6, 32, 18, 40, P.thatchShadow, 2)
  line(ctx, 18, 40, 36, 49, P.thatchShadow, 2)
  line(ctx, 36, 49, 54, 40, P.thatchShadow, 2)
  line(ctx, 54, 40, 66, 32, P.thatchShadow, 2)
  // 屋旁竹叢（視覺意象，不加說明）
  for (const [bx, bh] of [[62, 26], [66, 32], [58, 20]] as const) {
    line(ctx, bx, 62, bx, 62 - bh, P.leafDark, 2)
    for (let i = 0; i < 4; i++) {
      const ly = 62 - bh + i * 5
      line(ctx, bx, ly, bx - 5, ly - 3, P.leaf, 1)
      line(ctx, bx, ly, bx + 5, ly - 3, P.leafLight, 1)
    }
  }
  return c
}

function drawGranary(): HTMLCanvasElement {
  // 禾間：防潮高腳竹木穀倉
  const [c, ctx] = makeCanvas(72, 72)
  // 高腳柱
  for (const [lx, ly] of [[24, 52], [36, 58], [48, 52], [36, 46]] as const) {
    r(ctx, lx - 1, ly, 3, 72 - ly - 2, P.woodDark)
  }
  // 柱間交叉支撐
  line(ctx, 24, 66, 48, 54, P.wood, 1)
  line(ctx, 48, 66, 24, 54, P.wood, 1)
  // 倉身（竹編箱體）
  poly(ctx, [[20, 34], [36, 42], [36, 56], [20, 48]], P.bambooWall)
  poly(ctx, [[36, 42], [52, 34], [52, 48], [36, 56]], P.bambooWallDark)
  for (let i = 0; i < 4; i++) {
    line(ctx, 22 + i * 4, 36 + i * 2, 22 + i * 4, 50 + i * 2, P.wood, 1)
    line(ctx, 50 - i * 4, 36 + i * 2, 50 - i * 4, 50 + i * 2, P.woodDark, 1)
  }
  // 小門
  poly(ctx, [[39, 43], [45, 40], [45, 49], [39, 52]], P.woodDark)
  // 尖茅頂
  poly(ctx, [[14, 36], [36, 16], [58, 36], [52, 40], [36, 48], [20, 40]], P.thatch)
  poly(ctx, [[36, 16], [58, 36], [52, 40], [36, 48]], P.thatchDark)
  thatchTexture(ctx, 22, 30, 34, 42, 5)
  thatchTexture(ctx, 50, 30, 38, 42, 5)
  line(ctx, 14, 36, 20, 40, P.thatchShadow, 2)
  line(ctx, 20, 40, 36, 48, P.thatchShadow, 2)
  line(ctx, 36, 48, 52, 40, P.thatchShadow, 2)
  line(ctx, 52, 40, 58, 36, P.thatchShadow, 2)
  r(ctx, 35, 13, 3, 5, P.woodDark)
  return c
}

function drawScaffold(): HTMLCanvasElement {
  // 竹架工地（施工中）
  const [c, ctx] = makeCanvas(72, 72)
  poly(ctx, [[36, 50], [60, 62], [36, 72], [12, 62]], P.earth)
  // 立柱與橫桿
  for (const [lx, top] of [[18, 34], [36, 42], [54, 34]] as const) {
    r(ctx, lx - 1, top, 3, 62 - top + (lx === 36 ? 6 : 0), P.wood)
  }
  line(ctx, 18, 34, 36, 26, P.bambooWallDark, 2)
  line(ctx, 36, 26, 54, 34, P.bambooWallDark, 2)
  line(ctx, 18, 44, 36, 52, P.bambooWallDark, 2)
  line(ctx, 36, 52, 54, 44, P.bambooWallDark, 2)
  line(ctx, 18, 34, 54, 44, P.wood, 1)
  line(ctx, 54, 34, 18, 44, P.wood, 1)
  // 未鋪完的茅草一角
  poly(ctx, [[18, 34], [36, 26], [44, 30], [28, 39]], P.thatch)
  thatchTexture(ctx, 22, 33, 34, 30, 4)
  // 地面建材堆
  r(ctx, 12, 62, 10, 3, P.wood)
  r(ctx, 14, 59, 8, 3, P.bambooWall)
  r(ctx, 50, 63, 9, 3, P.thatchDark)
  return c
}

// ---------- 植物精靈 ----------

function drawBamboo(): HTMLCanvasElement {
  // 莿竹林
  const [c, ctx] = makeCanvas(56, 72)
  const stalks: [number, number][] = [[14, 58], [22, 68], [30, 62], [38, 70], [46, 56], [26, 50], [34, 46]]
  for (const [sx, sh] of stalks) {
    line(ctx, sx, 72, sx + (sx - 28) / 6, 72 - sh, P.leafDark, 3)
    // 竹節
    for (let y = 72 - sh + 8; y < 70; y += 9) r(ctx, sx - 2, y, 5, 1, '#1e4d29')
    // 葉叢
    for (let i = 0; i < 5; i++) {
      const ly = 72 - sh + i * 6
      line(ctx, sx, ly, sx - 8, ly - 4, i % 2 ? P.leaf : P.leafLight, 2)
      line(ctx, sx, ly, sx + 8, ly - 4, i % 2 ? P.leafLight : P.leaf, 2)
    }
  }
  return c
}

function drawPalm(): HTMLCanvasElement {
  // 檳榔樹：細長樹幹 + 羽狀葉冠
  const [c, ctx] = makeCanvas(48, 72)
  line(ctx, 24, 72, 27, 22, '#9a8a70', 3)
  for (let y = 64; y > 26; y -= 7) r(ctx, 23 + (72 - y) / 16, y, 4, 1, '#77694f')
  // 葉冠
  const cx = 27
  const cy = 20
  const fronds: [number, number][] = [[-18, -6], [-14, -12], [-6, -15], [4, -15], [13, -11], [18, -4], [-19, 2], [19, 3]]
  for (const [dx, dy] of fronds) {
    line(ctx, cx, cy, cx + dx, cy + dy, P.leaf, 2)
    line(ctx, cx + dx, cy + dy, cx + dx + Math.sign(dx) * 3, cy + dy + 5, P.leafDark, 2)
  }
  r(ctx, cx - 2, cy, 5, 4, '#c96a2e') // 果穗色塊（視覺）
  return c
}

// ---------- 角色精靈（24x32，4 幀行走） ----------

export interface CharacterStyle {
  skin: string
  hair: string
  top: string
  wrap: string // 圍布/裙
  accent: string
  longHair: boolean
  headCloth?: string // 頭布顏色（女性）
  spear?: boolean
  feather?: boolean
}

function drawCharacterFrame(style: CharacterStyle, frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(24, 32)
  const bob = frame % 2 === 0 ? 0 : -1 // 身體上下起伏
  const legSwing = [0, 2, 0, -2][frame] // 雙腳交錯
  const cx = 12
  // 腿（赤足）
  line(ctx, cx - 2, 22 + bob, cx - 2 + legSwing, 30, style.skin, 3)
  line(ctx, cx + 2, 22 + bob, cx + 2 - legSwing, 30, style.skin, 3)
  r(ctx, cx - 4 + legSwing, 30, 4, 2, style.skin) // 腳掌
  r(ctx, cx + 1 - legSwing, 30, 4, 2, style.skin)
  // 圍布 / 桶裙
  poly(ctx, [[cx - 5, 16 + bob], [cx + 5, 16 + bob], [cx + 6, 23 + bob], [cx - 6, 23 + bob]], style.wrap)
  r(ctx, cx - 5, 16 + bob, 10, 2, style.accent)
  // 上身
  r(ctx, cx - 4, 9 + bob, 8, 8, style.top)
  // 手臂（擺動）
  const armSwing = [1, -1, 1, -1][frame]
  if (style.spear) {
    line(ctx, cx + 4, 11 + bob, cx + 8, 15 + bob, style.skin, 3)
    // 竹標槍
    line(ctx, cx + 9, 2, cx + 7, 28, '#c9a86a', 2)
    poly(ctx, [[cx + 9, 0], [cx + 11, 4], [cx + 7, 4]], '#8f9aa3')
    line(ctx, cx - 4, 11 + bob, cx - 7, 16 + bob + armSwing, style.skin, 3)
  } else {
    line(ctx, cx - 4, 11 + bob, cx - 7, 16 + bob + armSwing, style.skin, 3)
    line(ctx, cx + 4, 11 + bob, cx + 7, 16 + bob - armSwing, style.skin, 3)
  }
  // 頭
  r(ctx, cx - 4, 1 + bob, 8, 8, style.skin)
  // 頭髮
  if (style.headCloth) {
    r(ctx, cx - 6, 0 + bob, 12, 4, style.headCloth)
    r(ctx, cx - 6, 3 + bob, 3, 6, style.headCloth)
    r(ctx, cx + 3, 3 + bob, 3, 6, style.headCloth)
    r(ctx, cx + 4, 1 + bob, 3, 3, P.white) // 林投花意象（白色小花）
  } else {
    r(ctx, cx - 4, 0 + bob, 8, 3, style.hair)
    if (style.longHair) {
      r(ctx, cx - 5, 2 + bob, 2, 9, style.hair)
      r(ctx, cx + 3, 2 + bob, 2, 9, style.hair)
    }
  }
  if (style.feather) {
    line(ctx, cx + 3, 1 + bob, cx + 7, -3 + bob, P.white, 2)
    line(ctx, cx + 7, -3 + bob, cx + 9, -1 + bob, '#d8cfc0', 1)
  }
  // 眼睛
  r(ctx, cx - 2, 5 + bob, 1, 2, P.black)
  r(ctx, cx + 2, 5 + bob, 1, 2, P.black)
  return c
}

function drawDogFrame(frame: number): HTMLCanvasElement {
  // 台灣黑土狗：黑毛、立耳、捲尾
  const [c, ctx] = makeCanvas(26, 18)
  const bob = frame % 2 === 0 ? 0 : -1
  const swing = [0, 2, 0, -2][frame]
  const body = '#2e2a28'
  const dark = '#1c1917'
  // 腿
  line(ctx, 6, 11 + bob, 6 + swing, 17, dark, 2)
  line(ctx, 10, 11 + bob, 10 - swing, 17, dark, 2)
  line(ctx, 17, 11 + bob, 17 - swing, 17, dark, 2)
  line(ctx, 20, 11 + bob, 20 + swing, 17, dark, 2)
  // 身體
  r(ctx, 5, 6 + bob, 16, 6, body)
  r(ctx, 5, 6 + bob, 16, 2, '#403a36')
  // 頭（朝右）
  r(ctx, 19, 3 + bob, 6, 6, body)
  r(ctx, 24, 6 + bob, 3, 3, body) // 口鼻
  r(ctx, 26, 6 + bob, 1, 2, dark) // 鼻
  // 立耳
  poly(ctx, [[20, 3 + bob], [21, 0 + bob], [22, 3 + bob]], dark)
  poly(ctx, [[23, 3 + bob], [24, 0 + bob], [25, 3 + bob]], dark)
  r(ctx, 23, 5 + bob, 1, 1, P.white) // 眼
  // 捲尾
  line(ctx, 5, 7 + bob, 2, 3 + bob, body, 2)
  line(ctx, 2, 3 + bob, 4, 1 + bob, body, 2)
  return c
}

// ---------- 精靈註冊表 ----------

export interface SpriteSet {
  house: HTMLCanvasElement
  publicHall: HTMLCanvasElement
  granary: HTMLCanvasElement
  scaffold: HTMLCanvasElement
  bamboo: HTMLCanvasElement
  palm: HTMLCanvasElement
  hunter: HTMLCanvasElement[]
  villagerA: HTMLCanvasElement[]
  villagerB: HTMLCanvasElement[]
  villagerC: HTMLCanvasElement[]
  dog: HTMLCanvasElement[]
}

let cache: SpriteSet | null = null

export function getSprites(): SpriteSet {
  if (cache) return cache
  const frames = (style: CharacterStyle) => [0, 1, 2, 3].map((f) => drawCharacterFrame(style, f))
  cache = {
    house: drawHouse(),
    publicHall: drawPublicHall(),
    granary: drawGranary(),
    scaffold: drawScaffold(),
    bamboo: drawBamboo(),
    palm: drawPalm(),
    // 麻達獵人：赤足、紅白黑短圍布、竹標槍、雉雞尾毛（史料檔服飾）
    hunter: frames({
      skin: P.skin, hair: P.hair, top: P.skin, wrap: P.red, accent: P.white,
      longHair: true, spear: true, feather: true,
    }),
    // 族人 A：女性青布盤頭、彩領短上衣、桶裙（史料檔服飾）
    villagerA: frames({
      skin: P.skin, hair: P.hair, top: '#37507a', wrap: '#5a4632', accent: P.red,
      longHair: false, headCloth: '#2e4a6b',
    }),
    // 族人 B：男性黑無袖短衣「籠仔」
    villagerB: frames({
      skin: P.skinDark, hair: P.hair, top: P.black, wrap: '#6b543a', accent: P.black,
      longHair: true,
    }),
    // 族人 C：女性青布盤頭、白上衣
    villagerC: frames({
      skin: P.skin, hair: P.hair, top: P.white, wrap: '#7a4a3a', accent: '#37507a',
      longHair: false, headCloth: '#2e4a6b',
    }),
    dog: [0, 1, 2, 3].map((f) => drawDogFrame(f)),
  }
  return cache
}

/** 取建築/植物精靈（外部 PNG 優先） */
export function buildingSprite(sprites: SpriteSet, name: SpriteName): SpriteCanvas {
  const ext = getExternalSprite(name)
  if (ext) return ext
  return sprites[name as keyof SpriteSet] as HTMLCanvasElement
}
