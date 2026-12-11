import type {
  AdjustmentReason,
  Branch,
  CashTill,
  Customer,
  Invoice,
  IssueInput,
  Movement,
  Note,
  NoteInput,
  Product,
  PublicUser,
  Settings,
  Snapshot,
  StockInType,
  User,
} from "./types"
import { isTenDigitTin } from "./format"

const DB_NAME = "opentill"
const DB_VERSION = 2

const STORES = [
  "users",
  "branches",
  "tills",
  "products",
  "customers",
  "invoices",
  "movements",
  "notes",
  "settings",
] as const

type StoreName = (typeof STORES)[number]

let opening: Promise<IDBDatabase> | null = null

function openDb() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error("Could not open the till database"))
    })
  }
  return opening
}

function request<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error("Database request failed"))
  })
}

async function withTx<T>(
  names: StoreName[],
  mode: IDBTransactionMode,
  run: (store: (name: StoreName) => IDBObjectStore) => Promise<T>,
) {
  const db = await openDb()
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(names, mode)
    let result: T
    let settled = false
    const finish = (error?: unknown) => {
      if (settled) return
      settled = true
      if (error) reject(error instanceof Error ? error : new Error(String(error)))
      else resolve(result)
    }
    transaction.oncomplete = () => finish()
    transaction.onerror = () => finish(transaction.error ?? new Error("Transaction failed"))
    transaction.onabort = () => finish(transaction.error ?? new Error("Transaction aborted"))
    run((name) => transaction.objectStore(name))
      .then((value) => {
        result = value
      })
      .catch((error: unknown) => {
        try {
          transaction.abort()
        } catch {
          /* already finished or aborted */
        }
        finish(error)
      })
  })
}

async function readAll<T>(store: IDBObjectStore) {
  return request(store.getAll()) as Promise<T[]>
}

export async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

function id() {
  return crypto.randomUUID()
}

const MAIN = "branch-main"
const NAKA = "branch-naka"

export async function ensureSeed() {
  const [cashierHash, managerHash] = await Promise.all([sha256("1234"), sha256("2468")])
  const now = new Date().toISOString()
  const branches: Branch[] = [
    { id: MAIN, name: "Kampala Counter", short: "MAIN", address: "Kampala" },
    { id: NAKA, name: "Nakawa Store", short: "NAKA", address: "Nakawa" },
  ]
  const users: User[] = [
    {
      id: id(),
      username: "cashier",
      name: "Amina Kato",
      role: "cashier",
      branchId: MAIN,
      passwordHash: cashierHash,
      active: true,
    },
    {
      id: id(),
      username: "manager",
      name: "Samuel Okello",
      role: "manager",
      branchId: MAIN,
      passwordHash: managerHash,
      active: true,
    },
  ]
  const catalog: Omit<Product, "id" | "stock">[] = [
    { name: "Sugar 1kg", barcode: "6001001", category: "Groceries", unit: "kg", price: 5000, isService: false, hasExcise: false, active: true },
    { name: "Rice 1kg", barcode: "6001002", category: "Groceries", unit: "kg", price: 4500, isService: false, hasExcise: false, active: true },
    { name: "Cooking oil 1L", barcode: "6001003", category: "Groceries", unit: "L", price: 8000, isService: false, hasExcise: false, active: true },
    { name: "Bread", barcode: "6001004", category: "Groceries", unit: "loaf", price: 2500, isService: false, hasExcise: false, active: true },
    { name: "Milk 1L", barcode: "6001005", category: "Groceries", unit: "L", price: 3200, isService: false, hasExcise: false, active: true },
    { name: "Bar soap", barcode: "6001006", category: "Household", unit: "pcs", price: 1500, isService: false, hasExcise: false, active: true },
    { name: "Water 500ml", barcode: "6001007", category: "Drinks", unit: "btl", price: 1000, isService: false, hasExcise: false, active: true },
    { name: "Matooke", barcode: "6001008", category: "Fresh", unit: "bunch", price: 15000, isService: false, hasExcise: false, active: true },
    { name: "Eggs tray", barcode: "6001009", category: "Fresh", unit: "tray", price: 12000, isService: false, hasExcise: false, active: true },
    { name: "Airtime scratch", barcode: "6001010", category: "Services", unit: "pcs", price: 5000, isService: true, hasExcise: true, active: true },
  ]
  const products: Product[] = catalog.map((item) => ({
    ...item,
    id: id(),
    stock: (item.isService ? {} : { [MAIN]: 40, [NAKA]: 12 }) as Record<string, number>,
  }))
  const customers: Customer[] = [
    {
      id: id(),
      kind: "individual",
      name: "Jane Namukasa",
      phone: "0700000001",
      tin: "",
      address: "Kawempe",
    },
    {
      id: id(),
      kind: "business",
      name: "Kikuubo Traders Ltd",
      phone: "0700000002",
      tin: "1000000001",
      address: "Kikuubo",
    },
  ]
  const settings: Settings = {
    id: "app",
    mode: "offline",
    language: "en",
    gatewayUrl: "",
    gatewayToken: "",
    nextInvoice: 1,
    nextNote: 1,
    lastSyncAt: "",
    lastSyncError: "",
  }
  const movements: Movement[] = products
    .filter((product) => !product.isService)
    .map((product) => ({
      id: id(),
      productId: product.id,
      productName: product.name,
      branchId: MAIN,
      kind: "stock_in" as const,
      qty: 40,
      unitPrice: product.price,
      reason: "Opening stock",
      stockInType: "opening" as const,
      supplierName: "Opening balance",
      supplierTin: "",
      ref: "OPENING",
      createdAt: now,
    }))

  await withTx([...STORES], "readwrite", async (store) => {
    const existing = (await request(store("settings").get("app"))) as Settings | undefined
    if (existing) return
    for (const branch of branches) await request(store("branches").put(branch))
    for (const branch of branches) {
      const register: CashTill = { id: id(), name: "Till 1", code: branch.short, branchId: branch.id }
      await request(store("tills").put(register))
    }
    for (const user of users) await request(store("users").put(user))
    for (const product of products) await request(store("products").put(product))
    for (const customer of customers) await request(store("customers").put(customer))
    for (const movement of movements) await request(store("movements").put(movement))
    await request(store("settings").put(settings))
  })
}

export async function ensureTills() {
  await withTx(["tills", "branches"], "readwrite", async (store) => {
    const existing = await readAll<CashTill>(store("tills"))
    if (existing.length) return
    const branches = await readAll<Branch>(store("branches"))
    for (const branch of branches) {
      const register: CashTill = { id: id(), name: "Till 1", code: branch.short, branchId: branch.id }
      await request(store("tills").put(register))
    }
  })
}

export async function loadAll(): Promise<Snapshot> {
  return withTx([...STORES], "readonly", async (store) => {
    const [users, branches, tills, products, customers, invoices, movements, notes, settingsRows] = await Promise.all([
      readAll<User>(store("users")),
      readAll<Branch>(store("branches")),
      readAll<CashTill>(store("tills")),
      readAll<Product>(store("products")),
      readAll<Customer>(store("customers")),
      readAll<Invoice>(store("invoices")),
      readAll<Movement>(store("movements")),
      readAll<Note>(store("notes")),
      readAll<Settings>(store("settings")),
    ])
    const settings = settingsRows.find((row) => row.id === "app")
    if (!settings) throw new Error("Till settings are missing")
    return { users, branches, tills, products, customers, invoices, movements, notes, settings }
  })
}

export async function authenticate(username: string, password: string) {
  const snapshot = await loadAll()
  const user = snapshot.users.find(
    (item) => item.active && item.username.toLowerCase() === username.trim().toLowerCase(),
  )
  if (!user) return null
  const hash = await sha256(password)
  if (hash !== user.passwordHash) return null
  return toPublic(user)
}

export async function saveSettings(patch: Partial<Settings>) {
  await withTx(["settings"], "readwrite", async (store) => {
    const current = (await request(store("settings").get("app"))) as Settings
    await request(store("settings").put({ ...current, ...patch, id: "app" }))
  })
}

function stockOf(product: Product, branchId: string) {
  return product.stock[branchId] ?? 0
}

function numberFor(short: string, next: number) {
  return `${short}-${String(next).padStart(6, "0")}`
}

export async function issueInvoice(input: IssueInput) {
  if (input.till.branchId !== input.branch.id) throw new Error("This till belongs to another branch")
  if (!input.lines.length) throw new Error("Add at least one item")
  if (input.customerTin && !isTenDigitTin(input.customerTin)) {
    throw new Error("Customer TIN must be 10 digits")
  }
  return withTx(["products", "invoices", "movements", "settings"], "readwrite", async (store) => {
    const settings = (await request(store("settings").get("app"))) as Settings
    const products = (await readAll<Product>(store("products")))
    const byId = new Map(products.map((product) => [product.id, product]))
    const lines = input.lines.map((line) => {
      const product = byId.get(line.productId)
      if (!product || !product.active) throw new Error("A product on this ticket is no longer available")
      if (line.qty <= 0) throw new Error("Quantity must be greater than zero")
      if (!product.isService && line.qty > stockOf(product, input.branch.id)) {
        throw new Error(`${product.name} has ${stockOf(product, input.branch.id)} ${product.unit} left at this branch`)
      }
      return { product, qty: line.qty }
    })
    const now = new Date().toISOString()
    const invoice: Invoice = {
      id: id(),
      number: numberFor(input.till.code, settings.nextInvoice),
      branchId: input.branch.id,
      branchName: input.branch.name,
      tillId: input.till.id,
      tillName: input.till.name,
      tillCode: input.till.code,
      cashierId: input.cashier.id,
      cashierName: input.cashier.name,
      customerName: input.customerName.trim() || "Walk-in customer",
      customerTin: input.customerTin.trim(),
      lines: lines.map(({ product, qty }) => ({
        productId: product.id,
        name: product.name,
        unit: product.unit,
        qty,
        unitPrice: product.price,
        isService: product.isService,
        lineTotal: Math.round(product.price * qty),
      })),
      payment: input.payment,
      total: 0,
      status: input.offline ? "held" : "awaiting_fiscal",
      fdn: "",
      verificationCode: "",
      qrUrl: "",
      createdAt: now,
      fiscalisedAt: "",
    }
    invoice.total = invoice.lines.reduce((sum, line) => sum + line.lineTotal, 0)
    invoice.payment = { ...input.payment, amount: invoice.total }
    if (invoice.payment.method === "cash" && invoice.payment.tendered < invoice.total) {
      throw new Error("Cash received is less than the total")
    }

    for (const line of invoice.lines) {
      if (line.isService) continue
      const product = byId.get(line.productId)
      if (!product) continue
      product.stock = { ...product.stock, [input.branch.id]: stockOf(product, input.branch.id) - line.qty }
      await request(store("products").put(product))
      const movement: Movement = {
        id: id(),
        productId: product.id,
        productName: product.name,
        branchId: input.branch.id,
        kind: "sale",
        qty: -line.qty,
        unitPrice: line.unitPrice,
        reason: "Sale",
        stockInType: "",
        supplierName: "",
        supplierTin: "",
        ref: invoice.number,
        createdAt: now,
      }
      await request(store("movements").put(movement))
    }
    await request(store("invoices").put(invoice))
    await request(store("settings").put({ ...settings, nextInvoice: settings.nextInvoice + 1 }))
    return invoice
  })
}

export async function voidInvoice(invoiceId: string, manager: PublicUser) {
  if (manager.role !== "manager") throw new Error("Only a manager can void a receipt")
  await withTx(["products", "invoices", "movements"], "readwrite", async (store) => {
    const invoice = (await request(store("invoices").get(invoiceId))) as Invoice | undefined
    if (!invoice) throw new Error("Receipt not found")
    if (invoice.status === "fiscalised") {
      throw new Error("This receipt can no longer be voided. Issue a credit note instead.")
    }
    if (invoice.status === "void") throw new Error("This receipt is already void")
    const products = await readAll<Product>(store("products"))
    const byId = new Map(products.map((product) => [product.id, product]))
    const now = new Date().toISOString()
    for (const line of invoice.lines) {
      if (line.isService) continue
      const product = byId.get(line.productId)
      if (!product) continue
      product.stock = { ...product.stock, [invoice.branchId]: stockOf(product, invoice.branchId) + line.qty }
      await request(store("products").put(product))
      const movement: Movement = {
        id: id(),
        productId: product.id,
        productName: product.name,
        branchId: invoice.branchId,
        kind: "return",
        qty: line.qty,
        unitPrice: line.unitPrice,
        reason: "Void",
        stockInType: "",
        supplierName: "",
        supplierTin: "",
        ref: invoice.number,
        createdAt: now,
      }
      await request(store("movements").put(movement))
    }
    await request(store("invoices").put({ ...invoice, status: "void" }))
  })
}

export async function addCustomer(customer: Omit<Customer, "id">) {
  if (!customer.name.trim()) throw new Error("Customer name is required")
  if (customer.tin && !isTenDigitTin(customer.tin)) throw new Error("TIN must be 10 digits")
  const record: Customer = { ...customer, id: id(), name: customer.name.trim(), tin: customer.tin.trim() }
  await withTx(["customers"], "readwrite", async (store) => {
    await request(store("customers").put(record))
  })
  return record
}

export async function addProduct(input: Omit<Product, "id" | "stock" | "active"> & { openingQty: number; branchId: string }) {
  if (!input.name.trim()) throw new Error("Product name is required")
  if (input.price < 0) throw new Error("Price cannot be negative")
  const product: Product = {
    id: id(),
    name: input.name.trim(),
    barcode: input.barcode.trim(),
    category: input.category.trim() || "General",
    unit: input.unit.trim() || "pcs",
    price: Math.round(input.price),
    isService: input.isService,
    hasExcise: input.hasExcise,
    stock: input.isService || input.openingQty <= 0 ? {} : { [input.branchId]: input.openingQty },
    active: true,
  }
  await withTx(["products", "movements"], "readwrite", async (store) => {
    await request(store("products").put(product))
    if (!input.isService && input.openingQty > 0) {
      const movement: Movement = {
        id: id(),
        productId: product.id,
        productName: product.name,
        branchId: input.branchId,
        kind: "stock_in",
        qty: input.openingQty,
        unitPrice: product.price,
        reason: "Opening stock",
        stockInType: "opening",
        supplierName: "",
        supplierTin: "",
        ref: "OPENING",
        createdAt: new Date().toISOString(),
      }
      await request(store("movements").put(movement))
    }
  })
  return product
}

export async function addProducts(
  inputs: Array<Omit<Product, "id" | "stock" | "active"> & { openingQty: number }>,
  branchId: string,
) {
  if (!inputs.length) throw new Error("The file has no products to import")
  await withTx(["products", "movements"], "readwrite", async (store) => {
    const existing = await readAll<Product>(store("products"))
    const barcodes = new Set(existing.map((product) => product.barcode.trim()).filter(Boolean))
    for (const input of inputs) {
      if (!input.name.trim()) throw new Error("A product is missing a name")
      if (input.price < 0) throw new Error(`${input.name} has a negative price`)
      const barcode = input.barcode.trim()
      if (barcode && barcodes.has(barcode)) throw new Error(`Barcode ${barcode} is already on this till`)
      if (barcode) barcodes.add(barcode)
      const product: Product = {
        id: id(),
        name: input.name.trim(),
        barcode,
        category: input.category.trim() || "General",
        unit: input.unit.trim() || "pcs",
        price: Math.round(input.price),
        isService: input.isService,
        hasExcise: input.hasExcise,
        stock: input.isService || input.openingQty <= 0 ? {} : { [branchId]: input.openingQty },
        active: true,
      }
      await request(store("products").put(product))
      if (!input.isService && input.openingQty > 0) {
        const movement: Movement = {
          id: id(),
          productId: product.id,
          productName: product.name,
          branchId,
          kind: "stock_in",
          qty: input.openingQty,
          unitPrice: product.price,
          reason: "Opening stock",
          stockInType: "opening",
          supplierName: "",
          supplierTin: "",
          ref: "OPENING",
          createdAt: new Date().toISOString(),
        }
        await request(store("movements").put(movement))
      }
    }
  })
}

export async function stockIn(input: {
  branchId: string
  productId: string
  qty: number
  unitPrice: number
  stockInType: StockInType
  supplierName: string
  supplierTin: string
}) {
  if (input.qty <= 0) throw new Error("Stock in quantity must be greater than zero")
  if (!input.supplierName.trim() && input.stockInType !== "manufacture") {
    throw new Error("Supplier name is required")
  }
  if (input.supplierTin && !isTenDigitTin(input.supplierTin)) throw new Error("Supplier TIN must be 10 digits")
  await withTx(["products", "movements"], "readwrite", async (store) => {
    const product = (await request(store("products").get(input.productId))) as Product | undefined
    if (!product) throw new Error("Product not found")
    if (product.isService) throw new Error("Services do not take stock")
    product.stock = { ...product.stock, [input.branchId]: stockOf(product, input.branchId) + input.qty }
    await request(store("products").put(product))
    const movement: Movement = {
      id: id(),
      productId: product.id,
      productName: product.name,
      branchId: input.branchId,
      kind: "stock_in",
      qty: input.qty,
      unitPrice: input.unitPrice,
      reason: "Stock in",
      stockInType: input.stockInType,
      supplierName: input.supplierName.trim(),
      supplierTin: input.supplierTin.trim(),
      ref: "",
      createdAt: new Date().toISOString(),
    }
    await request(store("movements").put(movement))
  })
}

export async function adjustStock(input: {
  branchId: string
  productId: string
  delta: number
  reason: AdjustmentReason
  remark: string
}) {
  if (input.delta === 0) throw new Error("Enter a quantity change")
  await withTx(["products", "movements"], "readwrite", async (store) => {
    const product = (await request(store("products").get(input.productId))) as Product | undefined
    if (!product) throw new Error("Product not found")
    if (product.isService) throw new Error("Services do not take stock")
    const next = stockOf(product, input.branchId) + input.delta
    if (next < 0) throw new Error("Adjustment would make stock negative")
    product.stock = { ...product.stock, [input.branchId]: next }
    await request(store("products").put(product))
    const movement: Movement = {
      id: id(),
      productId: product.id,
      productName: product.name,
      branchId: input.branchId,
      kind: "adjustment",
      qty: input.delta,
      unitPrice: product.price,
      reason: input.remark.trim() || input.reason,
      stockInType: "",
      supplierName: "",
      supplierTin: "",
      ref: input.reason,
      createdAt: new Date().toISOString(),
    }
    await request(store("movements").put(movement))
  })
}

export async function transferStock(input: {
  fromBranchId: string
  toBranchId: string
  productId: string
  qty: number
}) {
  if (input.fromBranchId === input.toBranchId) throw new Error("Choose a different branch")
  if (input.qty <= 0) throw new Error("Transfer quantity must be greater than zero")
  await withTx(["products", "movements", "branches"], "readwrite", async (store) => {
    const product = (await request(store("products").get(input.productId))) as Product | undefined
    if (!product || product.isService) throw new Error("Choose a stocked product")
    if (input.qty > stockOf(product, input.fromBranchId)) throw new Error("Not enough stock at this branch")
    const branches = await readAll<Branch>(store("branches"))
    const target = branches.find((branch) => branch.id === input.toBranchId)
    if (!target) throw new Error("Destination branch not found")
    product.stock = {
      ...product.stock,
      [input.fromBranchId]: stockOf(product, input.fromBranchId) - input.qty,
      [input.toBranchId]: stockOf(product, input.toBranchId) + input.qty,
    }
    await request(store("products").put(product))
    const now = new Date().toISOString()
    const outMovement: Movement = {
      id: id(),
      productId: product.id,
      productName: product.name,
      branchId: input.fromBranchId,
      kind: "transfer_out",
      qty: -input.qty,
      unitPrice: product.price,
      reason: `To ${target.name}`,
      stockInType: "",
      supplierName: "",
      supplierTin: "",
      ref: target.short,
      createdAt: now,
    }
    const inMovement: Movement = {
      ...outMovement,
      id: id(),
      branchId: input.toBranchId,
      kind: "transfer_in",
      qty: input.qty,
      reason: "Transfer in",
    }
    await request(store("movements").put(outMovement))
    await request(store("movements").put(inMovement))
  })
}

function openBalance(invoice: Invoice, notes: Note[]) {
  const credits = notes
    .filter((note) => note.invoiceId === invoice.id && note.kind === "credit" && note.status !== "cancelled")
    .reduce((sum, note) => sum + note.amount, 0)
  const debits = notes
    .filter((note) => note.invoiceId === invoice.id && note.kind === "debit" && note.status !== "cancelled")
    .reduce((sum, note) => sum + note.amount, 0)
  return invoice.total - credits + debits
}

export async function issueNote(input: NoteInput) {
  if (input.amount <= 0) throw new Error("Amount must be greater than zero")
  if (!input.reason.trim()) throw new Error("A reason is required")
  return withTx(["notes", "invoices", "products", "movements", "settings"], "readwrite", async (store) => {
    const invoice = (await request(store("invoices").get(input.invoiceId))) as Invoice | undefined
    if (!invoice || invoice.status === "void") throw new Error("Choose a live receipt")
    const notes = await readAll<Note>(store("notes"))
    const remaining = openBalance(invoice, notes)
    if (input.kind === "credit" && input.amount > remaining) {
      throw new Error("Credit note is larger than the open balance")
    }
    const fullCredit = input.kind === "credit" && input.amount === invoice.total && remaining === invoice.total
    if (input.returnStock && !fullCredit) {
      throw new Error("Stock can be returned only on a full credit of the original receipt")
    }
    const settings = (await request(store("settings").get("app"))) as Settings
    const short = invoice.number.split("-")[0] || "TILL"
    const note: Note = {
      id: id(),
      kind: input.kind,
      number: `${input.kind === "credit" ? "CN" : "DN"}-${numberFor(short, settings.nextNote)}`,
      invoiceId: invoice.id,
      invoiceNumber: invoice.number,
      amount: Math.round(input.amount),
      reason: input.reason.trim(),
      returnedStock: Boolean(input.returnStock && fullCredit),
      status: input.offline ? "held" : "awaiting_fiscal",
      fdn: "",
      cashierName: input.cashier.name,
      branchId: invoice.branchId,
      createdAt: new Date().toISOString(),
    }
    if (note.returnedStock) {
      const products = await readAll<Product>(store("products"))
      const byId = new Map(products.map((product) => [product.id, product]))
      for (const line of invoice.lines) {
        if (line.isService) continue
        const product = byId.get(line.productId)
        if (!product) continue
        product.stock = { ...product.stock, [invoice.branchId]: stockOf(product, invoice.branchId) + line.qty }
        await request(store("products").put(product))
        const movement: Movement = {
          id: id(),
          productId: product.id,
          productName: product.name,
          branchId: invoice.branchId,
          kind: "return",
          qty: line.qty,
          unitPrice: line.unitPrice,
          reason: "Credit note",
          stockInType: "",
          supplierName: "",
          supplierTin: "",
          ref: note.number,
          createdAt: note.createdAt,
        }
        await request(store("movements").put(movement))
      }
    }
    await request(store("notes").put(note))
    await request(store("settings").put({ ...settings, nextNote: settings.nextNote + 1 }))
    return note
  })
}

export async function cancelNote(noteId: string) {
  await withTx(["notes", "invoices", "products", "movements"], "readwrite", async (store) => {
    const note = (await request(store("notes").get(noteId))) as Note | undefined
    if (!note) throw new Error("Note not found")
    if (note.status === "fiscalised") {
      throw new Error("This note can no longer be cancelled. Issue a reversing note instead.")
    }
    if (note.status === "cancelled") return
    if (note.returnedStock) {
      const invoice = (await request(store("invoices").get(note.invoiceId))) as Invoice
      const products = await readAll<Product>(store("products"))
      const byId = new Map(products.map((product) => [product.id, product]))
      for (const line of invoice.lines) {
        if (line.isService) continue
        const product = byId.get(line.productId)
        if (!product) continue
        const next = stockOf(product, invoice.branchId) - line.qty
        if (next < 0) throw new Error("Stock from this credit note has already been sold")
        product.stock = { ...product.stock, [invoice.branchId]: next }
        await request(store("products").put(product))
        const movement: Movement = {
          id: id(),
          productId: product.id,
          productName: product.name,
          branchId: invoice.branchId,
          kind: "sale",
          qty: -line.qty,
          unitPrice: line.unitPrice,
          reason: "Credit note cancelled",
          stockInType: "",
          supplierName: "",
          supplierTin: "",
          ref: note.number,
          createdAt: new Date().toISOString(),
        }
        await request(store("movements").put(movement))
      }
    }
    await request(store("notes").put({ ...note, status: "cancelled" }))
  })
}

export async function addBranch(input: { name: string; short: string; address: string }) {
  const name = input.name.trim()
  const short = input.short.trim().toUpperCase().replace(/[^A-Z0-9]/g, "")
  const address = input.address.trim()
  if (!name) throw new Error("Branch name is required")
  if (short.length < 2 || short.length > 6) throw new Error("Use a branch code of 2 to 6 letters")
  await withTx(["branches"], "readwrite", async (store) => {
    const branches = await readAll<Branch>(store("branches"))
    if (branches.some((branch) => branch.short.toUpperCase() === short)) {
      throw new Error(`${short} is already used by another branch`)
    }
    if (branches.some((branch) => branch.name.toLowerCase() === name.toLowerCase())) {
      throw new Error("A branch with that name already exists")
    }
    const branch: Branch = { id: id(), name, short, address }
    await request(store("branches").put(branch))
  })
}

export async function addCashTill(input: { name: string; code: string; branchId: string }) {
  const name = input.name.trim()
  const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "")
  if (!name) throw new Error("Till name is required")
  if (code.length < 2 || code.length > 6) throw new Error("Use a till code of 2 to 6 letters")
  await withTx(["tills", "branches"], "readwrite", async (store) => {
    const branches = await readAll<Branch>(store("branches"))
    if (!branches.some((branch) => branch.id === input.branchId)) throw new Error("Choose a branch for this till")
    const tills = await readAll<CashTill>(store("tills"))
    if (tills.some((item) => item.code === code)) throw new Error(`${code} is already used by another till`)
    const register: CashTill = { id: id(), name, code, branchId: input.branchId }
    await request(store("tills").put(register))
  })
}

export async function addUser(input: {
  username: string
  name: string
  password: string
  role: User["role"]
  branchId: string
}) {
  if (!input.username.trim() || !input.name.trim() || input.password.length < 4) {
    throw new Error("Name, username, and a password of at least 4 characters are required")
  }
  const passwordHash = await sha256(input.password)
  await withTx(["users"], "readwrite", async (store) => {
    const users = await readAll<User>(store("users"))
    if (users.some((user) => user.username.toLowerCase() === input.username.trim().toLowerCase())) {
      throw new Error("That username is already in use")
    }
    const user: User = {
      id: id(),
      username: input.username.trim(),
      name: input.name.trim(),
      role: input.role,
      branchId: input.branchId,
      passwordHash,
      active: true,
    }
    await request(store("users").put(user))
  })
}

export async function setPassword(userId: string, password: string) {
  if (password.length < 4) throw new Error("Use at least 4 characters")
  const passwordHash = await sha256(password)
  await withTx(["users"], "readwrite", async (store) => {
    const user = (await request(store("users").get(userId))) as User | undefined
    if (!user) throw new Error("User not found")
    await request(store("users").put({ ...user, passwordHash }))
  })
}

export type FiscalResult = { fdn?: string; verificationCode?: string; qrUrl?: string }

export async function markFiscalised(kind: "invoice" | "note", recordId: string, result: FiscalResult) {
  const fdn = result.fdn?.trim() ?? ""
  if (!fdn) throw new Error("Gateway did not return a fiscal document number")
  const storeName = kind === "invoice" ? "invoices" : "notes"
  await withTx([storeName], "readwrite", async (store) => {
    const current = (await request(store(storeName).get(recordId))) as Invoice | Note | undefined
    if (!current) throw new Error("Record not found")
    await request(
      store(storeName).put({
        ...current,
        status: "fiscalised",
        fdn,
        ...(kind === "invoice"
          ? {
              verificationCode: result.verificationCode?.trim() ?? "",
              qrUrl: result.qrUrl?.trim() ?? "",
              fiscalisedAt: new Date().toISOString(),
            }
          : {}),
      }),
    )
  })
}

export function toPublic(user: User): PublicUser {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    branchId: user.branchId,
    active: user.active,
  }
}
