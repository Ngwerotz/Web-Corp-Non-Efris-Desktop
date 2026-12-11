export type ProductRow = {
  name: string
  barcode: string
  category: string
  unit: string
  price: number
  openingQty: number
  isService: boolean
  hasExcise: boolean
}

export type SheetResult = {
  rows: ProductRow[]
  problems: string[]
}

const NAME = new Set(["name", "product", "product name", "item"])
const BARCODE = new Set(["barcode", "sku", "code"])
const CATEGORY = new Set(["category", "group"])
const UNIT = new Set(["unit", "uom"])
const PRICE = new Set(["price", "unit price", "selling price"])
const QTY = new Set(["opening qty", "opening quantity", "qty", "quantity", "stock", "on hand"])
const SERVICE = new Set(["service", "is service"])
const EXCISE = new Set(["excise", "has excise"])

type Field = "name" | "barcode" | "category" | "unit" | "price" | "qty" | "service" | "excise"

function heading(value: unknown) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
}

function fieldFor(value: unknown): Field | null {
  const text = heading(value)
  if (NAME.has(text)) return "name"
  if (BARCODE.has(text)) return "barcode"
  if (CATEGORY.has(text)) return "category"
  if (UNIT.has(text)) return "unit"
  if (PRICE.has(text)) return "price"
  if (QTY.has(text)) return "qty"
  if (SERVICE.has(text)) return "service"
  if (EXCISE.has(text)) return "excise"
  return null
}

function text(value: unknown) {
  if (value == null) return ""
  if (value instanceof Date) return ""
  return String(value).trim()
}

function amount(value: unknown) {
  if (typeof value === "number") return value
  const raw = text(value).replace(/,/g, "").replace(/[^\d.]/g, "")
  if (!raw) return Number.NaN
  return Number(raw)
}

function flag(value: unknown) {
  const raw = heading(value)
  return raw === "yes" || raw === "y" || raw === "true" || raw === "1"
}

function parseCsv(source: string) {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  const input = source.replace(/^\uFEFF/, "")
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index]
    if (quoted) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          cell += '"'
          index += 1
        } else {
          quoted = false
        }
      } else {
        cell += char
      }
      continue
    }
    if (char === '"') {
      quoted = true
    } else if (char === ",") {
      row.push(cell)
      cell = ""
    } else if (char === "\n") {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else if (char !== "\r") {
      cell += char
    }
  }
  row.push(cell)
  if (row.some((item) => item.trim())) rows.push(row)
  return rows
}

export function rowsFromGrid(grid: unknown[][], existingBarcodes: string[]): SheetResult {
  let headerIndex = -1
  let columns = new Map<Field, number>()
  for (let index = 0; index < Math.min(grid.length, 15); index += 1) {
    const mapped = new Map<Field, number>()
    for (let column = 0; column < (grid[index]?.length ?? 0); column += 1) {
      const field = fieldFor(grid[index][column])
      if (field && !mapped.has(field)) mapped.set(field, column)
    }
    if (mapped.has("name") && mapped.has("price")) {
      headerIndex = index
      columns = mapped
      break
    }
  }
  if (headerIndex < 0) {
    return {
      rows: [],
      problems: ["The first row needs Name and Price columns. Download the template and keep that header."],
    }
  }

  const taken = new Set(existingBarcodes.map((code) => code.trim()).filter(Boolean))
  const rows: ProductRow[] = []
  const problems: string[] = []
  for (let index = headerIndex + 1; index < grid.length; index += 1) {
    const line = grid[index] ?? []
    const read = (field: Field) => {
      const column = columns.get(field)
      return column == null ? "" : line[column]
    }
    const name = text(read("name"))
    const barcode = text(read("barcode"))
    const category = text(read("category"))
    const unit = text(read("unit"))
    const price = amount(read("price"))
    const qty = amount(read("qty"))
    const service = flag(read("service"))
    const excise = flag(read("excise"))
    const blank = !name && !barcode && !category && !unit && !text(read("price")) && !text(read("qty"))
    if (blank) continue
    const where = `Row ${index + 1}`
    if (!name) {
      problems.push(`${where}: name is missing`)
      continue
    }
    if (!Number.isFinite(price) || price < 0) {
      problems.push(`${where}: ${name} needs a price of 0 or more`)
      continue
    }
    if (!service && Number.isFinite(qty) && qty < 0) {
      problems.push(`${where}: ${name} has a negative opening quantity`)
      continue
    }
    if (barcode && taken.has(barcode)) {
      problems.push(`${where}: barcode ${barcode} is already used`)
      continue
    }
    if (barcode) taken.add(barcode)
    rows.push({
      name,
      barcode,
      category,
      unit,
      price,
      openingQty: service || !Number.isFinite(qty) ? 0 : qty,
      isService: service,
      hasExcise: excise,
    })
  }
  if (!rows.length && !problems.length) problems.push("The sheet has a header and no products.")
  return { rows, problems }
}

export async function readProductFile(file: File, existingBarcodes: string[]) {
  const lower = file.name.toLowerCase()
  if (lower.endsWith(".csv")) return rowsFromGrid(parseCsv(await file.text()), existingBarcodes)
  if (!lower.endsWith(".xlsx")) {
    return { rows: [], problems: ["Use an .xlsx file, or a .csv saved from Excel."] }
  }
  try {
    const { readSheet } = await import("read-excel-file/browser")
    const grid = await readSheet(file)
    return rowsFromGrid(grid, existingBarcodes)
  } catch {
    return { rows: [], problems: ["That Excel file could not be read. Save it again as .xlsx and retry."] }
  }
}

export async function downloadProductTemplate() {
  const writeXlsxFile = (await import("write-excel-file/browser")).default
  const blob = await writeXlsxFile(
    [
      ["Name", "Barcode", "Category", "Unit", "Price", "Opening qty", "Service", "Excise"],
      ["Sugar 1kg", "6150000000011", "Groceries", "kg", 5000, 10, "No", "No"],
    ],
    {
      sheet: "Products",
      columns: [
        { width: 24 },
        { width: 18 },
        { width: 16 },
        { width: 10 },
        { width: 12 },
        { width: 14 },
        { width: 12 },
        { width: 12 },
      ],
    },
  ).toBlob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = "web-corporation-products.xlsx"
  link.click()
  URL.revokeObjectURL(url)
}
