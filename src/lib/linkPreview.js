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

const ML_HOST = /(^|\.)mercadoli(b|v)re\.(cl|com|com\.ar|com\.mx|com\.co|com\.pe|com\.uy|com\.br|com\.ve|com\.ec)$/i

function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase() } catch { return '' }
}

// Muchas tiendas bloquean la lectura automática y entregan su logo en vez del producto
export function isGenericImage(pageUrl, imageUrl) {
  if (!imageUrl) return true
  if (/logo|favicon|frontend-assets|navigation|placeholder|default[-_]?image|og[-_]?default/i.test(imageUrl)) return true
  // En Mercado Libre las fotos de productos siempre vienen de mlstatic con un código D_NQ/D_Q
  if (ML_HOST.test(hostOf(pageUrl)) && !/mlstatic\.com\/.*D_(NQ_)?(Q_)?NP/i.test(imageUrl) && !/mlstatic\.com\/D_/i.test(imageUrl)) return true
  return false
}

export function isGenericTitle(pageUrl, title) {
  const t = (title || '').trim().toLowerCase()
  if (!t) return true
  const host = hostOf(pageUrl).replace(/^www\./, '')
  const site = host.split('.')[0]
  if (/^(mercado ?libre|mercado ?livre|falabella|paris|ripley|lider|amazon|aliexpress|temu|shein)\b.{0,25}$/i.test(t)) return true
  if (t === site || t === host) return true
  if (/acceso denegado|access denied|just a moment|attention required|robot|captcha|página no encontrada|page not found/i.test(t)) return true
  return false
}

// En los links de Mercado Libre el nombre del producto viene escrito en la dirección
export function titleFromUrl(pageUrl) {
  try {
    const u = new URL(pageUrl)
    if (!ML_HOST.test(u.hostname)) return ''
    const parts = u.pathname.split('/').filter(Boolean)
    // articulo.mercadolibre.cl/MLC-123456-audifonos-sony-_JM  ó  mercadolibre.cl/audifonos-sony/p/MLC123
    let slug = parts.find((p) => /^ML[A-Z]-?\d+-/i.test(p))?.replace(/^ML[A-Z]-?\d+-/i, '')
    if (!slug) slug = parts.find((p) => p.includes('-') && !/^ML[A-Z]\d+$/i.test(p) && p !== 'p') || ''
    slug = decodeURIComponent(slug).replace(/-_J[MP].*$/i, '').replace(/_J[MP]$/i, '')
    const words = slug.split('-').filter((w) => w && !/^ML[A-Z]?\d+$/i.test(w))
    if (words.length < 2) return ''
    const text = words.join(' ')
    return (text.charAt(0).toUpperCase() + text.slice(1)).slice(0, 120)
  } catch {
    return ''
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
