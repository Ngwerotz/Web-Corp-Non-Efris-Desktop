import { useRef, useState } from "react"
import { qtyLabel, stamp, ugx } from "../format"
import { downloadProductTemplate, readProductFile, type ProductRow } from "../products-sheet"
import { useTill } from "../till"
import type { AdjustmentReason, StockInType } from "../types"

type Tab = "goods" | "in" | "adjust" | "transfer" | "movement"

export function Stock() {
  const till = useTill()
  const [tab, setTab] = useState<Tab>("goods")
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const manager = till.session?.role === "manager"
  const branchId = till.branch?.id ?? ""

  async function run(action: () => Promise<void>, done: string) {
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
      <header className="page-head">
        <h2>{till.t("stock")}</h2>
        <div className="tabs">
          {(["goods", "in", "adjust", "transfer", "movement"] as Tab[]).map((item) => (
            <button key={item} className={tab === item ? "on" : ""} onClick={() => setTab(item)}>
              {item === "goods" ? "Goods" : item === "in" ? "Stock in" : item === "adjust" ? "Adjust" : item === "transfer" ? "Transfer" : "Movement"}
            </button>
          ))}
        </div>
      </header>
      {error ? <p className="error">{error}</p> : null}
      {notice ? <p className="notice">{notice}</p> : null}
      {tab === "goods" ? <Goods manager={manager} onCreate={run} /> : null}
      {tab === "in" ? <StockIn manager={manager} onSave={run} /> : null}
      {tab === "adjust" ? <Adjust manager={manager} onSave={run} /> : null}
      {tab === "transfer" ? <Transfer manager={manager} onSave={run} /> : null}
      {tab === "movement" ? (
        <div className="table-wrap">
          <table className="grid">
            <thead>
              <tr>
                <th>When</th>
                <th>Product</th>
                <th>Kind</th>
                <th>Qty</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {till.movements
                .filter((movement) => movement.branchId === branchId)
                .map((movement) => (
                  <tr key={movement.id}>
                    <td>{stamp(movement.createdAt)}</td>
                    <td>{movement.productName}</td>
                    <td>{movement.kind.replaceAll("_", " ")}</td>
                    <td>{qtyLabel(movement.qty)}</td>
                    <td>{movement.reason}{movement.ref ? ` · ${movement.ref}` : ""}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  )
}

function Goods({
  manager,
  onCreate,
}: {
  manager: boolean
  onCreate: (action: () => Promise<void>, done: string) => Promise<boolean>
}) {
  const till = useTill()
  const [name, setName] = useState("")
  const [barcode, setBarcode] = useState("")
  const [category, setCategory] = useState("Groceries")
  const [unit, setUnit] = useState("pcs")
  const [price, setPrice] = useState("")
  const [openingQty, setOpeningQty] = useState("0")
  const [isService, setIsService] = useState(false)
  const [hasExcise, setHasExcise] = useState(false)
  const branchId = till.branch?.id ?? ""

  return (
    <div className={manager ? "split" : "stack"}>
      {manager ? null : <p className="notice">A manager adds products and stock.</p>}
      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th>Product</th>
              <th>Price</th>
              <th>On hand</th>
            </tr>
          </thead>
          <tbody>
            {till.products.map((product) => (
              <tr key={product.id}>
                <td>
                  {product.name}
                  <small>{product.barcode || product.category}</small>
                </td>
                <td>{ugx(product.price)}</td>
                <td>{product.isService ? "Service" : `${qtyLabel(product.stock[branchId] ?? 0)} ${product.unit}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {manager ? (
        <div className="stack">
        <form
          className="form"
          onSubmit={(event) => {
            event.preventDefault()
            void onCreate(
              () =>
                till.createProduct({
                  name,
                  barcode,
                  category,
                  unit,
                  price: Number(price),
                  isService,
                  hasExcise,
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
          <label>Name<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
          <label>Barcode<input value={barcode} onChange={(event) => setBarcode(event.target.value)} /></label>
          <label>Category<input value={category} onChange={(event) => setCategory(event.target.value)} /></label>
          <label>Unit<input value={unit} onChange={(event) => setUnit(event.target.value)} /></label>
          <label>Unit price<input value={price} onChange={(event) => setPrice(event.target.value)} inputMode="numeric" required /></label>
          <label className="check"><input type="checkbox" checked={isService} onChange={(event) => setIsService(event.target.checked)} /> Service</label>
          <label className="check"><input type="checkbox" checked={hasExcise} onChange={(event) => setHasExcise(event.target.checked)} /> Has excise</label>
          {isService ? null : <label>Opening qty<input value={openingQty} onChange={(event) => setOpeningQty(event.target.value)} inputMode="decimal" /></label>}
          <button className="primary" type="submit">Create product</button>
        </form>
        <ExcelImport
          existingBarcodes={till.products.map((product) => product.barcode)}
          onImport={(rows) =>
            onCreate(
              () => till.importProducts(rows),
              `Imported ${rows.length} product${rows.length === 1 ? "" : "s"}`,
            )
          }
        />
        </div>
      ) : null}
    </div>
  )
}

function ExcelImport({
  existingBarcodes,
  onImport,
}: {
  existingBarcodes: string[]
  onImport: (rows: ProductRow[]) => Promise<boolean>
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState("")
  const [rows, setRows] = useState<ProductRow[]>([])
  const [problems, setProblems] = useState<string[]>([])
  const [reading, setReading] = useState(false)

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault()
        if (!rows.length) return
        void onImport(rows).then((saved) => {
          if (!saved) return
          setRows([])
          setProblems([])
          setFileName("")
          if (inputRef.current) inputRef.current.value = ""
        })
      }}
    >
      <h3>Bulk from Excel</h3>
      <p className="muted">Name and price are required. Barcode, category, unit, opening qty, service, and excise are optional.</p>
      <div className="row">
        <button type="button" onClick={() => void downloadProductTemplate()}>Download template</button>
        <label className="file-pick">
          Choose file
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (!file) return
              setReading(true)
              setFileName(file.name)
              void readProductFile(file, existingBarcodes).then((result) => {
                setRows(result.rows)
                setProblems(result.problems)
                setReading(false)
              })
            }}
          />
        </label>
      </div>
      {fileName ? (
        <p className="muted">
          {reading ? `Reading ${fileName}…` : `${fileName}: ${rows.length} ready`}
        </p>
      ) : null}
      {rows.length ? (
        <ul className="excel-preview">
          {rows.slice(0, 4).map((row) => (
            <li key={`${row.barcode}-${row.name}`}>
              {row.name}
              <span>{ugx(row.price)}</span>
            </li>
          ))}
          {rows.length > 4 ? <li>and {rows.length - 4} more</li> : null}
        </ul>
      ) : null}
      {problems.length ? (
        <ul className="excel-problems">
          {problems.slice(0, 5).map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
          {problems.length > 5 ? <li>and {problems.length - 5} more</li> : null}
        </ul>
      ) : null}
      <button className="primary" type="submit" disabled={!rows.length || reading}>
        {rows.length ? `Import ${rows.length}` : "Import"}
      </button>
    </form>
  )
}

function StockIn({
  manager,
  onSave,
}: {
  manager: boolean
  onSave: (action: () => Promise<void>, done: string) => Promise<boolean>
}) {
  const till = useTill()
  const [productId, setProductId] = useState(till.products.find((product) => !product.isService)?.id ?? "")
  const [qty, setQty] = useState("1")
  const [unitPrice, setUnitPrice] = useState("")
  const [stockInType, setStockInType] = useState<StockInType>("local_purchase")
  const [supplierName, setSupplierName] = useState("")
  const [supplierTin, setSupplierTin] = useState("")
  if (!manager) return <p className="notice">A manager records stock in.</p>
  return (
    <form
      className="form narrow"
      onSubmit={(event) => {
        event.preventDefault()
        const product = till.products.find((item) => item.id === productId)
        void onSave(
          () =>
            till.receiveStock({
              productId,
              qty: Number(qty),
              unitPrice: Number(unitPrice || product?.price || 0),
              stockInType,
              supplierName,
              supplierTin,
            }),
          "Stock received",
        )
      }}
    >
      <ProductSelect value={productId} onChange={setProductId} goodsOnly />
      <label>Quantity<input value={qty} onChange={(event) => setQty(event.target.value)} inputMode="decimal" required /></label>
      <label>Unit cost<input value={unitPrice} onChange={(event) => setUnitPrice(event.target.value)} inputMode="numeric" placeholder="Defaults to selling price" /></label>
      <label>
        Stock in type
        <select value={stockInType} onChange={(event) => setStockInType(event.target.value as StockInType)}>
          <option value="local_purchase">Local purchase</option>
          <option value="import">Import</option>
          <option value="manufacture">Manufacture / assembling</option>
          <option value="opening">Opening stock</option>
        </select>
      </label>
      <label>Supplier name<input value={supplierName} onChange={(event) => setSupplierName(event.target.value)} /></label>
      <label>Supplier TIN<input value={supplierTin} onChange={(event) => setSupplierTin(event.target.value)} inputMode="numeric" /></label>
      <button className="primary" type="submit">Submit stock in</button>
    </form>
  )
}

function Adjust({
  manager,
  onSave,
}: {
  manager: boolean
  onSave: (action: () => Promise<void>, done: string) => Promise<boolean>
}) {
  const till = useTill()
  const [productId, setProductId] = useState(till.products.find((product) => !product.isService)?.id ?? "")
  const [delta, setDelta] = useState("-1")
  const [reason, setReason] = useState<AdjustmentReason>("damaged")
  const [remark, setRemark] = useState("")
  if (!manager) return <p className="notice">A manager adjusts stock.</p>
  return (
    <form
      className="form narrow"
      onSubmit={(event) => {
        event.preventDefault()
        void onSave(() => till.adjust({ productId, delta: Number(delta), reason, remark }), "Adjustment posted")
      }}
    >
      <ProductSelect value={productId} onChange={setProductId} goodsOnly />
      <label>Quantity change<input value={delta} onChange={(event) => setDelta(event.target.value)} inputMode="decimal" required /></label>
      <p className="muted">Use a negative number to reduce stock.</p>
      <label>
        Reason
        <select value={reason} onChange={(event) => setReason(event.target.value as AdjustmentReason)}>
          <option value="expired">Expired goods</option>
          <option value="damaged">Damaged goods</option>
          <option value="personal_use">Personal use</option>
          <option value="raw_materials">Raw materials</option>
          <option value="other">Other</option>
        </select>
      </label>
      <label>Remark<input value={remark} onChange={(event) => setRemark(event.target.value)} /></label>
      <button className="primary" type="submit">Submit adjustment</button>
    </form>
  )
}

function Transfer({
  manager,
  onSave,
}: {
  manager: boolean
  onSave: (action: () => Promise<void>, done: string) => Promise<boolean>
}) {
  const till = useTill()
  const others = till.branches.filter((branch) => branch.id !== till.branch?.id)
  const [productId, setProductId] = useState(till.products.find((product) => !product.isService)?.id ?? "")
  const [toBranchId, setToBranchId] = useState(others[0]?.id ?? "")
  const [qty, setQty] = useState("1")
  if (!manager) return <p className="notice">A manager transfers stock.</p>
  return (
    <form
      className="form narrow"
      onSubmit={(event) => {
        event.preventDefault()
        void onSave(() => till.transfer({ productId, toBranchId, qty: Number(qty) }), "Stock transferred")
      }}
    >
      <ProductSelect value={productId} onChange={setProductId} goodsOnly />
      <label>
        Destination
        <select value={toBranchId} onChange={(event) => setToBranchId(event.target.value)}>
          {others.map((branch) => (
            <option key={branch.id} value={branch.id}>{branch.name}</option>
          ))}
        </select>
      </label>
      <label>Quantity<input value={qty} onChange={(event) => setQty(event.target.value)} inputMode="decimal" required /></label>
      <button className="primary" type="submit">Transfer</button>
    </form>
  )
}

function ProductSelect({
  value,
  onChange,
  goodsOnly,
}: {
  value: string
  onChange: (value: string) => void
  goodsOnly?: boolean
}) {
  const till = useTill()
  const items = till.products.filter((product) => (goodsOnly ? !product.isService : true))
  return (
    <label>
      Product
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {items.map((product) => (
          <option key={product.id} value={product.id}>{product.name}</option>
        ))}
      </select>
    </label>
  )
}
