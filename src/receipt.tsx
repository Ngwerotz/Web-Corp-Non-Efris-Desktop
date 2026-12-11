import { BrandLogo } from "./brand"
import type { Invoice, Note } from "./types"
import { qtyLabel, stamp, ugx } from "./format"
import { translate, type CopyKey } from "./i18n"
import type { Language, PayMethod } from "./types"

const payLabels: Record<PayMethod, CopyKey> = {
  cash: "cash",
  mtn: "mtn",
  airtel: "airtel",
  card: "card",
  credit: "credit",
}

export function ReceiptPaper({
  invoice,
  language,
  place,
}: {
  invoice: Invoice
  language: Language
  place?: string
}) {
  const change = invoice.payment.method === "cash" ? Math.max(0, invoice.payment.tendered - invoice.total) : 0
  const pay = translate(language, payLabels[invoice.payment.method])
  return (
    <article className="receipt">
      <header>
        <BrandLogo variant="wordmark" />
        <strong className="slip-branch">{invoice.branchName}</strong>
        {place ? <span className="slip-place">{place}</span> : null}
        <div className="slip-number">{invoice.number}</div>
      </header>
      {invoice.status === "void" ? <p className="receipt-void">VOID</p> : null}
      <hr className="slip-rule" />
      <dl className="slip-meta">
        <div>
          <dt>Date</dt>
          <dd>{stamp(invoice.createdAt)}</dd>
        </div>
        {invoice.tillName ? (
          <div>
            <dt>Till</dt>
            <dd>{invoice.tillName}</dd>
          </div>
        ) : null}
        <div>
          <dt>Customer</dt>
          <dd>{invoice.customerName || "Walk-in customer"}</dd>
        </div>
        {invoice.customerTin ? (
          <div>
            <dt>TIN</dt>
            <dd>{invoice.customerTin}</dd>
          </div>
        ) : null}
      </dl>
      <hr className="slip-rule" />
      <table className="slip-lines">
        <thead>
          <tr>
            <th>Item</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lines.map((line) => (
            <tr key={line.productId}>
              <td>
                <span className="slip-name">{line.name}</span>
                <span className="slip-qty">
                  {qtyLabel(line.qty)} {line.unit} × {ugx(line.unitPrice)}
                </span>
              </td>
              <td>{ugx(line.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <hr className="slip-rule" />
      <p className="receipt-total slip-grand">
        <span>Total</span>
        <span>{ugx(invoice.total)}</span>
      </p>
      <dl className="slip-meta">
        <div>
          <dt>Payment</dt>
          <dd>{pay}</dd>
        </div>
        {invoice.payment.reference ? (
          <div>
            <dt>Reference</dt>
            <dd>{invoice.payment.reference}</dd>
          </div>
        ) : null}
        {invoice.payment.method === "cash" ? (
          <>
            <div>
              <dt>Tendered</dt>
              <dd>{ugx(invoice.payment.tendered)}</dd>
            </div>
            <div>
              <dt>Change</dt>
              <dd>{ugx(change)}</dd>
            </div>
          </>
        ) : null}
      </dl>
      <hr className="slip-rule" />
      <p className="slip-thanks">Thank you</p>
      <p className="slip-served">Served by {invoice.cashierName}</p>
      <p className="receipt-pending">Till receipt. This is not an EFRIS document.</p>
    </article>
  )
}

export function NotePaper({ note }: { note: Note }) {
  return (
    <article className="receipt">
      <header>
        <BrandLogo variant="wordmark" />
        <strong className="slip-branch">{note.kind === "credit" ? "Credit note" : "Debit note"}</strong>
        <div className="slip-number">{note.number}</div>
      </header>
      {note.status === "cancelled" ? <p className="receipt-void">CANCELLED</p> : null}
      <hr className="slip-rule" />
      <dl className="slip-meta">
        <div>
          <dt>Date</dt>
          <dd>{stamp(note.createdAt)}</dd>
        </div>
        <div>
          <dt>Against</dt>
          <dd>{note.invoiceNumber}</dd>
        </div>
        <div>
          <dt>Reason</dt>
          <dd>{note.reason}</dd>
        </div>
        <div>
          <dt>Stock</dt>
          <dd>{note.returnedStock ? "Returned" : "Unchanged"}</dd>
        </div>
      </dl>
      <hr className="slip-rule" />
      <p className="receipt-total slip-grand">
        <span>Amount</span>
        <span>{ugx(note.amount)}</span>
      </p>
      <hr className="slip-rule" />
      <p className="slip-served">Served by {note.cashierName}</p>
      <p className="receipt-pending">Till note. This is not an EFRIS document.</p>
    </article>
  )
}
