// Sugiere dónde está la foto del producto en un pantallazo de tienda.
// Idea: en un pantallazo, el texto son líneas finas separadas por filas "vacías",
// las barras (encabezado, botones) son de un color plano, y la foto del producto
// es un bloque alto y continuo con muchos tonos intermedios. Se elige ese bloque.

const SAMPLE_W = 180

function dist(d, i, r, g, b) {
  return Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b)
}

export function suggestCrop(img) {
  const nw = img.naturalWidth
  const nh = img.naturalHeight
  const full = { x: 0, y: 0, w: nw, h: nh }
  if (!nw || !nh) return full

  const W = Math.min(SAMPLE_W, nw)
  const scale = W / nw
  const H = Math.max(1, Math.round(nh * scale))
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0, W, H)
  const d = ctx.getImageData(0, 0, W, H).data

  // Por fila: color de fondo (borde izquierdo), cuánto se aparta del fondo y cuántos tonos medios tiene
  const activity = new Float32Array(H)
  const mid = new Float32Array(H)
  const bg = []
  for (let y = 0; y < H; y++) {
    const b0 = (y * W + 1) * 4
    const br = d[b0], bgg = d[b0 + 1], bb = d[b0 + 2]
    bg.push([br, bgg, bb])
    let act = 0, m = 0
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      if (dist(d, i, br, bgg, bb) > 40) {
        act++
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
        const sat = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])
        if ((lum > 45 && lum < 215) || sat > 60) m++
      }
    }
    activity[y] = act / W
    mid[y] = m / W
  }

  // Bloques de filas con contenido (se permiten huecos de 1 fila)
  const blocks = []
  let start = -1, gap = 0
  for (let y = 0; y <= H; y++) {
    const busy = y < H && activity[y] >= 0.02
    if (busy) {
      if (start < 0) start = y
      gap = 0
    } else if (start >= 0) {
      gap++
      if (gap > 1 || y === H) {
        blocks.push([start, y - gap])
        start = -1
        gap = 0
      }
    }
  }

  let best = null
  for (const [y0, y1] of blocks) {
    const h = y1 - y0 + 1
    if (h < H * 0.08) continue
    let midSum = 0
    for (let y = y0; y <= y1; y++) midSum += mid[y]
    const midShare = midSum / h // qué tan "foto" es el bloque (texto ≈ bajo)
    if (midShare < 0.06) continue
    const score = midSum * Math.min(1, midShare * 3)
    if (!best || score > best.score) best = { y0, y1, score }
  }

  if (!best) {
    // Sin pistas claras: un cuadrado centrado
    const side = Math.round(Math.min(nw, nh) * 0.8)
    return { x: Math.round((nw - side) / 2), y: Math.round((nh - side) / 2), w: side, h: side }
  }

  // Color de fondo de la página: el más común entre las filas vacías (suele ser blanco)
  const counts = new Map()
  for (let y = 0; y < H; y++) {
    if (activity[y] >= 0.02) continue
    const [r, g, b] = bg[y]
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  let pageBg = [255, 255, 255], top = 0
  for (const [key, n] of counts) {
    if (n > top) { top = n; pageBg = [((key >> 8) & 15) * 16 + 8, ((key >> 4) & 15) * 16 + 8, (key & 15) * 16 + 8] }
  }

  // Límites horizontales dentro del bloque: columnas que se distinguen del fondo de la página
  const h = best.y1 - best.y0 + 1
  let x0 = W, x1 = -1
  for (let x = 0; x < W; x++) {
    let c = 0
    for (let y = best.y0; y <= best.y1; y++) {
      const i = (y * W + x) * 4
      if (dist(d, i, pageBg[0], pageBg[1], pageBg[2]) > 40) c++
    }
    if (c > h * 0.05) {
      if (x < x0) x0 = x
      x1 = x
    }
  }
  if (x1 < x0) { x0 = 0; x1 = W - 1 }

  // De vuelta al tamaño real, con un pequeño margen
  const pad = Math.round(Math.min(nw, nh) * 0.03)
  const x = Math.max(0, Math.round(x0 / scale) - pad)
  const y = Math.max(0, Math.round(best.y0 / scale) - pad)
  const xe = Math.min(nw, Math.round((x1 + 1) / scale) + pad)
  const ye = Math.min(nh, Math.round((best.y1 + 1) / scale) + pad)
  const box = { x, y, w: xe - x, h: ye - y }
  return box.w > 20 && box.h > 20 ? box : full
}

export async function cropToBlob(img, box) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(box.w))
  canvas.height = Math.max(1, Math.round(box.h))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
  if (!blob) throw new Error('No se pudo recortar la foto.')
  return blob
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la foto.')) }
    img.src = url
  })
}

// Recorta solo: si la imagen parece un pantallazo (la sugerencia es claramente
// más chica que la imagen), devuelve el recorte; si es una foto normal, la deja entera.
export async function autoCrop(file) {
  const img = await loadImage(file)
  const box = suggestCrop(img)
  const share = (box.w * box.h) / (img.naturalWidth * img.naturalHeight)
  if (share > 0.85) return { file, cropped: false }
  const blob = await cropToBlob(img, box)
  return { file: new File([blob], 'recorte.jpg', { type: 'image/jpeg' }), cropped: true }
}
