import { useState } from "react"
import { qtyLabel, stamp, todayStart, ugx } from "../format"
import { useTill } from "../till"
import type { Role, StockInType } from "../types"

type CreateKind = "branch" | "register" | "product" | "customer" | "user" | "stock"

export function Office({ onOpenTill }: { onOpenTill: () => void }) {
  const till = useTill()
  const [create, setCreate] = useState<CreateKind | null>("product")
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const branchId = till.branch?.id ?? ""
  const start = todayStart()
  const today = till.invoices.filter((invoice) => invoice.status !== "void" && new Date(invoice.createdAt).getTime() >= start)
  const sales = today.reduce((sum, invoice) => sum + invoice.total, 0)
  const goods = till.products.filter((product) => !product.isService)
  const stockValue = goods.reduce((sum, product) => sum + (product.stock[branchId] ?? 0) * product.price, 0)
  const low = goods
    .map((product) => ({ product, qty: product.stock[branchId] ?? 0 }))
    .filter((item) => item.qty <= 5)
    .sort((a, b) => a.qty - b.qty)
  const recent = [...till.invoices].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)

  function toggle(kind: CreateKind) {
    setError("")
    setCreate((current) => (current === kind ? null : kind))
  }

  async function save(action: () => Promise<void>, done: string) {
    setError("")
    setNotice("")
    try {
      await action()
      setNotice(done)
      return true
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save")
      return false
    }
  }

  return (
    <section className="page">
      <header className="page-head office-head">
        <p className="muted">
          {till.device ? `${till.device.name} at ${till.branch?.name}.` : "This computer has no till yet."} A branch is a shop. A till is a register at that shop.
        </p>
        <button type="button" onClick={onOpenTill}>Start selling</button>
      </header>
      {notice ? <p className="notice">{notice}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      <div className="stats office-stats">
        <article>
          <span>Today</span>
          <strong>{ugx(sales)}</strong>
          <small>{today.length} receipts</small>
        </article>
        <article>
          <span>Stock value</span>
          <strong>{ugx(stockValue)}</strong>
          <small>{goods.length} products</small>
        </article>
        <article>
          <span>Customers</span>
          <strong>{till.customers.length}</strong>
          <small>{till.users.length} users</small>
        </article>
        <article>
          <span>Low stock</span>
          <strong>{low.length}</strong>
          <small>5 or fewer on hand</small>
        </article>
      </div>
      <div className="create-grid">
        <button type="button" className={create === "branch" ? "on" : ""} onClick={() => toggle("branch")}>
          <strong>Branch</strong>
          <span>Add a shop. Stock lives here</span>
        </button>
        <button type="button" className={create === "register" ? "on" : ""} onClick={() => toggle("register")}>
          <strong>Till</strong>
          <span>Add a register at a branch</span>
        </button>
        <button type="button" className={create === "product" ? "on" : ""} onClick={() => toggle("product")}>
          <strong>Product</strong>
          <span>Add an item or a service</span>
        </button>
        <button type="button" className={create === "customer" ? "on" : ""} onClick={() => toggle("customer")}>
          <strong>Customer</strong>
          <span>Save a person or a business</span>
        </button>
        <button type="button" className={create === "user" ? "on" : ""} onClick={() => toggle("user")}>
          <strong>User</strong>
          <span>Add a cashier or a manager</span>
        </button>
        <button type="button" className={create === "stock" ? "on" : ""} onClick={() => toggle("stock")}>
          <strong>Stock in</strong>
          <span>Receive goods at this branch</span>
        </button>
      </div>
      {create === "branch" ? <BranchForm onSave={save} /> : null}
      {create === "register" ? <RegisterForm onSave={save} /> : null}
      {create === "product" ? <ProductForm onSave={save} /> : null}
      {create === "customer" ? <CustomerForm onSave={save} /> : null}
      {create === "user" ? <UserForm onSave={save} /> : null}
      {create === "stock" ? <StockForm onSave={save} /> : null}
      <div className="office-layout">
        <div className="table-wrap">
          <table className="grid">
            <thead>
              <tr>
                <th>Latest receipts</th>
                <th>When</th>
                <th>Customer</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((invoice) => (
                <tr key={invoice.id}>
                  <td>{invoice.number}</td>
                  <td>{stamp(invoice.createdAt)}</td>
                  <td>{invoice.customerName}</td>
                  <td>{ugx(invoice.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {recent.length === 0 ? <p className="muted">No receipts yet.</p> : null}
        </div>
        <div className="table-wrap">
          <table className="grid">
            <thead>
              <tr>
                <th>Low stock</th>
                <th>On hand</th>
              </tr>
            </thead>
            <tbody>
              {low.slice(0, 8).map(({ product, qty }) => (
                <tr key={product.id}>
                  <td>{product.name}</td>
                  <td>{qtyLabel(qty)} {product.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {low.length === 0 ? <p className="muted">Nothing is running low.</p> : null}
        </div>
      </div>
    </section>
  )
}

function BranchForm({ onSave }: { onSave: (action: () => Promise<void>, done: string) => Promise<boolean> }) {
  const till = useTill()
  const [name, setName] = useState("")
  const [short, setShort] = useState("")
  const [address, setAddress] = useState("")
  const [codeTouched, setCodeTouched] = useState(false)

  function suggest(value: string) {
    setName(value)
    if (codeTouched) return
    const letters = value.toUpperCase().replace(/[^A-Z0-9]/g, "")
    setShort(letters.slice(0, 4))
  }

  return (
    <form
      className="form office-form"
      onSubmit={(event) => {
        event.preventDefault()
        void onSave(
          () => till.createBranch({ name, short, address }),
          "Branch saved",
        ).then((saved) => {
          if (!saved) return
          setName("")
          setShort("")
          setAddress("")
          setCodeTouched(false)
        })
      }}
    >
      <h3>New branch</h3>
      <ul className="user-list">
        {till.branches.map((branch) => (
          <li key={branch.id}>
            <span>{branch.name} · {branch.short}{branch.address ? ` · ${branch.address}` : ""}</span>
          </li>
        ))}
      </ul>
      <div className="office-fields">
        <label>Name<input value={name} onChange={(event) => suggest(event.target.value)} required /></label>
        <label>
          Code
          <input
            value={short}
            onChange={(event) => {
              setCodeTouched(true)
              setShort(event.target.value.toUpperCase())
            }}
            required
            maxLength={6}
          />
        </label>
        <label>Address<input value={address} onChange={(event) => setAddress(event.target.value)} /></label>
      </div>
      <p className="muted">Stock is counted at the branch. A new branch starts at zero until you receive or transfer goods. Tills are added separately.</p>
      <button className="primary" type="submit">Create branch</button>
    </form>
  )
}

function RegisterForm({ onSave }: { onSave: (action: () => Promise<void>, done: string) => Promise<boolean> }) {
  const till = useTill()
  const [name, setName] = useState("")
  const [code, setCode] = useState("")
  const [branchId, setBranchId] = useState(till.branch?.id ?? till.branches[0]?.id ?? "")
  const [codeTouched, setCodeTouched] = useState(false)

  function suggest(value: string) {
    setName(value)
    if (codeTouched) return
    const letters = value.toUpperCase().replace(/[^A-Z0-9]/g, "")
    setCode(letters.slice(0, 4))
  }

  return (
    <form
      className="form office-form"
      onSubmit={(event) => {
        event.preventDefault()
        void onSave(
          () => till.createCashTill({ name, code, branchId }),
          "Till saved",
        ).then((saved) => {
          if (!saved) return
          setName("")
          setCode("")
          setCodeTouched(false)
        })
      }}
    >
      <h3>New till</h3>
      <label>
        This computer
        <select value={till.device?.id ?? ""} onChange={(event) => till.useThisTill(event.target.value)}>
          {till.tills.map((item) => {
            const shop = till.branches.find((branch) => branch.id === item.branchId)
            return <option key={item.id} value={item.id}>{item.name} · {shop?.name ?? "Branch"}</option>
          })}
        </select>
      </label>
      <ul className="user-list">
        {till.tills.map((item) => {
          const shop = till.branches.find((branch) => branch.id === item.branchId)
          const here = item.id === till.device?.id
          return (
            <li key={item.id}>
              <span>{item.name} · {item.code} · {shop?.name ?? "Branch"}{here ? " · this computer" : ""}</span>
            </li>
          )
        })}
      </ul>
      <div className="office-fields">
        <label>Name<input value={name} onChange={(event) => suggest(event.target.value)} placeholder="Till 2" required /></label>
        <label>
          Code
          <input
            value={code}
            onChange={(event) => {
              setCodeTouched(true)
              setCode(event.target.value.toUpperCase())
            }}
            required
            maxLength={6}
          />
        </label>
        <label>
          Branch
          <select value={branchId} onChange={(event) => setBranchId(event.target.value)}>
            {till.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>{branch.name}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted">The code is printed on this register’s receipts. Selling on this computer uses the till selected above, and stock comes from that till’s branch.</p>
      <button className="primary" type="submit">Create till</button>
    </form>
  )
}

function ProductForm({ onSave }: { onSave: (action: () => Promise<void>, done: string) => Promise<boolean> }) {
  const till = useTill()
  const [name, setName] = useState("")
  const [barcode, setBarcode] = useState("")
  const [category, setCategory] = useState("Groceries")
  const [unit, setUnit] = useState("pcs")
  const [price, setPrice] = useState("")
  const [openingQty, setOpeningQty] = useState("0")
  const [isService, setIsService] = useState(false)
  return (
    <form
      className="form office-form"
      onSubmit={(event) => {
        event.preventDefault()
        void onSave(
          () => till.createProduct({
            name,
            barcode,
            category,
            unit,
            price: Number(price),
            isService,
            hasExcise: false,
            openingQty: Number(openingQty || 0),
          }),
          "Product saved",
        ).then((saved) => {
          if (!saved) return
          setName("")
          setBarcode("")
          setPrice("")
        })
      }}
    >
      <h3>New product</h3>
      <div className="office-fields">
        <label>Name<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
        <label>Barcode<input value={barcode} onChange={(event) => setBarcode(event.target.value)} /></label>
        <label>Category<input value={category} onChange={(event) => setCategory(event.target.value)} /></label>
        <label>Unit<input value={unit} onChange={(event) => setUnit(event.target.value)} /></label>
        <label>Unit price<input value={price} onChange={(event) => setPrice(event.target.value)} inputMode="numeric" required /></label>
        {isService ? null : <label>Opening qty<input value={openingQty} onChange={(event) => setOpeningQty(event.target.value)} inputMode="decimal" /></label>}
      </div>
      <label className="check"><input type="checkbox" checked={isService} onChange={(event) => setIsService(event.target.checked)} /> Service</label>
      <button className="primary" type="submit">Create product</button>
    </form>
  )
}

function CustomerForm({ onSave }: { onSave: (action: () => Promise<void>, done: string) => Promise<boolean> }) {
  const till = useTill()
  const [kind, setKind] = useState<"individual" | "business">("individual")
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [tin, setTin] = useState("")
  const [address, setAddress] = useState("")
  return (
    <form
      className="form office-form"
      onSubmit={(event) => {
        event.preventDefault()
        void onSave(
          () => till.createCustomer({ kind, name, phone, tin, address }),
          "Customer saved",
        ).then((saved) => {
          if (!saved) return
          setName("")
          setPhone("")
          setTin("")
          setAddress("")
        })
      }}
    >
      <h3>New customer</h3>
      <div className="office-fields">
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
      </div>
      <button className="primary" type="submit">Save customer</button>
    </form>
  )
}

function UserForm({ onSave }: { onSave: (action: () => Promise<void>, done: string) => Promise<boolean> }) {
  const till = useTill()
  const [name, setName] = useState("")
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [role, setRole] = useState<Role>("cashier")
  const [branchId, setBranchId] = useState(till.branch?.id ?? "")
  return (
    <form
      className="form office-form"
      onSubmit={(event) => {
        event.preventDefault()
        void onSave(
          () => till.createUser({ username, name, password, role, branchId }),
          "User added",
        ).then((saved) => {
          if (!saved) return
          setName("")
          setUsername("")
          setPassword("")
        })
      }}
    >
      <h3>New user</h3>
      <div className="office-fields">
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
        <label>
          Branch
          <select value={branchId} onChange={(event) => setBranchId(event.target.value)}>
            {till.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>{branch.name}</option>
            ))}
          </select>
        </label>
      </div>
      <button className="primary" type="submit">Add user</button>
    </form>
  )
}

function StockForm({ onSave }: { onSave: (action: () => Promise<void>, done: string) => Promise<boolean> }) {
  const till = useTill()
  const goods = till.products.filter((product) => !product.isService)
  const [productId, setProductId] = useState(goods[0]?.id ?? "")
  const [qty, setQty] = useState("1")
  const [unitPrice, setUnitPrice] = useState("")
  const [stockInType, setStockInType] = useState<StockInType>("local_purchase")
  const [supplierName, setSupplierName] = useState("")
  return (
    <form
      className="form office-form"
      onSubmit={(event) => {
        event.preventDefault()
        const product = till.products.find((item) => item.id === productId)
        void onSave(
          () => till.receiveStock({
            productId,
            qty: Number(qty),
            unitPrice: Number(unitPrice || product?.price || 0),
            stockInType,
            supplierName,
            supplierTin: "",
          }),
          "Stock received",
        )
      }}
    >
      <h3>Stock in</h3>
      <div className="office-fields">
        <label>
          Product
          <select value={productId} onChange={(event) => setProductId(event.target.value)}>
            {goods.map((product) => (
              <option key={product.id} value={product.id}>{product.name}</option>
            ))}
          </select>
        </label>
        <label>Quantity<input value={qty} onChange={(event) => setQty(event.target.value)} inputMode="decimal" required /></label>
        <label>Unit cost<input value={unitPrice} onChange={(event) => setUnitPrice(event.target.value)} inputMode="numeric" placeholder="Selling price if blank" /></label>
        <label>
          Source
          <select value={stockInType} onChange={(event) => setStockInType(event.target.value as StockInType)}>
            <option value="local_purchase">Local purchase</option>
            <option value="import">Import</option>
            <option value="manufacture">Manufacture</option>
            <option value="opening">Opening stock</option>
          </select>
        </label>
        <label>Supplier<input value={supplierName} onChange={(event) => setSupplierName(event.target.value)} /></label>
      </div>
      <button className="primary" type="submit" disabled={!productId}>Receive stock</button>
    </form>
  )
}
