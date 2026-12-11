import { useState } from "react"
import { languageLabels } from "../i18n"
import { useTill } from "../till"
import type { Language, Role } from "../types"

export function Settings() {
  const till = useTill()
  const [message, setMessage] = useState("")
  const [username, setUsername] = useState("")
  const [name, setName] = useState("")
  const [password, setPassword] = useState("")
  const [role, setRole] = useState<Role>("cashier")
  const manager = till.session?.role === "manager"

  return (
    <section className="page">
      <header className="page-head">
        <h2>{till.t("settings")}</h2>
      </header>
      <div className={manager ? "split" : "cards"}>
        <form
          className="form"
          onSubmit={(event) => event.preventDefault()}
        >
          <h3>Connection</h3>
          <span className={till.online ? "banner live" : "banner held"}>{till.online ? "Online" : "Offline"}</span>
          <p className="muted">
            This follows the machine. It is online when the network is up, and offline when the network drops. Sales stay on this device either way. This till is not an EFRIS system and receipts are not sent to URA.
          </p>
          <label>
            {till.t("language")}
            <select
              value={till.settings?.language ?? "en"}
              onChange={(event) => void till.setLanguage(event.target.value as Language)}
            >
              {(Object.keys(languageLabels) as Language[]).map((language) => (
                <option key={language} value={language}>{languageLabels[language]}</option>
              ))}
            </select>
          </label>
          {message ? <p className="notice">{message}</p> : null}
          <p className="muted">
            Install this page as an app for a desktop or POS terminal. After one online visit, the till opens without a network.
            The desktop shell is <code>npm run desktop</code>.
          </p>
        </form>
        {manager ? (
          <form
            className="form"
            onSubmit={(event) => {
              event.preventDefault()
              void till.createUser({ username, name, password, role }).then(
                () => {
                  setUsername("")
                  setName("")
                  setPassword("")
                  setMessage("User added")
                },
                (caught: unknown) => setMessage(caught instanceof Error ? caught.message : "Could not add the user"),
              )
            }}
          >
            <h3>Users</h3>
            <ul className="user-list">
              {till.users.map((user) => (
                <li key={user.id}>
                  <span>{user.name} · {user.username} · {user.role}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = window.prompt(`New password for ${user.username}`)
                      if (!next) return
                      void till.resetPassword(user.id, next).then(
                        () => setMessage("Password updated"),
                        (caught: unknown) => setMessage(caught instanceof Error ? caught.message : "Could not update the password"),
                      )
                    }}
                  >
                    Reset
                  </button>
                </li>
              ))}
            </ul>
            <label>Name<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
            <label>Username<input value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
            <label>Password<input value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            <label>
              Role
              <select value={role} onChange={(event) => setRole(event.target.value as Role)}>
                <option value="cashier">Cashier</option>
                <option value="manager">Manager</option>
              </select>
            </label>
            <button className="primary" type="submit">Add user</button>
          </form>
        ) : null}
      </div>
    </section>
  )
}
