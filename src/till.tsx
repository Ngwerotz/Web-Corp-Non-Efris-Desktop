import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import {
  addBranch,
  addCashTill,
  addCustomer,
  addProduct,
  addProducts,
  addUser,
  adjustStock,
  authenticate,
  cancelNote,
  ensureSeed,
  ensureTills,
  issueInvoice,
  issueNote,
  loadAll,
  markFiscalised,
  saveSettings,
  setPassword,
  stockIn,
  transferStock,
  voidInvoice,
  type FiscalResult,
} from "./db"
import { translate, type CopyKey } from "./i18n"
import type { ProductRow } from "./products-sheet"
import type {
  Branch,
  CashTill,
  Customer,
  Invoice,
  IssueInput,
  Language,
  Mode,
  Movement,
  Note,
  NoteInput,
  Product,
  PublicUser,
  Settings,
  StockInType,
  AdjustmentReason,
  User,
} from "./types"

const SESSION_KEY = "opentill.session"
const DEVICE_KEY = "opentill.device"

type Session = PublicUser

type TillValue = {
  ready: boolean
  error: string
  online: boolean
  session: Session | null
  settings: Settings | null
  products: Product[]
  customers: Customer[]
  invoices: Invoice[]
  movements: Movement[]
  notes: Note[]
  users: PublicUser[]
  branches: Branch[]
  tills: CashTill[]
  device: CashTill | null
  branch: Branch | null
  t: (key: CopyKey) => string
  login: (username: string, password: string) => Promise<string | null>
  logout: () => void
  setMode: (mode: Mode) => Promise<void>
  setLanguage: (language: Language) => Promise<void>
  saveGateway: (url: string, token: string) => Promise<void>
  sellingOffline: boolean
  issue: (input: Omit<IssueInput, "cashier" | "branch" | "till" | "offline">) => Promise<Invoice>
  voidReceipt: (invoiceId: string) => Promise<void>
  createCustomer: (customer: Omit<Customer, "id">) => Promise<void>
  createProduct: (input: Omit<Product, "id" | "stock" | "active"> & { openingQty: number }) => Promise<void>
  importProducts: (rows: ProductRow[]) => Promise<void>
  receiveStock: (input: {
    productId: string
    qty: number
    unitPrice: number
    stockInType: StockInType
    supplierName: string
    supplierTin: string
  }) => Promise<void>
  adjust: (input: { productId: string; delta: number; reason: AdjustmentReason; remark: string }) => Promise<void>
  transfer: (input: { toBranchId: string; productId: string; qty: number }) => Promise<void>
  createNote: (input: Omit<NoteInput, "cashier" | "offline">) => Promise<Note>
  removeNote: (noteId: string) => Promise<void>
  createBranch: (input: { name: string; short: string; address: string }) => Promise<void>
  createCashTill: (input: { name: string; code: string; branchId: string }) => Promise<void>
  useThisTill: (tillId: string) => void
  createUser: (input: { username: string; name: string; password: string; role: User["role"]; branchId?: string }) => Promise<void>
  resetPassword: (userId: string, password: string) => Promise<void>
  syncNow: () => Promise<string>
}

const TillContext = createContext<TillValue | null>(null)

export function useTill() {
  const value = useContext(TillContext)
  if (!value) throw new Error("Till is not ready")
  return value
}

async function postFiscal(url: string, token: string, path: string, body: unknown): Promise<FiscalResult> {
  const response = await fetch(`${url.replace(/\/$/, "")}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    const text = await response.text()
    throw new Error(text || `Gateway responded ${response.status}`)
  }
  return (await response.json()) as FiscalResult
}

export function TillProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState("")
  const [online, setOnline] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [movements, setMovements] = useState<Movement[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [users, setUsers] = useState<PublicUser[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [tills, setTills] = useState<CashTill[]>([])
  const [deviceId, setDeviceId] = useState("")

  async function reload() {
    const snapshot = await loadAll()
    setSettings(snapshot.settings)
    setProducts(snapshot.products.filter((product) => product.active).sort((a, b) => a.name.localeCompare(b.name)))
    setCustomers(snapshot.customers.sort((a, b) => a.name.localeCompare(b.name)))
    setInvoices(snapshot.invoices.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
    setMovements(snapshot.movements.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
    setNotes(snapshot.notes.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
    setUsers(
      snapshot.users
        .filter((user) => user.active)
        .map((user) => ({
          id: user.id,
          username: user.username,
          name: user.name,
          role: user.role,
          branchId: user.branchId,
          active: user.active,
        })),
    )
    setBranches(snapshot.branches)
    setTills(snapshot.tills)
    return snapshot
  }

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        await ensureSeed()
        await ensureTills()
        const snapshot = await reload()
        const raw = localStorage.getItem(SESSION_KEY)
        let signedIn: Session | null = null
        if (raw) {
          const saved = JSON.parse(raw) as Session
          const user = snapshot.users.find((item) => item.id === saved.id && item.active)
          if (user) {
            signedIn = {
              id: user.id,
              username: user.username,
              name: user.name,
              role: user.role,
              branchId: user.branchId,
              active: user.active,
            }
          }
        }
        const savedDevice = localStorage.getItem(DEVICE_KEY)
        const known = snapshot.tills.find((item) => item.id === savedDevice)
        const home = snapshot.tills.find((item) => item.branchId === signedIn?.branchId)
        const chosen = known ?? home ?? snapshot.tills[0] ?? null
        if (!cancelled) {
          if (chosen) {
            localStorage.setItem(DEVICE_KEY, chosen.id)
            setDeviceId(chosen.id)
          }
          if (signedIn) setSession(signedIn)
        }
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "The till database could not be opened")
      } finally {
        if (!cancelled) setReady(true)
      }
    })()
    setOnline(navigator.onLine)
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener("online", on)
    window.addEventListener("offline", off)
    return () => {
      cancelled = true
      window.removeEventListener("online", on)
      window.removeEventListener("offline", off)
    }
  }, [])

  useEffect(() => {
    if (!settings) return
    const next: Mode = online ? "online" : "offline"
    if (settings.mode === next) return
    let cancelled = false
    void saveSettings({ mode: next }).then(() => {
      if (!cancelled) return reload()
    })
    return () => {
      cancelled = true
    }
  }, [online, settings])

  const device = tills.find((item) => item.id === deviceId) ?? null
  const branch = branches.find((item) => item.id === (device?.branchId ?? session?.branchId)) ?? null
  const sellingOffline = !online

  const value = useMemo<TillValue>(() => {
    const t = (key: CopyKey) => translate(settings?.language ?? "en", key)
    return {
      ready,
      error,
      online,
      session,
      settings,
      products,
      customers,
      invoices,
      movements,
      notes,
      users,
      branches,
      tills,
      device,
      branch,
      t,
      sellingOffline,
      login: async (username, password) => {
        const user = await authenticate(username, password)
        if (!user) return "Username or password is wrong"
        setSession(user)
        localStorage.setItem(SESSION_KEY, JSON.stringify(user))
        return null
      },
      logout: () => {
        setSession(null)
        localStorage.removeItem(SESSION_KEY)
      },
      setMode: async (mode) => {
        await saveSettings({ mode })
        await reload()
      },
      setLanguage: async (language) => {
        await saveSettings({ language })
        await reload()
      },
      saveGateway: async (gatewayUrl, gatewayToken) => {
        await saveSettings({ gatewayUrl: gatewayUrl.trim(), gatewayToken: gatewayToken.trim() })
        await reload()
      },
      issue: async (input) => {
        if (!session || !branch || !device) throw new Error("Choose the till for this computer")
        const invoice = await issueInvoice({ ...input, cashier: session, branch, till: device, offline: sellingOffline })
        await reload()
        return invoice
      },
      voidReceipt: async (invoiceId) => {
        if (!session) throw new Error("Sign in again")
        await voidInvoice(invoiceId, session)
        await reload()
      },
      createCustomer: async (customer) => {
        await addCustomer(customer)
        await reload()
      },
      createProduct: async (input) => {
        if (!branch) throw new Error("No branch")
        await addProduct({ ...input, branchId: branch.id })
        await reload()
      },
      importProducts: async (rows) => {
        if (!branch) throw new Error("No branch")
        await addProducts(rows, branch.id)
        await reload()
      },
      receiveStock: async (input) => {
        if (!branch) throw new Error("No branch")
        await stockIn({ ...input, branchId: branch.id })
        await reload()
      },
      adjust: async (input) => {
        if (!branch) throw new Error("No branch")
        await adjustStock({ ...input, branchId: branch.id })
        await reload()
      },
      transfer: async (input) => {
        if (!branch) throw new Error("No branch")
        await transferStock({ ...input, fromBranchId: branch.id })
        await reload()
      },
      createNote: async (input) => {
        if (!session) throw new Error("Sign in again")
        const note = await issueNote({ ...input, cashier: session, offline: sellingOffline })
        await reload()
        return note
      },
      removeNote: async (noteId) => {
        await cancelNote(noteId)
        await reload()
      },
      createBranch: async (input) => {
        await addBranch(input)
        await reload()
      },
      createCashTill: async (input) => {
        await addCashTill(input)
        await reload()
      },
      useThisTill: (tillId) => {
        const found = tills.find((item) => item.id === tillId)
        if (!found) return
        localStorage.setItem(DEVICE_KEY, found.id)
        setDeviceId(found.id)
      },
      createUser: async (input) => {
        if (!branch) throw new Error("No branch")
        await addUser({ ...input, branchId: input.branchId || branch.id })
        await reload()
      },
      resetPassword: async (userId, password) => {
        await setPassword(userId, password)
      },
      syncNow: async () => {
        if (!settings) return "Till is still loading"
        if (!navigator.onLine) return "This machine is offline. Reconnect, then sync."
        const gatewayUrl = settings.gatewayUrl.trim()
        if (!gatewayUrl) {
          const message = "Add the fiscal gateway address in Settings. Receipts stay on this till until then."
          await saveSettings({ lastSyncError: message })
          await reload()
          return message
        }
        const pendingInvoices = [...invoices]
          .filter((invoice) => invoice.status === "held" || invoice.status === "awaiting_fiscal")
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        const pendingNotes = [...notes]
          .filter((note) => note.status === "held" || note.status === "awaiting_fiscal")
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        let sent = 0
        try {
          for (const invoice of pendingInvoices) {
            const result = await postFiscal(gatewayUrl, settings.gatewayToken, "/invoices", invoice)
            await markFiscalised("invoice", invoice.id, result)
            sent += 1
          }
          for (const note of pendingNotes) {
            const result = await postFiscal(gatewayUrl, settings.gatewayToken, "/notes", note)
            await markFiscalised("note", note.id, result)
            sent += 1
          }
          await saveSettings({ lastSyncAt: new Date().toISOString(), lastSyncError: "" })
          await reload()
          return sent ? `Synced ${sent} document${sent === 1 ? "" : "s"}.` : "Nothing is waiting to sync."
        } catch (caught) {
          const message = caught instanceof Error ? caught.message : "Sync failed"
          await saveSettings({ lastSyncAt: new Date().toISOString(), lastSyncError: message })
          await reload()
          return sent ? `Synced ${sent}, then stopped: ${message}` : message
        }
      },
    }
  }, [ready, error, online, session, settings, products, customers, invoices, movements, notes, users, branches, tills, device, branch, sellingOffline])

  return <TillContext.Provider value={value}>{children}</TillContext.Provider>
}
