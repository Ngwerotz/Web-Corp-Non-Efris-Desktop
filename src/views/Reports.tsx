import { todayStart, ugx } from "../format"
import { useTill } from "../till"
import type { PayMethod } from "../types"

const methods: PayMethod[] = ["cash", "mtn", "airtel", "card", "credit"]

export function Reports() {
  const till = useTill()
  const start = todayStart()
  const today = till.invoices.filter((invoice) => invoice.status !== "void" && new Date(invoice.createdAt).getTime() >= start)
  const total = today.reduce((sum, invoice) => sum + invoice.total, 0)
  const held = till.invoices.filter((invoice) => invoice.status === "held")
  const heldValue = held.reduce((sum, invoice) => sum + invoice.total, 0)

  return (
    <section className="page">
      <header className="page-head">
        <h2>{till.t("reports")}</h2>
        <button onClick={() => window.print()}>Print Z</button>
      </header>
      <div className="stats">
        <article>
          <span>Today</span>
          <strong>{ugx(total)}</strong>
          <small>{today.length} receipts</small>
        </article>
        <article>
          <span>{till.t("held")}</span>
          <strong>{held.length}</strong>
          <small>{ugx(heldValue)}</small>
        </article>
        <article>
          <span>On this till</span>
          <strong>{till.invoices.filter((invoice) => invoice.status !== "void").length}</strong>
          <small>Not an EFRIS till</small>
        </article>
      </div>
      <div className="report-layout">
      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th>Payment</th>
              <th>Receipts</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {methods.map((method) => {
              const rows = today.filter((invoice) => invoice.payment.method === method)
              const amount = rows.reduce((sum, invoice) => sum + invoice.total, 0)
              return (
                <tr key={method}>
                  <td>{till.t(method)}</td>
                  <td>{rows.length}</td>
                  <td>{ugx(amount)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <article className="receipt z-report">
        <header>
          <img className="logo logo-wordmark" src="/brand/wordmark.png" alt="Web Corporation. Beyond IT" />
          <strong>Z report</strong>
          <div>{till.branch?.name}</div>
          <div>{new Date().toLocaleDateString("en-UG")}</div>
        </header>
        <p>Cashier {till.session?.name}</p>
        {methods.map((method) => {
          const rows = today.filter((invoice) => invoice.payment.method === method)
          const amount = rows.reduce((sum, invoice) => sum + invoice.total, 0)
          return (
            <p key={method} className="receipt-total">
              <span>{till.t(method)}</span>
              <span>{rows.length} · {ugx(amount)}</span>
            </p>
          )
        })}
        <p className="receipt-total">
          <span>Total</span>
          <span>{ugx(total)}</span>
        </p>
        <p className="receipt-pending">
          {today.length} receipts on this till. Not an EFRIS document.
        </p>
      </article>
      </div>
    </section>
  )
}
