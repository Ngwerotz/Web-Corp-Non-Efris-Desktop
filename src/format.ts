export function ugx(value: number) {
  return `UGX ${Math.round(value).toLocaleString("en-UG")}`
}

export function qtyLabel(value: number) {
  if (Number.isInteger(value)) return String(value)
  return value.toLocaleString("en-UG", { maximumFractionDigits: 3 })
}

export function stamp(iso: string) {
  if (!iso) return "—"
  return new Date(iso).toLocaleString("en-UG", {
    dateStyle: "medium",
    timeStyle: "short",
  })
}

export function todayStart() {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

export function isTenDigitTin(value: string) {
  return /^\d{10}$/.test(value.trim())
}
