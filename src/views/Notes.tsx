import { useState } from "react"
import { stamp, ugx } from "../format"
import { NotePaper } from "../receipt"
import { useTill } from "../till"
import { StatusText } from "./Invoices"
import type { Note, NoteKind } from "../types"

export function Notes() {
  const till = useTill()
  const [invoiceId, setInvoiceId] = useState(till.invoices.find((invoice) => invoice.status !== "void")?.id ?? "")
  const [kind, setKind] = useState<NoteKind>("credit")
  const [amount, setAmount] = useState("")
  const [reason, setReason] = useState("")
  const [returnStock, setReturnStock] = useState(false)
  const [error, setError] = useState("")
  const [selected, setSelected] = useState<Note | null>(null)
  const live = till.invoices.filter((invoice) => invoice.status !== "void")

  return (
    <section className="page">
      <header className="page-head">
        <h2>{till.t("notes")}</h2>
      </header>
      <div className="split">
        <div className="table-wrap">
          <table className="grid">
            <thead>
              <tr>
                <th>Number</th>
                <th>Kind</th>
                <th>Receipt</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {till.notes.map((note) => (
                <tr key={note.id} className="clickable" onClick={() => setSelected(note)}>
                  <td>{note.number}</td>
                  <td>{note.kind}</td>
                  <td>{note.invoiceNumber}</td>
                  <td>{ugx(note.amount)}</td>
                  <td><StatusText status={note.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {till.notes.length === 0 ? <p className="muted">No credit or debit notes yet.</p> : null}
        </div>
        <form
          className="form"
          onSubmit={(event) => {
            event.preventDefault()
            setError("")
            void till.createNote({ invoiceId, kind, amount: Number(amount), reason, returnStock }).then(
              () => {
                setAmount("")
                setReason("")
                setReturnStock(false)
              },
              (caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not issue the note"),
            )
          }}
        >
          <h3>Issue a note</h3>
          <label>
            Receipt
            <select value={invoiceId} onChange={(event) => setInvoiceId(event.target.value)}>
              {live.map((invoice) => (
                <option key={invoice.id} value={invoice.id}>
                  {invoice.number} · {ugx(invoice.total)} · {stamp(invoice.createdAt)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Kind
            <select value={kind} onChange={(event) => setKind(event.target.value as NoteKind)}>
              <option value="credit">Credit note</option>
              <option value="debit">Debit note</option>
            </select>
          </label>
          <label>Amount<input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="numeric" required /></label>
          <label>Reason<input value={reason} onChange={(event) => setReason(event.target.value)} required /></label>
          {kind === "credit" ? (
            <label className="check">
              <input type="checkbox" checked={returnStock} onChange={(event) => setReturnStock(event.target.checked)} />
              Return the full quantity to stock
            </label>
          ) : null}
          {error ? <p className="error">{error}</p> : null}
          <button className="primary" type="submit" disabled={!live.length}>Issue note</button>
        </form>
      </div>
      {selected ? (
        <div className="modal">
          <div className="modal-card">
            <NotePaper note={selected} />
            <div className="row no-print">
              {selected.status !== "fiscalised" && selected.status !== "cancelled" ? (
                <button
                  className="danger"
                  onClick={() => {
                    setError("")
                    void till.removeNote(selected.id).then(
                      () => setSelected(null),
                      (caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not cancel"),
                    )
                  }}
                >
                  Cancel note
                </button>
              ) : null}
              <button className="primary" onClick={() => setSelected(null)}>{till.t("close")}</button>
            </div>
            {error ? <p className="error">{error}</p> : null}
          </div>
        </div>
      ) : null}
    </section>
  )
}
