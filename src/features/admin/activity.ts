const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" })
export function dayOf(value: string | Date) {
  return calendar.format(new Date(value))
}

export function daysBefore(day: string, offset: number) {
  return new Date(Date.parse(day) - offset * 86_400_000).toISOString().slice(0, 10)
}
