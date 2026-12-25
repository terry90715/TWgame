import { useEffect, useRef, useState } from 'react'
import { Game, BUILDINGS, type BuildingType, type HudState } from './game/engine'

const BUILD_ORDER: BuildingType[] = ['house', 'publicHall', 'granary', 'road']

export default function App() {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gameRef = useRef<Game | null>(null)
  const toastTimer = useRef<number>(0)
  const [hud, setHud] = useState<HudState>({ year: 1, month: 1, monthProgress: 0, deerHide: 300 })
  const [selected, setSelected] = useState<BuildingType | null>(null)
  const [toast, setToast] = useState('拖曳移動地圖，點下方建築開始建造')

  useEffect(() => {
    const canvas = canvasRef.current!
    const wrap = wrapRef.current!
    const game = new Game(canvas)
    gameRef.current = game
    game.onHud = setHud
    game.onToast = (msg) => {
      setToast(msg)
      window.clearTimeout(toastTimer.current)
      toastTimer.current = window.setTimeout(() => setToast(''), 2600)
    }
    const fit = () => game.resize(wrap.clientWidth, wrap.clientHeight)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(wrap)
    game.start()
    return () => {
      ro.disconnect()
      game.destroy()
      gameRef.current = null
    }
  }, [])

  const pick = (type: BuildingType) => {
    const next = selected === type ? null : type
    setSelected(next)
    gameRef.current?.setSelected(next)
    setToast(next ? `已選${BUILDINGS[next].name}（${BUILDINGS[next].cost} 鹿皮），點空地預覽` : '')
  }

  return (
    <div className="stage">
      <div className="phone" ref={wrapRef}>
        <canvas ref={canvasRef} className="game-canvas" />

        {/* 上方 HUD：淺底深字高對比 */}
        <header className="hud-top">
          <div className="hud-title">麻豆社 1620s</div>
          <div className="hud-stats">
            <span>第 {hud.year} 年・月圓 {hud.month}</span>
            <span className="moon-track" aria-hidden>
              <span className="moon-fill" style={{ width: `${Math.round(hud.monthProgress * 100)}%` }} />
            </span>
            <span className="hud-deer">鹿皮 {hud.deerHide}</span>
          </div>
        </header>

        {/* 縮放鈕 */}
        <div className="zoom-btns">
          <button type="button" aria-label="放大" onClick={() => gameRef.current?.zoomBy(1.2)}>+</button>
          <button type="button" aria-label="縮小" onClick={() => gameRef.current?.zoomBy(1 / 1.2)}>−</button>
        </div>

        {toast && <div className="toast">{toast}</div>}

        {/* 下方建造列 */}
        <nav className="build-bar">
          {BUILD_ORDER.map((type) => {
            const b = BUILDINGS[type]
            const afford = hud.deerHide >= b.cost
            return (
              <button
                key={type}
                type="button"
                className={`build-btn${selected === type ? ' active' : ''}${afford ? '' : ' poor'}`}
                onClick={() => pick(type)}
              >
                <span className="build-name">{b.name}</span>
                <span className="build-cost">鹿皮 {b.cost}</span>
              </button>
            )
          })}
        </nav>
      </div>
    </div>
  )
}
