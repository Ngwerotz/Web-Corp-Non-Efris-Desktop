export type Mode = "online" | "offline"
export type Language = "en" | "sw" | "lg"
export type Role = "cashier" | "manager"
export type PayMethod = "cash" | "mtn" | "airtel" | "card" | "credit"
export type InvoiceStatus = "held" | "awaiting_fiscal" | "fiscalised" | "void"
export type NoteKind = "credit" | "debit"
export type NoteStatus = "held" | "awaiting_fiscal" | "fiscalised" | "cancelled"
export type StockInType = "local_purchase" | "import" | "manufacture" | "opening"
export type AdjustmentReason = "expired" | "damaged" | "personal_use" | "raw_materials" | "other"
export type MovementKind = "sale" | "return" | "stock_in" | "adjustment" | "transfer_out" | "transfer_in"

export type Branch = {
  id: string
  name: string
  short: string
  address: string
}

export type CashTill = {
  id: string
  name: string
  code: string
  branchId: string
}

export type User = {
  id: string
  username: string
  name: string
  role: Role
  branchId: string
  passwordHash: string
  active: boolean
}

export type PublicUser = Omit<User, "passwordHash">

export type Product = {
  id: string
  name: string
  barcode: string
  category: string
  unit: string
  price: number
  isService: boolean
  hasExcise: boolean
  stock: Record<string, number>
  active: boolean
}

export type Customer = {
  id: string
  kind: "individual" | "business"
  name: string
  phone: string
  tin: string
  address: string
}

export type InvoiceLine = {
  productId: string
  name: string
  unit: string
  qty: number
  unitPrice: number
  isService: boolean
  lineTotal: number
}

export type Payment = {
  method: PayMethod
  amount: number
  tendered: number
  reference: string
}

export type Invoice = {
  id: string
  number: string
  branchId: string
  branchName: string
  tillId: string
  tillName: string
  tillCode: string
  cashierId: string
  cashierName: string
  customerName: string
  customerTin: string
  lines: InvoiceLine[]
  payment: Payment
  total: number
  status: InvoiceStatus
  fdn: string
  verificationCode: string
  qrUrl: string
  createdAt: string
  fiscalisedAt: string
}

export type Movement = {
  id: string
  productId: string
  productName: string
  branchId: string
  kind: MovementKind
  qty: number
  unitPrice: number
  reason: string
  stockInType: StockInType | ""
  supplierName: string
  supplierTin: string
  ref: string
  createdAt: string
}

export type Note = {
  id: string
  kind: NoteKind
  number: string
  invoiceId: string
  invoiceNumber: string
  amount: number
  reason: string
  returnedStock: boolean
  status: NoteStatus
  fdn: string
  cashierName: string
  branchId: string
  createdAt: string
}

export type Settings = {
  id: "app"
  mode: Mode
  language: Language
  gatewayUrl: string
  gatewayToken: string
  nextInvoice: number
  nextNote: number
  lastSyncAt: string
  lastSyncError: string
}

export type IssueInput = {
  cashier: PublicUser
  branch: Branch
  till: CashTill
  lines: { productId: string; qty: number }[]
  customerName: string
  customerTin: string
  payment: Payment
  offline: boolean
}

export type NoteInput = {
  cashier: PublicUser
  invoiceId: string
  kind: NoteKind
  amount: number
  reason: string
  returnStock: boolean
  offline: boolean
}

export type Snapshot = {
  users: User[]
  branches: Branch[]
  tills: CashTill[]
  products: Product[]
  customers: Customer[]
  invoices: Invoice[]
  movements: Movement[]
  notes: Note[]
  settings: Settings
}
