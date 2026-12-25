import { useEffect, useMemo, useRef, useState } from 'react'

/*
 * v0.2 開羅風原型
 * 史實內容一律只引用 docs/verified_history/madou_1620s_v1.md（見 RULES.md）。
 * 曬鹿皮架為遊戲設施，非史料記載；成本／產量／獎勵皆為遊戲數值。
 */

const GRID = 5
const CENTER = 12
const TICK_MS = 4000 // 建築產出間隔
const MONTH_MS = 10000 // 每 10 秒過一個月
const PATROL_GAIN = 10
const QUIZ_CORRECT_DEER = 200
const QUIZ_CORRECT_CULTURE = 5
const QUIZ_WRONG_DEER = 30
const QUIZ_WRONG_CULTURE = 1
const SOURCE_LINE =
  '資料來源：中研院民族所數位典藏《西拉雅族的傳統文化》、國家教育研究院《麻豆社事件補充教材》、臺灣原住民族事典《麻豆事件》、國家文化記憶庫《倒風內海故事館》。'

type BuildingId = 'gongxie' | 'house' | 'granary' | 'field' | 'rack'
type Cell = BuildingId | null

interface BuildingDef {
  id: BuildingId
  name: string
  icon: string
  cost: number // 0 = 開局既有、不可建造
  prod: number // 每 tick 產出鹿皮
  desc: string
}

const BUILDINGS: Record<BuildingId, BuildingDef> = {
  gongxie: {
    id: 'gongxie',
    name: '公廨',
    icon: '🏯',
    cost: 0,
    prod: 10,
    desc: '部落共用之大型建築，環堵編竹、前面敞開。平常是未婚少壯男子宿舍，遇大事由 12 位長老召集全社在此議事與分派公差。',
  },
  house: {
    id: 'house',
    name: '主屋（囤）',
    icon: '🛖',
    cost: 100,
    prod: 20,
    desc: '建於約五尺高之泥土台基上，竹木骨架、編竹牆、茅草屋頂狀如「覆舟」，門前設木梯。',
  },
  granary: {
    id: 'granary',
    name: '禾間（穀倉）',
    icon: '🌾',
    cost: 80,
    prod: 10,
    desc: '建於主屋旁，竹木架高離地數尺，用於貯存稻穀防潮防霉。',
  },
  field: {
    id: 'field',
    name: '田寮',
    icon: '⛺',
    cost: 60,
    prod: 10,
    desc: '建於田畔高敞地，農作收割期間供族人休憩寢食。',
  },
  rack: {
    id: 'rack',
    name: '曬鹿皮架',
    icon: '🦌',
    cost: 120,
    prod: 30,
    desc: '遊戲設施（非史料記載）：把巡視得來的鹿皮曬好整理，產量最高。',
  },
}

const BUILDABLE: BuildingId[] = ['house', 'granary', 'field', 'rack']

interface Quiz {
  id: string
  topic: string
  question: string
  options: string[]
  answer: number
  explain: [string, string] // 2 句史實科普，只用史料檔內容
  codexTitle: string
  codexText: string
}

// 題庫嚴格出自 docs/verified_history/madou_1620s_v1.md
const QUIZZES: Quiz[] = [
  {
    id: 'gongxie',
    topic: '公廨功能',
    question: '聚落中央的「公廨」平常是做什麼用的？',
    options: [
      '未婚少壯男子的宿舍，遇大事由 12 位長老召集全社議事',
      '貯存稻穀、防潮防霉的穀倉',
      '世襲酋長住的宮殿',
      '買賣鹿皮的市集',
    ],
    answer: 0,
    explain: [
      '公廨是部落共用之大型建築，環堵編竹、前面敞開，平常是未婚少壯男子宿舍。',
      '部落遇大事時，由 12 位長老召集全社在此議事與分派公差。',
    ],
    codexTitle: '公廨（獨立公共會所）',
    codexText:
      '部落共用之大型建築，環堵編竹、前面敞開。平常是未婚少壯男子宿舍，部落遇大事時由 12 位長老召集全社在此議事與分派公差。',
  },
  {
    id: 'hulu',
    topic: '漆紅壺廬防水用途',
    question: '用鹿脂擦到「瑩赤如漆」的壺廬（葫蘆），有什麼神奇用途？',
    options: [
      '拿來煮水、當鍋子用',
      '裝行李雨行不濕，遇大水可頂在頭上渡河',
      '裝稻穀防潮防霉',
      '敲擊發聲、當樂器用',
    ],
    answer: 1,
    explain: [
      '壺廬以老葫蘆挖空配蓋，用鹿脂反覆擦拭至「瑩赤如漆」。',
      '外出服役或傳遞公文時用來裝行李，雨行不濕，遇大水可頂在頭上渡河。',
    ],
    codexTitle: '隨身防水神器「壺廬」',
    codexText:
      '以老葫蘆挖空配蓋，用鹿脂反覆擦拭至「瑩赤如漆」。外出服役或傳遞公文時用來裝行李，雨行不濕，遇大水可頂在頭上渡河。',
  },
  {
    id: 'house',
    topic: '主屋覆舟與土台特徵',
    question: '西拉雅主屋（囤）最特別的外觀特徵是？',
    options: [
      '石牆瓦頂、蓋成兩層樓',
      '環堵編竹、前面完全敞開',
      '建在約五尺高的泥土台基上，茅草屋頂狀如「覆舟」',
      '挖在地底下的洞穴屋',
    ],
    answer: 2,
    explain: [
      '主屋建於約五尺高之泥土台基上，竹木骨架、編竹牆，茅草屋頂狀如「覆舟」，門前設木梯。',
      '屋距寬鬆，外圍環植刺竹與檳榔樹。',
    ],
    codexTitle: '主屋（囤）',
    codexText:
      '建於約五尺高之泥土台基上，竹木骨架、編竹牆、茅草屋頂狀如「覆舟」，門前設木梯。屋距寬鬆，外圍環植刺竹與檳榔樹。',
  },
  {
    id: 'mada',
    topic: '麻達匝肚與薩豉宜',
    question: '未婚善跑的青年「麻達」，身上的「匝肚」與「薩豉宜」是什麼？',
    options: [
      '匝肚是頭巾，薩豉宜是鞋子',
      '匝肚是竹籐束腰，薩豉宜是戴在手臂、會叮噹響的鐵製品',
      '匝肚是竹編籃子，薩豉宜是葫蘆',
      '匝肚是短上衣，薩豉宜是桶裙',
    ],
    answer: 1,
    explain: [
      '麻達以竹籐束腰稱「匝肚」，頭插雉雞尾毛。',
      '手臂戴鐵鐲與會叮噹響的鐵製「薩豉宜」，留長髮披肩、打赤腳。',
    ],
    codexTitle: '麻達的匝肚與薩豉宜',
    codexText:
      '麻達以竹籐束腰稱「匝肚」，頭插雉雞尾毛，手臂戴鐵鐲與會叮噹響的鐵製「薩豉宜」。留長髮披肩、打赤腳，平常穿黑或白色無袖短衣「籠仔」。',
  },
  {
    id: 'event1629',
    topic: '1629 麻豆事件背景',
    question: '1629 年麻豆事件為什麼爆發？',
    options: [
      '為了爭奪曬鹿皮的地盤',
      '不滿荷蘭東印度公司侵占土地與結盟敵社',
      '因為稻穀歉收、糧食不足',
      '為了慶祝豐收舉辦祭典',
    ],
    answer: 1,
    explain: [
      '麻豆社不滿荷蘭東印度公司侵占土地與結盟敵社，於渡溪（學者考證為灣裡溪／今將軍溪中游）時伏擊荷軍士兵。',
      '1635 年荷軍反攻後，雙方簽訂《麻豆協約》。',
    ],
    codexTitle: '1629 年麻豆事件',
    codexText:
      '麻豆社不滿荷蘭東印度公司侵占土地與結盟敵社，於渡溪（學者考證為灣裡溪／今將軍溪中游）時伏擊荷軍士兵；1635 年荷軍反攻後簽訂《麻豆協約》。',
  },
]

interface FloatText {
  id: number
  cell: number // -1 = 巡視按鈕
  text: string
  x: number
}

function neighbors(idx: number): number[] {
  const r = Math.floor(idx / GRID)
  const c = idx % GRID
  const out: number[] = []
  if (r > 0) out.push(idx - GRID)
  if (r < GRID - 1) out.push(idx + GRID)
  if (c > 0) out.push(idx - 1)
  if (c < GRID - 1) out.push(idx + 1)
  return out
}

interface Combo {
  key: string
  name: string
  cells: [number, number]
}

function findCombos(grid: Cell[]): Combo[] {
  const combos: Combo[] = []
  grid.forEach((cell, i) => {
    if (!cell) return
    for (const j of neighbors(i)) {
      if (j <= i) continue
      const pair = [cell, grid[j]].sort().join('+')
      if (pair === 'granary+house')
        combos.push({ key: `harvest-${i}-${j}`, name: '豐收家園', cells: [i, j] })
      if (pair === 'gongxie+rack')
        combos.push({ key: `hunting-${i}-${j}`, name: '倒風獵場', cells: [i, j] })
    }
  })
  return combos
}

export default function App() {
  const [grid, setGrid] = useState<Cell[]>(() => {
    const g: Cell[] = Array(GRID * GRID).fill(null)
    g[CENTER] = 'gongxie'
    return g
  })
  const [deer, setDeer] = useState(150)
  const [culture, setCulture] = useState(0)
  const [months, setMonths] = useState(1)
  const [selected, setSelected] = useState<BuildingId>('house')
  const [infoCell, setInfoCell] = useState<number | null>(null)
  const [floats, setFloats] = useState<FloatText[]>([])
  const [toast, setToast] = useState<string | null>(null)
  const [view, setView] = useState<'game' | 'codex'>('game')
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [quizResult, setQuizResult] = useState<null | { correct: boolean }>(null)
  const [unlocked, setUnlocked] = useState<Set<string>>(new Set())

  const nextId = useRef(0)
  const quizIdx = useRef(0)
  const gridRef = useRef(grid)
  gridRef.current = grid
  const prevComboKeys = useRef<Set<string>>(new Set())
  const toastTimer = useRef<number | undefined>(undefined)

  const combos = useMemo(() => findCombos(grid), [grid])
  const comboCells = useMemo(() => new Set(combos.flatMap((c) => c.cells)), [combos])

  const showToast = (msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3200)
  }

  const addFloat = (cell: number, text: string) => {
    const id = nextId.current++
    const x = 35 + Math.random() * 30
    setFloats((f) => [...f, { id, cell, text, x }])
    window.setTimeout(() => setFloats((f) => f.filter((t) => t.id !== id)), 1100)
  }

  // 時間：每 10 秒過一個月（月圓計月）
  useEffect(() => {
    const t = window.setInterval(() => setMonths((m) => m + 1), MONTH_MS)
    return () => window.clearInterval(t)
  }, [])

  // 建築自動產出
  useEffect(() => {
    const t = window.setInterval(() => {
      const g = gridRef.current
      const bonusCells = new Set(findCombos(g).flatMap((c) => c.cells))
      let total = 0
      g.forEach((cell, i) => {
        if (!cell) return
        const gain = Math.round(BUILDINGS[cell].prod * (bonusCells.has(i) ? 1.3 : 1))
        total += gain
        addFloat(i, `+${gain}`)
      })
      if (total > 0) setDeer((d) => d + total)
    }, TICK_MS)
    return () => window.clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 相性組合新形成時跳提示（不洗版）
  useEffect(() => {
    const keys = new Set(combos.map((c) => c.key))
    const fresh = combos.filter((c) => !prevComboKeys.current.has(c.key))
    prevComboKeys.current = keys
    if (fresh.length > 0) {
      const names = [...new Set(fresh.map((c) => `【${c.name}】`))].join('、')
      showToast(`相性組合觸發 ${names} 產量 +30%！`)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combos])

  const year = Math.floor((months - 1) / 12) + 1
  const month = ((months - 1) % 12) + 1

  const patrol = () => {
    setDeer((d) => d + PATROL_GAIN)
    addFloat(-1, `+${PATROL_GAIN}`)
  }

  const openQuiz = () => {
    const q = QUIZZES[quizIdx.current % QUIZZES.length]
    quizIdx.current += 1
    setQuiz(q)
    setQuizResult(null)
  }

  const build = (idx: number) => {
    const def = BUILDINGS[selected]
    if (deer < def.cost) {
      showToast(`鹿皮不夠蓋${def.name}（需要 ${def.cost}）`)
      return
    }
    setDeer((d) => d - def.cost)
    setGrid((g) => g.map((c, i) => (i === idx ? selected : c)))
    setInfoCell(idx)
    // 蓋好後觸發歷史問答
    window.setTimeout(openQuiz, 700)
  }

  const onCell = (idx: number) => {
    if (grid[idx]) setInfoCell(idx)
    else build(idx)
  }

  const answerQuiz = (opt: number) => {
    if (!quiz || quizResult) return
    const correct = opt === quiz.answer
    setQuizResult({ correct })
    if (correct) {
      setDeer((d) => d + QUIZ_CORRECT_DEER)
      setCulture((c) => c + QUIZ_CORRECT_CULTURE)
      setUnlocked((u) => new Set(u).add(quiz.id))
    } else {
      setDeer((d) => d + QUIZ_WRONG_DEER)
      setCulture((c) => c + QUIZ_WRONG_CULTURE)
    }
  }

  const info = infoCell !== null && grid[infoCell] ? BUILDINGS[grid[infoCell]!] : null

  return (
    <main className="app">
      <header className="topbar">
        <h1 className="title">麻豆社 1620s <span className="ver">v0.2</span></h1>
        <button type="button" className="visitor-btn" onClick={openQuiz}>
          🧑‍🤝‍🧑 歷史訪客
        </button>
      </header>

      <section className="statusbar" aria-live="polite">
        <div className="stat">
          <span className="stat-label">🌕 時間</span>
          <span className="stat-value">
            第 {year} 年 {month} 月
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">🦌 鹿皮</span>
          <span className="stat-value">{deer}</span>
        </div>
        <div className="stat">
          <span className="stat-label">🏺 文化點數</span>
          <span className="stat-value">{culture}</span>
        </div>
      </section>

      <nav className="tabs">
        <button
          type="button"
          className={view === 'game' ? 'tab active' : 'tab'}
          onClick={() => setView('game')}
        >
          聚落
        </button>
        <button
          type="button"
          className={view === 'codex' ? 'tab active' : 'tab'}
          onClick={() => setView('codex')}
        >
          數位史博館圖鑑（{unlocked.size}/{QUIZZES.length}）
        </button>
      </nav>

      {view === 'game' ? (
        <>
          <section className="map" aria-label="麻豆社聚落地圖">
            {grid.map((cell, i) => (
              <button
                key={i}
                type="button"
                className={[
                  'cell',
                  (Math.floor(i / GRID) + (i % GRID)) % 2 ? 'cell-b' : 'cell-a',
                  cell ? 'filled' : 'empty',
                  comboCells.has(i) ? 'combo' : '',
                  infoCell === i ? 'info' : '',
                ].join(' ')}
                onClick={() => onCell(i)}
                aria-label={cell ? BUILDINGS[cell].name : '空地'}
              >
                {cell && (
                  <>
                    <span className="cell-icon">{BUILDINGS[cell].icon}</span>
                    <span className="cell-name">{BUILDINGS[cell].name}</span>
                  </>
                )}
                {floats
                  .filter((f) => f.cell === i)
                  .map((f) => (
                    <span key={f.id} className="float-plus" style={{ left: `${f.x}%` }}>
                      {f.text}
                    </span>
                  ))}
              </button>
            ))}
          </section>

          {combos.length > 0 && (
            <p className="combo-line">
              相性組合：
              {[...new Set(combos.map((c) => `【${c.name}】`))].join(' ')} 產量 +30%
            </p>
          )}

          {info && (
            <section className="info-box">
              <strong>
                {info.icon} {info.name}
              </strong>
              <span>{info.desc}</span>
              <span className="info-prod">
                每 {TICK_MS / 1000} 秒產 {info.prod} 鹿皮
                {infoCell !== null && comboCells.has(infoCell) ? '（相性加成中 +30%）' : ''}
              </span>
            </section>
          )}

          <section className="buildbar" aria-label="建造選單">
            {BUILDABLE.map((id) => {
              const def = BUILDINGS[id]
              return (
                <button
                  key={id}
                  type="button"
                  className={selected === id ? 'build-btn active' : 'build-btn'}
                  disabled={deer < def.cost}
                  onClick={() => setSelected(id)}
                >
                  <span className="build-icon">{def.icon}</span>
                  <span className="build-name">{def.name}</span>
                  <span className="build-cost">🦌 {def.cost}</span>
                </button>
              )
            })}
          </section>
          <p className="hint">選好建築，點空地就蓋。主屋＋禾間、公廨＋曬鹿皮架相鄰有加成。</p>

          <div className="patrol-wrap">
            <button type="button" className="patrol-button" onClick={patrol}>
              巡視倒風內海 🦌+{PATROL_GAIN}
            </button>
            {floats
              .filter((f) => f.cell === -1)
              .map((f) => (
                <span key={f.id} className="float-plus patrol-float" style={{ left: `${f.x}%` }}>
                  {f.text}
                </span>
              ))}
          </div>
        </>
      ) : (
        <section className="codex">
          {QUIZZES.map((q) => {
            const open = unlocked.has(q.id)
            return (
              <article key={q.id} className={open ? 'codex-entry' : 'codex-entry locked'}>
                <div className="codex-img">{open ? '預留放真實古畫／老照片' : '🔒'}</div>
                <div className="codex-body">
                  <h2>{open ? q.codexTitle : '尚未解鎖'}</h2>
                  <p>
                    {open ? q.codexText : '答對歷史訪客的問題即可解鎖這一則圖鑑。'}
                  </p>
                  {open && <p className="codex-source">{SOURCE_LINE}</p>}
                </div>
              </article>
            )
          })}
        </section>
      )}

      {toast && <div className="toast">{toast}</div>}

      {quiz && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal">
            <p className="quiz-topic">🧑‍🤝‍🧑 歷史訪客提問・{quiz.topic}</p>
            <h2 className="quiz-q">{quiz.question}</h2>
            <div className="quiz-options">
              {quiz.options.map((opt, i) => {
                let cls = 'quiz-opt'
                if (quizResult) {
                  if (i === quiz.answer) cls += ' correct'
                  else cls += ' dim'
                }
                return (
                  <button
                    key={i}
                    type="button"
                    className={cls}
                    disabled={!!quizResult}
                    onClick={() => answerQuiz(i)}
                  >
                    {opt}
                  </button>
                )
              })}
            </div>
            {quizResult && (
              <div className="quiz-result">
                <p className="quiz-reward">
                  {quizResult.correct
                    ? `答對了！🦌 +${QUIZ_CORRECT_DEER}、🏺 +${QUIZ_CORRECT_CULTURE}，圖鑑「${quiz.codexTitle}」解鎖！`
                    : `沒關係，不扣分。安慰獎 🦌 +${QUIZ_WRONG_DEER}、🏺 +${QUIZ_WRONG_CULTURE}。`}
                </p>
                <p>{quiz.explain[0]}</p>
                <p>{quiz.explain[1]}</p>
                <p className="codex-source">{SOURCE_LINE}</p>
                <button type="button" className="modal-close" onClick={() => setQuiz(null)}>
                  繼續經營聚落
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
