// Normaliza lo que la persona pega (a veces viene con texto de WhatsApp alrededor)
export function normalizeUrl(input) {
  const raw = String(input || '').trim()
  if (!raw) return ''
  const found = raw.match(/https?:\/\/[^\s]+/i)?.[0] ?? raw.split(/\s+/)[0]
  const withScheme = /^https?:\/\//i.test(found) ? found : `https://${found}`
  try {
    const u = new URL(withScheme)
    if (!['http:', 'https:'].includes(u.protocol) || !u.hostname.includes('.')) return null
    return u.href.slice(0, 1000)
  } catch {
    return null
  }
}

// Busca la foto y el nombre del producto. Lo hace un servicio externo (microlink.io),
// así nuestro servidor nunca descarga URLs arbitrarias.
export async function fetchPreview(url, signal) {
  const res = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}`, { signal })
  if (!res.ok) return { image: '', title: '' }
  const json = await res.json()
  const img = json?.data?.image?.url
  const title = json?.data?.title
  return {
    image: typeof img === 'string' && img.startsWith('https://') && img.length <= 1000 ? img : '',
    title: typeof title === 'string' ? title.trim().slice(0, 120) : '',
  }
}
