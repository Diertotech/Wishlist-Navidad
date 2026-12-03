// Achica la foto en el teléfono antes de subirla (las fotos de celular pesan varios MB).
const MAX_SIDE = 1280
const QUALITY = 0.82

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la foto.')) }
    img.src = url
  })
}

export async function prepareImage(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Elige una foto (JPG o PNG).')
  const img = await loadImage(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * scale))
  const h = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY))
  if (!blob) throw new Error('No se pudo preparar la foto.')
  if (blob.size > 5 * 1024 * 1024) throw new Error('La foto es demasiado grande.')
  return blob
}
