import { useRef, useState } from 'react'

interface FloatText {
  id: number
  x: number
}

export default function App() {
  const [deerSkin, setDeerSkin] = useState(0)
  const [floats, setFloats] = useState<FloatText[]>([])
  const nextId = useRef(0)

  const patrol = () => {
    setDeerSkin((n) => n + 1)
    const id = nextId.current++
    const x = 40 + Math.random() * 20 // 40%–60%，浮動小字位置略有變化
    setFloats((f) => [...f, { id, x }])
    window.setTimeout(() => {
      setFloats((f) => f.filter((item) => item.id !== id))
    }, 900)
  }

  return (
    <main className="app">
      <h1 className="title">麻豆社 1620s（開發測試版 v0.1）</h1>

      <section className="resource" aria-live="polite">
        <span className="resource-label">鹿皮資源</span>
        <span className="resource-value">{deerSkin}</span>
        {floats.map((f) => (
          <span key={f.id} className="float-plus" style={{ left: `${f.x}%` }}>
            +1
          </span>
        ))}
      </section>

      <button type="button" className="patrol-button" onClick={patrol}>
        巡視倒風內海
      </button>
    </main>
  )
}
