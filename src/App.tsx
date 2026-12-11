"use client"

import { useEffect, useState } from "react"
import { languageLabels } from "./i18n"
import { TillProvider, useTill } from "./till"
import type { Language } from "./types"
import { BrandLogo } from "./brand"
import { Customers } from "./views/Customers"
import { Invoices } from "./views/Invoices"
import { Notes } from "./views/Notes"
import { Office } from "./views/Office"
import { Reports } from "./views/Reports"
import { Sell } from "./views/Sell"
import { Settings } from "./views/Settings"
import { Stock } from "./views/Stock"
import { Validate } from "./views/Validate"

type View = "office" | "sell" | "invoices" | "stock" | "customers" | "notes" | "reports" | "validate" | "settings"
type Workspace = "till" | "office"

const tillViews: View[] = ["sell", "invoices", "stock", "customers", "notes", "reports", "validate", "settings"]
const officeViews: View[] = ["office", "stock", "customers", "notes", "reports", "settings"]

export default function App() {
  return (
    <TillProvider>
      <Shell />
    </TillProvider>
  )
}

function Shell() {
  const till = useTill()
  const [workspace, setWorkspace] = useState<Workspace>("till")
  const [view, setView] = useState<View>("sell")
  const [more, setMore] = useState(false)
  const sessionId = till.session?.id
  const sessionRole = till.session?.role
  useEffect(() => {
    if (sessionRole === "manager") {
      setWorkspace("office")
      setView("office")
    } else if (sessionId) {
      setWorkspace("till")
      setView("sell")
    }
  }, [sessionId, sessionRole])
  if (!till.ready) return <main className="boot">Opening the till…</main>
  if (till.error) return <main className="boot">{till.error}</main>
  if (!till.session || !till.settings) return <Login />

  const status = till.online
    ? "Online. Sales stay on this till. Not an EFRIS system."
    : "Offline. Sales stay on this till. Not an EFRIS system."

  const first = till.session.name.trim().split(" ")[0] || till.session.name
  const hour = new Date().getHours()
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"
  const manager = till.session.role === "manager"
  const shown = workspace === "office" ? officeViews : tillViews
  const mobileMain: View[] = workspace === "office" ? ["office", "stock", "customers"] : ["sell", "invoices", "stock"]
  const mobileMore: View[] = workspace === "office"
    ? ["notes", "reports", "settings"]
    : ["customers", "notes", "reports", "validate", "settings"]

  function openWorkspace(next: Workspace) {
    setWorkspace(next)
    setMore(false)
    if (next === "office") setView("office")
    if (next === "till") setView("sell")
  }

  return (
    <div className="shell">
      <aside className="rail">
        <div className="brand">
          <BrandLogo />
        </div>
        <div className="branch">
          <span className="avatar">{till.branch?.short.slice(0, 2)}</span>
          <span className="branch-copy">
            <strong>{till.branch?.name}</strong>
            <small>{till.device?.name ?? "No till"} · {till.session.name}</small>
          </span>
        </div>
        {manager ? (
          <div className="workspace-switch">
            <button type="button" className={workspace === "till" ? "on" : ""} onClick={() => openWorkspace("till")}>Sell</button>
            <button type="button" className={workspace === "office" ? "on" : ""} onClick={() => openWorkspace("office")}>Office</button>
          </div>
        ) : null}
        <nav className="rail-nav">
          {shown.map((item) => (
            <button key={item} className={view === item ? "on" : ""} onClick={() => setView(item)}>
              <NavIcon view={item} />
              <span>{till.t(item)}</span>
            </button>
          ))}
        </nav>
        <div className="rail-foot">
          <span className={till.online ? "banner live" : "banner held"}>{till.online ? "Online" : "Offline"}</span>
          <button className="rail-logout" onClick={() => till.logout()}>{till.t("logout")}</button>
        </div>
      </aside>
      <div className="workspace">
        <header className="greet">
          <div>
            <h1>{view === "sell" || view === "office" ? `${hello}, ${first}` : till.t(view)}</h1>
            <p>{till.branch?.name}{till.device ? ` · ${till.device.name}` : ""}. {status}</p>
          </div>
          <div className="greet-tools">
            <span className={till.sellingOffline ? "banner held" : "banner live"}>
              {till.sellingOffline ? "Offline" : "Online"}
            </span>
            <button className="logout-mobile" onClick={() => till.logout()}>{till.t("logout")}</button>
          </div>
        </header>
        {view === "office" ? <Office onOpenTill={() => openWorkspace("till")} /> : null}
        {view === "sell" ? <Sell /> : null}
        {view === "invoices" ? <Invoices /> : null}
        {view === "stock" ? <Stock /> : null}
        {view === "customers" ? <Customers /> : null}
        {view === "notes" ? <Notes /> : null}
        {view === "reports" ? <Reports /> : null}
        {view === "validate" ? <Validate /> : null}
        {view === "settings" ? <Settings /> : null}
      </div>
      <nav className="bottom-nav">
        {mobileMain.map((item) => (
          <button key={item} className={view === item ? "on" : ""} onClick={() => setView(item)}>
            {till.t(item)}
          </button>
        ))}
        <button className={more ? "on" : ""} onClick={() => setMore((open) => !open)}>
          {till.t("more")}
        </button>
      </nav>
      {more ? (
        <div className="more-sheet">
          {mobileMore.map((item) => (
            <button
              key={item}
              onClick={() => {
                setView(item)
                setMore(false)
              }}
            >
              {till.t(item)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function NavIcon({ view }: { view: View }) {
  const props = {
    width: 18,
    height: 18,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  }
  if (view === "office") {
    return (
      <svg {...props}>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    )
  }
  if (view === "sell") {
    return (
      <svg {...props}>
        <path d="M6 7h12l-1 13H7L6 7z" />
        <path d="M9 7V5a3 3 0 0 1 6 0v2" />
      </svg>
    )
  }
  if (view === "invoices") {
    return (
      <svg {...props}>
        <path d="M7 3h7l5 5v13H7z" />
        <path d="M14 3v5h5M9 13h6M9 17h6" />
      </svg>
    )
  }
  if (view === "stock") {
    return (
      <svg {...props}>
        <path d="M3 8l9-4 9 4-9 4-9-4z" />
        <path d="M3 8v8l9 4 9-4V8" />
        <path d="M12 12v8" />
      </svg>
    )
  }
  if (view === "customers") {
    return (
      <svg {...props}>
        <circle cx="9" cy="8" r="3" />
        <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
        <circle cx="17" cy="9" r="2.2" />
        <path d="M16 19a4.5 4.5 0 0 1 4.5-4" />
      </svg>
    )
  }
  if (view === "notes") {
    return (
      <svg {...props}>
        <path d="M6 3h9l5 5v13H6z" />
        <path d="M15 3v5h5M8 13h8M8 17h5" />
      </svg>
    )
  }
  if (view === "reports") {
    return (
      <svg {...props}>
        <path d="M4 19V5M4 19h16" />
        <path d="M8 16v-4M12 16V8M16 16v-6" />
      </svg>
    )
  }
  if (view === "validate") {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="8" />
        <path d="M8.5 12.5l2.2 2.2 4.8-5" />
      </svg>
    )
  }
  return (
    <svg {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M5.8 5.8l1.6 1.6M16.6 16.6l1.6 1.6M18.2 5.8l-1.6 1.6M7.4 16.6l-1.6 1.6" />
    </svg>
  )
}

function Login() {
  const till = useTill()
  const [username, setUsername] = useState("cashier")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [show, setShow] = useState(false)

  const offline = !till.online

  return (
    <main className="login">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void till.login(username, password).then((message) => setError(message ?? ""))
        }}
      >
        <div className="login-mark">
          <BrandLogo />
        </div>
        <h1>Open the till</h1>
        <p className="login-note">This is a point of sale, not an EFRIS system. Receipts are stored on this machine.</p>
        <div className="login-top">
          <h2>{till.t("login")}</h2>
          <span className={offline ? "banner held" : "banner live"}>{offline ? "Offline" : "Online"}</span>
        </div>
        <label className="login-field">
          <span>{till.t("language")}</span>
          <select
            value={till.settings?.language ?? "en"}
            onChange={(event) => void till.setLanguage(event.target.value as Language)}
          >
            {(Object.keys(languageLabels) as Language[]).map((language) => (
              <option key={language} value={language}>{languageLabels[language]}</option>
            ))}
          </select>
        </label>
        <label className="login-field">
          <span>{till.t("username")}</span>
          <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" />
        </label>
        <label className="login-field">
          <span>{till.t("password")}</span>
          <span className="password">
            <input
              type={show ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password" />
            <button type="button" onClick={() => setShow((value) => !value)}>{show ? "Hide" : "Show"}</button>
          </span>
        </label>
        {error ? <p className="error">{error}</p> : null}
        <button className="primary" type="submit">{till.t("login")}</button>
        <p className="login-hint"><span>Cashier 1234</span><span>Manager 2468</span></p>
      </form>
    </main>
  )
}
