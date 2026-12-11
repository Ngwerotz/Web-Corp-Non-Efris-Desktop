import { useEffect, useMemo, useState } from "react"
import { qtyLabel, ugx } from "../format"
import { ReceiptPaper } from "../receipt"
import { useTill } from "../till"
import type { Invoice, PayMethod } from "../types"

type CartLine = { productId: string; qty: number }

const methods: PayMethod[] = ["cash", "mtn", "airtel", "card", "credit"]

function PayMark({ method }: { method: PayMethod }) {
  if (method === "card") {
    return (
      <span className="pay-mark">
        <img src="/pay/visa.svg" alt="" />
        <img src="/pay/mastercard.svg" alt="" />
      </span>
    )
  }
  if (method === "credit") return null
  if (method === "mtn") {
    return (
      <span className="pay-mark">
        <img className="pay-mtn" src="/pay/mtn.png" alt="" />
      </span>
    )
  }
  return (
    <span className="pay-mark">
      <img src={`/pay/${method}.svg`} alt="" />
    </span>
  )
}

export function Sell() {
  const till = useTill()
  const [query, setQuery] = useState("")
  const [cart, setCart] = useState<CartLine[]>([])
  const [customerId, setCustomerId] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [customerTin, setCustomerTin] = useState("")
  const [method, setMethod] = useState<PayMethod>("cash")
  const [tendered, setTendered] = useState("")
  const [reference, setReference] = useState("")
  const [ticketOpen, setTicketOpen] = useState(false)
  const [preview, setPreview] = useState(false)
  const [issued, setIssued] = useState<Invoice | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return till.products
    return till.products.filter((product) =>
      `${product.name} ${product.barcode} ${product.category}`.toLowerCase().includes(needle),
    )
  }, [query, till.products])

  const detailed = cart.map((line) => {
    const product = till.products.find((item) => item.id === line.productId)
    const unitPrice = product?.price ?? 0
    return { ...line, product, lineTotal: Math.round(unitPrice * line.qty) }
  })
  const total = detailed.reduce((sum, line) => sum + line.lineTotal, 0)
  const stockAt = (productId: string) => {
    const product = till.products.find((item) => item.id === productId)
    if (!product || product.isService || !till.branch) return Infinity
    return product.stock[till.branch.id] ?? 0
  }

  function addProduct(productId: string) {
    const available = stockAt(productId)
    setCart((current) => {
      const existing = current.find((line) => line.productId === productId)
      const nextQty = (existing?.qty ?? 0) + 1
      if (nextQty > available) {
        setError("Not enough stock at this branch")
        return current
      }
      setError("")
      if (!existing) return [...current, { productId, qty: 1 }]
      return current.map((line) => (line.productId === productId ? { ...line, qty: nextQty } : line))
    })
    setTicketOpen(true)
  }

  function setQty(productId: string, qty: number) {
    if (qty <= 0) {
      setCart((current) => current.filter((line) => line.productId !== productId))
      return
    }
    if (qty > stockAt(productId)) {
      setError("Not enough stock at this branch")
      return
    }
    setError("")
    setCart((current) => current.map((line) => (line.productId === productId ? { ...line, qty } : line)))
  }

  function onSearchKey(key: string) {
    if (key !== "Enter") return
    const needle = query.trim().toLowerCase()
    const exact = till.products.find((product) => product.barcode.toLowerCase() === needle)
    const match = exact ?? (filtered.length === 1 ? filtered[0] : undefined)
    if (!match) return
    addProduct(match.id)
    setQuery("")
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "F2") {
        event.preventDefault()
        document.getElementById("till-search")?.focus()
      }
      if (event.key === "F8" && cart.length) {
        event.preventDefault()
        setTicketOpen(true)
        setPreview(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [cart.length])

  function chooseCustomer(id: string) {
    setCustomerId(id)
    const customer = till.customers.find((item) => item.id === id)
    setCustomerName(customer?.name ?? "")
    setCustomerTin(customer?.tin ?? "")
  }

  async function issue() {
    setBusy(true)
    setError("")
    try {
      const invoice = await till.issue({
        lines: cart.map((line) => ({ productId: line.productId, qty: line.qty })),
        customerName,
        customerTin,
        payment: {
          method,
          amount: total,
          tendered: method === "cash" ? Number(tendered || total) : total,
          reference: reference.trim(),
        },
      })
      setCart([])
      setPreview(false)
      setTicketOpen(false)
      setTendered("")
      setReference("")
      setIssued(invoice)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not issue the receipt")
    } finally {
      setBusy(false)
    }
  }

  const cashShort = method === "cash" && tendered !== "" && Number(tendered) < total

  return (
    <section className="sell">
      <div className="catalog">
        <input
          id="till-search"
          className="search"
          autoFocus
          placeholder={till.t("search")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => onSearchKey(event.key)}
        />
        <div className="product-grid">
          {filtered.map((product) => {
            const qty = till.branch ? product.stock[till.branch.id] ?? 0 : 0
            return (
              <button key={product.id} className="product" onClick={() => addProduct(product.id)}>
                <span className="eyebrow">{product.category}</span>
                <span className="product-line">
                  <strong>{product.name}</strong>
                  <span className="price">{ugx(product.price)}</span>
                </span>
                <small>{product.isService ? "Service" : `${qtyLabel(qty)} ${product.unit} on hand`}</small>
              </button>
            )
          })}
        </div>
      </div>
      <aside className={`ticket ${ticketOpen ? "open" : ""}`}>
        <div className="ticket-head">
          <h2>Ticket</h2>
          <button className="text" onClick={() => setTicketOpen(false)}>
            {till.t("close")}
          </button>
        </div>
        <div className="cart-pane">
        {detailed.length === 0 ? <p className="muted">Scan or tap a product.</p> : null}
        <ul className="cart">
          {detailed.map((line) => (
            <li key={line.productId}>
              <div className="product-line">
                <strong>{line.product?.name}</strong>
                <span>{ugx(line.lineTotal)}</span>
              </div>
              <div className="stepper">
                <button onClick={() => setQty(line.productId, line.qty - 1)}>-</button>
                <span>{qtyLabel(line.qty)}</span>
                <button onClick={() => setQty(line.productId, line.qty + 1)}>+</button>
              </div>
            </li>
          ))}
        </ul>
        </div>
        <div className="checkout">
        <label>
          Customer
          <select value={customerId} onChange={(event) => chooseCustomer(event.target.value)}>
            <option value="">{till.t("walkIn")}</option>
            {till.customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.name}
              </option>
            ))}
          </select>
        </label>
        <div className="pair">
          <label>
            Name on receipt
            <input value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder={till.t("walkIn")} />
          </label>
          <label>
            TIN
            <input value={customerTin} onChange={(event) => setCustomerTin(event.target.value)} inputMode="numeric" placeholder="10 digits" />
          </label>
        </div>
        <div className="method-row">
          {methods.map((item) => (
            <button key={item} className={item === method ? "on" : ""} onClick={() => setMethod(item)}>
              <PayMark method={item} />
              <span>{till.t(item)}</span>
            </button>
          ))}
        </div>
        {method === "cash" ? (
          <label>
            Cash received
            <input value={tendered} onChange={(event) => setTendered(event.target.value)} inputMode="numeric" placeholder={String(total)} />
          </label>
        ) : (
          <label>
            Reference
            <input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Optional" />
          </label>
        )}
        {error ? <p className="error">{error}</p> : null}
        <div className="ticket-total">
          <span>Total</span>
          <strong>{ugx(total)}</strong>
        </div>
        <button className="primary" disabled={!cart.length || cashShort} onClick={() => setPreview(true)}>
          {till.t("preview")}
        </button>
        </div>
      </aside>
      <button className="charge-bar" onClick={() => setTicketOpen(true)}>
        <span>
          {cart.reduce((sum, line) => sum + line.qty, 0)} items
        </span>
        <strong>{ugx(total)}</strong>
        <span>{till.t("charge")}</span>
      </button>
      {preview ? (
        <div className="modal">
          <div className="modal-card">
            <h2>{till.t("preview")}</h2>
            <ReceiptPaper
              language={till.settings?.language ?? "en"}
              place={till.branch?.address}
              invoice={{
                id: "preview",
                number: "PREVIEW",
                branchId: till.branch?.id ?? "",
                branchName: till.branch?.name ?? "",
                tillId: till.device?.id ?? "",
                tillName: till.device?.name ?? "",
                tillCode: till.device?.code ?? "",
                cashierId: till.session?.id ?? "",
                cashierName: till.session?.name ?? "",
                customerName: customerName || "Walk-in customer",
                customerTin,
                lines: detailed.map((line) => ({
                  productId: line.productId,
                  name: line.product?.name ?? "",
                  unit: line.product?.unit ?? "",
                  qty: line.qty,
                  unitPrice: line.product?.price ?? 0,
                  isService: line.product?.isService ?? false,
                  lineTotal: line.lineTotal,
                })),
                payment: {
                  method,
                  amount: total,
                  tendered: method === "cash" ? Number(tendered || total) : total,
                  reference,
                },
                total,
                status: till.sellingOffline ? "held" : "awaiting_fiscal",
                fdn: "",
                verificationCode: "",
                qrUrl: "",
                createdAt: new Date().toISOString(),
                fiscalisedAt: "",
              }}
            />
            {error ? <p className="error">{error}</p> : null}
            <div className="row no-print">
              <button onClick={() => setPreview(false)}>{till.t("close")}</button>
              <button className="primary" disabled={busy} onClick={() => void issue()}>
                {busy ? "Issuing…" : till.t("issue")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {issued ? (
        <div className="modal">
          <div className="modal-card">
            <h2>{issued.status === "held" ? till.t("held") : till.t("awaiting")}</h2>
            <ReceiptPaper invoice={issued} language={till.settings?.language ?? "en"} place={till.branch?.address} />
            <div className="row no-print">
              <button onClick={() => window.print()}>{till.t("print")}</button>
              <button className="primary" onClick={() => setIssued(null)}>
                New sale
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}
