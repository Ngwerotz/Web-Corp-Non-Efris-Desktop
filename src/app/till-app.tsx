"use client"

import dynamic from "next/dynamic"

const App = dynamic(() => import("../App"), {
  ssr: false,
  loading: () => <main className="boot">Opening the till…</main>,
})

export function TillApp() {
  return <App />
}
