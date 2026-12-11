import { useState } from "react"
import { ReceiptPaper } from "../receipt"
import { useTill } from "../till"

export function Validate() {
  const till = useTill()
  const [value, setValue] = useState("")
  const [searched, setSearched] = useState(false)
  const needle = value.trim().toLowerCase()
  const matches = searched
    ? till.invoices.filter(
        (invoice) =>
          invoice.fdn.toLowerCase() === needle ||
          invoice.number.toLowerCase() === needle ||
          invoice.verificationCode.toLowerCase() === needle,
      )
    : []

  return (
    <section className="page">
      <header className="page-head">
        <h2>{till.t("validate")}</h2>
      </header>
      <form
        className="form narrow"
        onSubmit={(event) => {
          event.preventDefault()
          setSearched(true)
        }}
      >
        <label>
          Receipt number
          <input value={value} onChange={(event) => setValue(event.target.value)} autoFocus />
        </label>
        <button className="primary" type="submit">Check this till</button>
      </form>
      {searched && matches.length === 0 ? (
        <p className="muted">Nothing on this till matches that number.</p>
      ) : null}
      {matches.map((invoice) => (
        <ReceiptPaper
          key={invoice.id}
          invoice={invoice}
          language={till.settings?.language ?? "en"}
          place={till.branches.find((branch) => branch.id === invoice.branchId)?.address}
        />
      ))}
    </section>
  )
}
