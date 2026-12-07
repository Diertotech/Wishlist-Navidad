<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import { suggestCrop, cropToBlob } from '../lib/cropSuggest.js'

const props = defineProps({ file: { type: File, required: true } })
const emit = defineEmits(['done', 'cancel'])

const src = ref('')
const imgEl = ref(null)
const stage = ref(null)
const ready = ref(false)
const busy = ref(false)
const error = ref('')
// Recuadro en píxeles reales de la imagen
const box = reactive({ x: 0, y: 0, w: 0, h: 0 })
const view = reactive({ w: 0, h: 0, k: 1 }) // tamaño mostrado y escala (mostrado / real)

const MIN = 40 // tamaño mínimo del recuadro en píxeles de pantalla

const style = computed(() => ({
  left: box.x * view.k + 'px',
  top: box.y * view.k + 'px',
  width: box.w * view.k + 'px',
  height: box.h * view.k + 'px',
}))

function measure() {
  const el = imgEl.value
  if (!el || !el.naturalWidth) return
  view.w = el.clientWidth
  view.h = el.clientHeight
  view.k = el.clientWidth / el.naturalWidth
}

function onLoad() {
  measure()
  Object.assign(box, suggestCrop(imgEl.value))
  ready.value = true
}

// Arrastrar: mover el recuadro o una esquina
let drag = null
function start(mode, e) {
  e.preventDefault()
  drag = { mode, sx: e.clientX, sy: e.clientY, b: { ...box } }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', end, { once: true })
  window.addEventListener('pointercancel', end, { once: true })
}
function move(e) {
  if (!drag) return
  const el = imgEl.value
  const nw = el.naturalWidth, nh = el.naturalHeight
  const dx = (e.clientX - drag.sx) / view.k
  const dy = (e.clientY - drag.sy) / view.k
  const min = MIN / view.k
  const b = drag.b
  let { x, y, w, h } = b
  if (drag.mode === 'move') {
    x = Math.min(Math.max(0, b.x + dx), nw - b.w)
    y = Math.min(Math.max(0, b.y + dy), nh - b.h)
  } else {
    let x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h
    if (drag.mode.includes('l')) x0 = Math.min(Math.max(0, b.x + dx), x1 - min)
    if (drag.mode.includes('r')) x1 = Math.max(Math.min(nw, x1 + dx), x0 + min)
    if (drag.mode.includes('t')) y0 = Math.min(Math.max(0, b.y + dy), y1 - min)
    if (drag.mode.includes('b')) y1 = Math.max(Math.min(nh, y1 + dy), y0 + min)
    x = x0; y = y0; w = x1 - x0; h = y1 - y0
  }
  Object.assign(box, { x, y, w, h })
}
function end() {
  drag = null
  window.removeEventListener('pointermove', move)
}

async function useCrop(whole = false) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const el = imgEl.value
    const area = whole ? { x: 0, y: 0, w: el.naturalWidth, h: el.naturalHeight } : { ...box }
    emit('done', await cropToBlob(el, area))
  } catch (e) {
    error.value = e.message
    busy.value = false
  }
}

let prevOverflow = ''
onMounted(() => {
  src.value = URL.createObjectURL(props.file)
  prevOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  window.addEventListener('resize', measure)
})
onBeforeUnmount(() => {
  URL.revokeObjectURL(src.value)
  document.body.style.overflow = prevOverflow
  window.removeEventListener('resize', measure)
  end()
})
</script>

<template>
  <div class="crop" role="dialog" aria-modal="true" aria-labelledby="crop-title">
    <div class="crop-head">
      <h2 id="crop-title">Recortar foto</h2>
      <p>Mueve el recuadro o sus esquinas para dejar solo el producto.</p>
    </div>

    <div ref="stage" class="crop-stage">
      <div class="crop-frame">
        <img ref="imgEl" :src="src" alt="Foto para recortar" draggable="false" @load="onLoad" />
        <template v-if="ready">
          <div class="crop-box" :style="style" data-test="crop-box"
               :data-x="Math.round(box.x)" :data-y="Math.round(box.y)" :data-w="Math.round(box.w)" :data-h="Math.round(box.h)"
               @pointerdown="start('move', $event)">
            <span v-for="c in ['tl', 'tr', 'bl', 'br']" :key="c" class="crop-handle" :class="c"
                  @pointerdown.stop="start(c, $event)"></span>
          </div>
        </template>
      </div>
    </div>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div class="crop-actions">
      <button class="btn primary" type="button" :disabled="!ready || busy" @click="useCrop(false)">
        {{ busy ? 'Recortando…' : 'Usar recorte' }}
      </button>
      <button class="btn" type="button" :disabled="!ready || busy" @click="useCrop(true)">Usar foto completa</button>
      <button class="btn" type="button" :disabled="busy" @click="emit('cancel')">Cancelar</button>
    </div>
  </div>
</template>

<style scoped>
.crop {
  position: fixed; inset: 0; z-index: 60;
  display: flex; flex-direction: column; gap: 10px;
  padding: max(14px, env(safe-area-inset-top)) 16px max(14px, env(safe-area-inset-bottom));
  background: #15171a; color: #fff;
}
.crop-head h2 { margin: 0; font-size: 22px; }
.crop-head p { margin: 4px 0 0; color: #c9ccd1; font-size: 16px; }
.crop-stage { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.crop-frame { position: relative; display: inline-block; max-width: 100%; max-height: 100%; touch-action: none; user-select: none; }
.crop-frame img { display: block; max-width: 100%; max-height: calc(100svh - 230px); width: auto; height: auto; }
.crop-box {
  position: absolute; border: 3px solid #fff; cursor: move; touch-action: none;
  box-shadow: 0 0 0 9999px rgb(0 0 0 / 0.55);
}
.crop-handle {
  position: absolute; width: 34px; height: 34px; touch-action: none;
  border: 0 solid #ffd84a;
}
.crop-handle.tl { left: -8px; top: -8px; border-left-width: 6px; border-top-width: 6px; cursor: nwse-resize; }
.crop-handle.tr { right: -8px; top: -8px; border-right-width: 6px; border-top-width: 6px; cursor: nesw-resize; }
.crop-handle.bl { left: -8px; bottom: -8px; border-left-width: 6px; border-bottom-width: 6px; cursor: nesw-resize; }
.crop-handle.br { right: -8px; bottom: -8px; border-right-width: 6px; border-bottom-width: 6px; cursor: nwse-resize; }
.crop-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.crop-actions .btn:first-child { grid-column: 1 / -1; }
.crop .error { color: #ff9aa8; }
</style>
