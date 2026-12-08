// Próxima fecha especial: Navidad o el cumpleaños más cercano.
// Solo se usan día y mes (el año de nacimiento no se guarda).

const DAY = 86400000

function nextDate(today, month, day) {
  const y = today.getFullYear()
  const build = (year) => {
    // 29 de febrero en años no bisiestos → 28 de febrero
    const last = new Date(year, month, 0).getDate()
    return new Date(year, month - 1, Math.min(day, last))
  }
  const d = build(y)
  return d < today ? build(y + 1) : d
}

function joinNames(names) {
  if (names.length <= 1) return names[0] || ''
  return names.slice(0, -1).join(', ') + ' y ' + names[names.length - 1]
}

export function nextEvent(members, myId, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const events = [{ date: nextDate(today, 12, 25), kind: 'xmas' }]
  for (const m of members || []) {
    if (m.birth_month && m.birth_day) {
      events.push({ date: nextDate(today, m.birth_month, m.birth_day), kind: 'bday', me: m.id === myId, name: m.display_name })
    }
  }
  const soonest = Math.min(...events.map((e) => e.date.getTime()))
  const todays = events.filter((e) => e.date.getTime() === soonest)
  const days = Math.round((soonest - today.getTime()) / DAY)

  // Si Navidad coincide con un cumpleaños, se muestra el cumpleaños
  const bdays = todays.filter((e) => e.kind === 'bday')
  if (!bdays.length) {
    if (days === 0) return '¡Feliz Navidad!'
    if (days === 1) return 'Mañana es Navidad'
    return `Quedan ${days} días para Navidad`
  }
  const mine = bdays.some((e) => e.me)
  const others = bdays.filter((e) => !e.me).map((e) => e.name)
  let who
  if (mine && !others.length) who = 'tu cumple'
  else if (mine) who = `tu cumple y el de ${joinNames(others)}`
  else who = `el cumple de ${joinNames(others)}`
  if (days === 0) return mine && !others.length ? '¡Feliz cumpleaños! 🎂' : `¡Hoy es ${who}! 🎂`
  if (days === 1) return `Mañana es ${who}`
  return `Quedan ${days} días para ${who}`
}

// ¿Hoy es el cumpleaños de esta persona? (29 de febrero cuenta el 28 en años no bisiestos)
export function isBirthdayToday(member, now = new Date()) {
  if (!member?.birth_month || !member?.birth_day) return false
  const y = now.getFullYear()
  const last = new Date(y, member.birth_month, 0).getDate()
  return now.getMonth() + 1 === member.birth_month && now.getDate() === Math.min(member.birth_day, last)
}

// ¿Su cumpleaños es hoy o dentro de los próximos `days` días? (para la coronita)
export function isBirthdaySoon(member, days = 7, now = new Date()) {
  if (!member?.birth_month || !member?.birth_day) return false
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const next = nextDate(today, member.birth_month, member.birth_day)
  return Math.round((next - today) / DAY) <= days
}
