import { useState } from "react"
import { useTill } from "../till"

export function Customers() {
  const till = useTill()
  const [query, setQuery] = useState("")
  const [kind, setKind] = useState<"individual" | "business">("individual")
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [tin, setTin] = useState("")
  const [address, setAddress] = useState("")
  const [error, setError] = useState("")
  const items = till.customers.filter((customer) =>
    `${customer.name} ${customer.phone} ${customer.tin}`.toLowerCase().includes(query.trim().toLowerCase()),
  )

  return (
    <section className="page">
      <header className="page-head">
        <h2>{till.t("customers")}</h2>
        <input placeholder="Search name, phone, or TIN" value={query} onChange={(event) => setQuery(event.target.value)} />
      </header>
      <div className="split">
        <div className="table-wrap">
          <table className="grid">
            <thead>
              <tr>
                <th>Name</th>
                <th>Kind</th>
                <th>Phone</th>
                <th>TIN</th>
              </tr>
            </thead>
            <tbody>
              {items.map((customer) => (
                <tr key={customer.id}>
                  <td>
                    {customer.name}
                    <small>{customer.address}</small>
                  </td>
                  <td>{customer.kind === "business" ? "Business" : "Individual"}</td>
                  <td>{customer.phone}</td>
                  <td>{customer.tin || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form
          className="form"
          onSubmit={(event) => {
            event.preventDefault()
            setError("")
            void till.createCustomer({ kind, name, phone, tin, address }).then(
              () => {
                setName("")
                setPhone("")
                setTin("")
                setAddress("")
              },
              (caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not save"),
            )
          }}
        >
          <h3>New customer</h3>
          <label>
            Kind
            <select value={kind} onChange={(event) => setKind(event.target.value as "individual" | "business")}>
              <option value="individual">Individual</option>
              <option value="business">Business</option>
            </select>
          </label>
          <label>Name<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
          <label>Phone<input value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
          <label>TIN<input value={tin} onChange={(event) => setTin(event.target.value)} inputMode="numeric" /></label>
          <label>Address<input value={address} onChange={(event) => setAddress(event.target.value)} /></label>
          {error ? <p className="error">{error}</p> : null}
          <button className="primary" type="submit">Save customer</button>
        </form>
      </div>
    </section>
  )
}
