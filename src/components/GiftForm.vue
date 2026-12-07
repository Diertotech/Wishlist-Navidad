<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { normalizeUrl, fetchPreview, isGenericImage, isGenericTitle, titleFromUrl } from '../lib/linkPreview.js'
import { LINK_PREVIEW } from '../config/family.js'
import { prepareImage } from '../lib/photo.js'
import { setBusy } from '../lib/appUpdate.js'
import { openOverlay, closeOverlay } from '../lib/overlayBack.js'
import CropDialog from './CropDialog.vue'
import { autoCrop } from '../lib/cropSuggest.js'

const props = defineProps({
  gift: { type: Object, default: null }, // null = nuevo regalo
  photoUrl: { type: String, default: '' }, // foto propia ya guardada (URL firmada)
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

// Foto propia: tiene prioridad sobre la foto del enlace
const photoBlob = ref(null)
const photoPreview = ref(props.photoUrl || '')
const clearPhoto = ref(false)
const photoBusy = ref(false)

function pickPhoto() { fileInput.value?.click() }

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
        originalFile.value = null
        autoCropped.value = false
        await usePhotoFile(new File([blob], 'imagen-pegada', { type }))
        return
      }
    }
    pasteHint.value = 'No hay ninguna imagen copiada. En la tienda, mantén presionada la foto del producto y elige «Copiar imagen».'
  } catch {
    pasteHint.value = 'No se pudo leer la imagen copiada. Si el teléfono pregunta, toca «Permitir» y vuelve a intentarlo.'
  }
}

// También funciona con Ctrl+V en tablets o computadores con teclado
function onPasteEvent(e) {
  const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'))
  if (file) {
    e.preventDefault()
    usePhotoFile(file)
  }
}

// Foto o pantallazo elegido: si parece pantallazo se recorta solo;
// "Ajustar recorte" permite corregirlo a mano sobre la imagen original.
const cropFile = ref(null)
const originalFile = ref(null)
const autoCropped = ref(false)

async function onPhoto(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  if (!file.type.startsWith('image/')) { error.value = 'Elige una foto (JPG o PNG).'; return }
  photoBusy.value = true
  error.value = ''
  try {
    const result = await autoCrop(file)
    originalFile.value = file
    await usePhotoFile(result.file)
    autoCropped.value = result.cropped
  } catch (err) {
    error.value = err.message
    photoBusy.value = false
  }
}

function adjustCrop() {
  if (!originalFile.value) return
  cropFile.value = originalFile.value
  openOverlay(() => { cropFile.value = null })
}

async function onCropDone(blob) {
  closeOverlay()
  await usePhotoFile(new File([blob], 'recorte.jpg', { type: 'image/jpeg' }))
  autoCropped.value = false
}

async function usePhotoFile(file) {
  photoBusy.value = true
  error.value = ''
  try {
    const blob = await prepareImage(file)
    if (photoBlob.value && photoPreview.value.startsWith('blob:')) URL.revokeObjectURL(photoPreview.value)
    photoBlob.value = blob
    photoPreview.value = URL.createObjectURL(blob)
    clearPhoto.value = false
  } catch (err) {
    error.value = err.message
  } finally {
    photoBusy.value = false
  }
}

function removeOwnPhoto() {
  originalFile.value = null
  autoCropped.value = false
  if (photoPreview.value.startsWith('blob:')) URL.revokeObjectURL(photoPreview.value)
  photoBlob.value = null
  photoPreview.value = ''
  clearPhoto.value = true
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
    photoBlob: photoBlob.value,
    clearPhoto: clearPhoto.value && !photoBlob.value,
  })
}

watch([title, url], () => { if (error.value) error.value = '' })

onMounted(() => { setBusy(true); titleInput.value?.focus() })
onBeforeUnmount(() => {
  setBusy(false)
  clearTimeout(timer)
  controller?.abort()
  if (photoPreview.value.startsWith('blob:') && saving.value === false) URL.revokeObjectURL(photoPreview.value)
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

    <p class="field-label">Foto <span class="opt">(opcional)</span></p>
    <div class="photo-pick">
      <img v-if="photoPreview" :src="photoPreview" alt="Foto del regalo" />
      <div class="photo-buttons">
        <button class="btn small" type="button" :disabled="photoBusy" @click="pickPhoto">
          {{ photoBusy ? 'Preparando…' : photoPreview ? 'Cambiar foto' : 'Agregar foto o pantallazo' }}
        </button>
        <button v-if="canPaste" class="btn small" type="button" :disabled="photoBusy" @click="pastePhoto">Pegar imagen</button>
        <button v-if="photoPreview && originalFile" class="btn small" type="button" :disabled="photoBusy" @click="adjustCrop">Ajustar recorte</button>
        <button v-if="photoPreview" class="btn small" type="button" :disabled="photoBusy" @click="removeOwnPhoto">Quitar foto</button>
      </div>
      <p v-if="autoCropped && photoPreview" class="paste-tip auto-note" role="status">
        ✓ Recorté el pantallazo automáticamente. Si no quedó bien, toca «Ajustar recorte».
      </p>
      <p v-if="pasteHint" class="paste-hint" role="status">{{ pasteHint }}</p>
      <p v-else-if="!photoPreview" class="paste-tip">
        Truco: saca un pantallazo del producto en la tienda, toca «Agregar foto» y elígelo. La app lo recorta sola.
      </p>
      <CropDialog v-if="cropFile" :file="cropFile" @done="onCropDone" @cancel="closeOverlay" />
      <input ref="fileInput" class="visually-hidden" type="file" accept="image/*" tabindex="-1" aria-hidden="true" @change="onPhoto" />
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
