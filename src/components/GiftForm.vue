<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { normalizeUrl, fetchPreview, isGenericImage, isGenericTitle, titleFromUrl } from '../lib/linkPreview.js'
import { LINK_PREVIEW } from '../config/family.js'
import { prepareImage } from '../lib/photo.js'
import { setBusy } from '../lib/appUpdate.js'
import { openOverlay, closeOverlay } from '../lib/overlayBack.js'
import CropDialog from './CropDialog.vue'
import { autoCrop } from '../lib/cropSuggest.js'
import { photosOf } from '../composables/useWishlist.js'

const props = defineProps({
  gift: { type: Object, default: null }, // null = nuevo regalo
  photoUrls: { type: Object, default: () => ({}) }, // URLs firmadas de fotos ya guardadas
  maxPhotos: { type: Number, default: 3 },
})
const emit = defineEmits(['save', 'cancel'])

const title = ref(props.gift?.title ?? '')
const url = ref(props.gift?.url ?? '')
const note = ref(props.gift?.note ?? '')
const image = ref(props.gift?.image_url ?? '')
const previewState = ref(props.gift?.image_url ? 'found' : '') // '' | loading | found | none
const error = ref('')
const saving = ref(false)
const titleInput = ref(null)
const fileInput = ref(null)

// Fotos propias (hasta maxPhotos). La primera es la principal.
// Cada una es { key, path } si ya estaba guardada o { key, blob, url, original, auto } si es nueva.
const photos = ref(photosOf(props.gift).slice(0, props.maxPhotos).map((p) => ({ key: p, path: p, url: props.photoUrls[p] || '' })))
const photoBusy = ref(false)
const lastAuto = ref(false)
const full = () => photos.value.length >= props.maxPhotos

function pickPhoto() { fileInput.value?.click() }

async function addPhoto(file, extra = {}) {
  if (full()) return
  const blob = await prepareImage(file)
  photos.value.push({ key: Math.random().toString(36).slice(2), blob, url: URL.createObjectURL(blob), original: null, auto: false, ...extra })
}

function removePhoto(i) {
  const it = photos.value[i]
  if (it?.url?.startsWith('blob:')) URL.revokeObjectURL(it.url)
  photos.value.splice(i, 1)
  lastAuto.value = false
}

// Pegar una imagen copiada (en la tienda: mantener presionada la foto → «Copiar imagen»)
const canPaste = typeof navigator !== 'undefined' && !!navigator.clipboard?.read
const pasteHint = ref('')

async function pastePhoto() {
  error.value = ''
  pasteHint.value = ''
  try {
    const items = await navigator.clipboard.read()
    for (const item of items) {
      const type = item.types.find((t) => t.startsWith('image/'))
      if (type) {
        const blob = await item.getType(type)
        photoBusy.value = true
        try { await addPhoto(new File([blob], 'imagen-pegada', { type })) } finally { photoBusy.value = false }
        return
      }
    }
    pasteHint.value = 'No hay ninguna imagen copiada. En la tienda, mantén presionada la foto del producto y elige «Copiar imagen».'
  } catch {
    pasteHint.value = 'No se pudo leer la imagen copiada. Si el teléfono pregunta, toca «Permitir» y vuelve a intentarlo.'
  }
}

// También funciona con Ctrl+V en tablets o computadores con teclado
async function onPasteEvent(e) {
  const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'))
  if (file && !full()) {
    e.preventDefault()
    photoBusy.value = true
    try { await addPhoto(file) } catch (err) { error.value = err.message } finally { photoBusy.value = false }
  }
}

// Foto o pantallazo elegido (se pueden elegir varias a la vez): si parece pantallazo
// se recorta solo; "Ajustar" permite corregirlo a mano sobre la imagen original.
const cropFile = ref(null)
const cropIndex = ref(-1)

async function onPhoto(e) {
  const files = [...(e.target.files || [])]
  e.target.value = ''
  if (!files.length) return
  photoBusy.value = true
  error.value = ''
  lastAuto.value = false
  try {
    for (const file of files) {
      if (full()) { error.value = `Puedes poner hasta ${props.maxPhotos} fotos por regalo.`; break }
      if (!file.type.startsWith('image/')) { error.value = 'Elige fotos (JPG o PNG).'; continue }
      const result = await autoCrop(file)
      await addPhoto(result.file, { original: file, auto: result.cropped })
      if (result.cropped) lastAuto.value = true
    }
  } catch (err) {
    error.value = err.message
  } finally {
    photoBusy.value = false
  }
}

function adjustCrop(i) {
  const it = photos.value[i]
  if (!it?.original) return
  cropIndex.value = i
  cropFile.value = it.original
  openOverlay(() => { cropFile.value = null })
}

async function onCropDone(blob) {
  const i = cropIndex.value
  closeOverlay()
  const it = photos.value[i]
  if (!it) return
  photoBusy.value = true
  try {
    const ready = await prepareImage(new File([blob], 'recorte.jpg', { type: 'image/jpeg' }))
    if (it.url?.startsWith('blob:')) URL.revokeObjectURL(it.url)
    photos.value.splice(i, 1, { ...it, blob: ready, url: URL.createObjectURL(ready), auto: false })
    lastAuto.value = false
  } catch (err) {
    error.value = err.message
  } finally {
    photoBusy.value = false
  }
}

let previewFor = props.gift?.url ?? ''
let timer = null
let controller = null

function onUrlInput() {
  clearTimeout(timer)
  const clean = normalizeUrl(url.value)
  if (!clean) {
    if (!url.value.trim()) { image.value = ''; previewState.value = ''; previewFor = '' }
    return
  }
  if (clean === previewFor) return
  image.value = ''
  previewState.value = LINK_PREVIEW ? 'loading' : ''
  if (LINK_PREVIEW) timer = setTimeout(() => runPreview(clean), 600)
}

async function runPreview(clean) {
  controller?.abort()
  controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  previewFor = clean
  try {
    const p = await fetchPreview(clean, controller.signal)
    if (previewFor !== clean) return
    const goodImage = p.image && !isGenericImage(clean, p.image) ? p.image : ''
    image.value = goodImage
    previewState.value = goodImage ? 'found' : 'none'
    const goodTitle = p.title && !isGenericTitle(clean, p.title) ? p.title : titleFromUrl(clean)
    if (goodTitle && !title.value.trim()) title.value = goodTitle
  } catch {
    if (previewFor === clean) {
      previewState.value = 'none'
      const t = titleFromUrl(clean)
      if (t && !title.value.trim()) title.value = t
    }
  } finally {
    clearTimeout(timeout)
  }
}

function submit() {
  if (saving.value || photoBusy.value) return
  error.value = ''
  const t = title.value.trim()
  if (!t) {
    error.value = 'Escribe qué regalo quieres.'
    titleInput.value?.focus()
    return
  }
  let cleanUrl = ''
  if (url.value.trim()) {
    cleanUrl = normalizeUrl(url.value)
    if (!cleanUrl) { error.value = 'El enlace no parece válido. Puedes dejarlo vacío.'; return }
  }
  saving.value = true
  emit('save', {
    title: t.slice(0, 120),
    url: cleanUrl || null,
    image_url: cleanUrl && image.value ? image.value : null,
    note: note.value.trim().slice(0, 300) || null,
  }, {
    done: () => { saving.value = false },
    fail: (msg) => { saving.value = false; error.value = msg },
  }, {
    items: photos.value.map((it) => (it.path ? { path: it.path } : { blob: it.blob })),
  })
}

watch([title, url], () => { if (error.value) error.value = '' })

onMounted(() => { setBusy(true); titleInput.value?.focus() })
onBeforeUnmount(() => {
  setBusy(false)
  clearTimeout(timer)
  controller?.abort()
  if (!saving.value) for (const it of photos.value) if (it.url?.startsWith('blob:')) URL.revokeObjectURL(it.url)
})
</script>

<template>
  <form class="panel gift-form" novalidate @submit.prevent="submit" @paste="onPasteEvent">
    <h2>{{ gift ? 'Editar regalo' : 'Agregar regalo' }}</h2>

    <label for="gift-title">¿Qué regalo quieres? <span class="req">(obligatorio)</span></label>
    <input id="gift-title" ref="titleInput" v-model="title" type="text" maxlength="120" required enterkeyhint="next" placeholder="Ej: Pantuflas talla 38" />

    <label for="gift-url">Enlace del producto <span class="opt">(opcional)</span></label>
    <input id="gift-url" v-model="url" type="url" inputmode="url" maxlength="1000" autocomplete="off" autocapitalize="off" placeholder="Pega aquí el link" @input="onUrlInput" />

    <div v-if="previewState" class="preview" aria-live="polite">
      <img v-if="image" :src="image" alt="" referrerpolicy="no-referrer" @error="image = ''; previewState = 'none'" />
      <span>
        {{ previewState === 'loading' ? 'Buscando la foto del producto…'
          : previewState === 'found' ? 'Foto encontrada'
          : 'La tienda no deja ver la foto. Saca un pantallazo del producto y agrégalo abajo: la app te ayuda a recortarlo.' }}
      </span>
    </div>

    <p class="field-label">
      {{ maxPhotos > 1 ? 'Fotos' : 'Foto' }}
      <span class="opt">(opcional{{ maxPhotos > 1 ? `, hasta ${maxPhotos}` : '' }})</span>
    </p>
    <div class="photo-pick">
      <div v-if="photos.length" class="photo-grid">
        <figure v-for="(it, i) in photos" :key="it.key" class="photo-item">
          <img :src="it.url" :alt="`Foto ${i + 1}`" />
          <span v-if="i === 0 && photos.length > 1" class="photo-main">Principal</span>
          <div class="photo-item-actions">
            <button v-if="it.original" class="btn tiny" type="button" :disabled="photoBusy" @click="adjustCrop(i)">Ajustar</button>
            <button class="btn tiny" type="button" :disabled="photoBusy" :aria-label="`Quitar foto ${i + 1}`" @click="removePhoto(i)">Quitar</button>
          </div>
        </figure>
      </div>
      <div class="photo-buttons">
        <button v-if="photos.length < maxPhotos" class="btn small" type="button" :disabled="photoBusy" @click="pickPhoto">
          {{ photoBusy ? 'Preparando…' : photos.length ? 'Agregar otra foto' : 'Agregar foto o pantallazo' }}
        </button>
        <button v-if="canPaste && photos.length < maxPhotos" class="btn small" type="button" :disabled="photoBusy" @click="pastePhoto">Pegar imagen</button>
      </div>
      <p v-if="lastAuto" class="paste-tip auto-note" role="status">
        ✓ Recorté el pantallazo automáticamente. Si no quedó bien, toca «Ajustar» bajo la foto.
      </p>
      <p v-if="pasteHint" class="paste-hint" role="status">{{ pasteHint }}</p>
      <p v-else-if="!photos.length" class="paste-tip">
        Truco: saca un pantallazo del producto en la tienda, toca «Agregar foto» y elígelo. La app lo recorta sola.
      </p>
      <CropDialog v-if="cropFile" :file="cropFile" @done="onCropDone" @cancel="closeOverlay" />
      <input ref="fileInput" class="visually-hidden" type="file" accept="image/*" :multiple="maxPhotos > 1" tabindex="-1" aria-hidden="true" @change="onPhoto" />
    </div>

    <label for="gift-note">Nota <span class="opt">(opcional)</span></label>
    <textarea id="gift-note" v-model="note" maxlength="300" rows="3" placeholder="Ej: color negro, la talla grande"></textarea>

    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <div class="stack">
      <button class="btn primary wide" type="submit" :disabled="saving || photoBusy">
        {{ saving ? 'Guardando…' : 'Guardar regalo' }}
      </button>
      <button class="btn wide" type="button" :disabled="saving" @click="emit('cancel')">Cancelar</button>
    </div>
  </form>
</template>
