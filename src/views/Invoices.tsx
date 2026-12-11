import { useState } from "react"
import { stamp, ugx } from "../format"
import { ReceiptPaper } from "../receipt"
import { useTill } from "../till"
import type { Invoice } from "../types"

export function Invoices() {
  const till = useTill()
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<Invoice | null>(null)
  const [error, setError] = useState("")
  const items = till.invoices.filter((invoice) => {
    const haystack = `${invoice.number} ${invoice.customerName} ${invoice.fdn}`.toLowerCase()
    return haystack.includes(query.trim().toLowerCase())
  })

  async function voidSelected() {
    if (!selected) return
    setError("")
    try {
      await till.voidReceipt(selected.id)
      setSelected(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not void the receipt")
    }
  }

  return (
    <section className="page">
      <header className="page-head">
        <h2>{till.t("invoices")}</h2>
        <input placeholder="Number or customer" value={query} onChange={(event) => setQuery(event.target.value)} />
      </header>
      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th>Number</th>
              <th>When</th>
              <th>Customer</th>
              <th>Total</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {items.map((invoice) => (
              <tr key={invoice.id} className="clickable" onClick={() => setSelected(invoice)}>
                <td>{invoice.number}</td>
                <td>{stamp(invoice.createdAt)}</td>
                <td>{invoice.customerName}</td>
                <td>{ugx(invoice.total)}</td>
                <td><StatusText status={invoice.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 ? <p className="muted">No receipts yet.</p> : null}
      </div>
      {selected ? (
        <div className="modal">
          <div className="modal-card">
            <ReceiptPaper
              invoice={selected}
              language={till.settings?.language ?? "en"}
              place={till.branches.find((branch) => branch.id === selected.branchId)?.address}
            />
            {error ? <p className="error">{error}</p> : null}
            <div className="row no-print">
              <button onClick={() => window.print()}>{till.t("print")}</button>
              {till.session?.role === "manager" && selected.status !== "fiscalised" && selected.status !== "void" ? (
                <button className="danger" onClick={() => void voidSelected()}>Void</button>
              ) : null}
              <button className="primary" onClick={() => setSelected(null)}>{till.t("close")}</button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}

export function StatusText({ status }: { status: string }) {
  const till = useTill()
  const label =
    status === "held"
      ? till.t("held")
      : status === "awaiting_fiscal"
        ? till.t("awaiting")
        : status === "fiscalised"
          ? till.t("fiscalised")
          : status === "void" || status === "cancelled"
            ? till.t("voided")
            : status
  return <span className={`status status-${status}`}>{label}</span>
}
