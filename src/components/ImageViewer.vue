<script setup>
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'

const props = defineProps({
  photos: { type: Array, required: true },
  index: { type: Number, default: 0 },
  title: { type: String, default: '' },
})
const emit = defineEmits(['close'])

const closeBtn = ref(null)
const track = ref(null)
const current = ref(props.index)
const failed = ref({})
let prevOverflow = ''

function onScroll() {
  const el = track.value
  if (el && el.clientWidth) current.value = Math.round(el.scrollLeft / el.clientWidth)
}
function goTo(i, smooth = true) {
  const el = track.value
  if (!el) return
  const n = Math.max(0, Math.min(props.photos.length - 1, i))
  el.scrollTo({ left: n * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' })
  current.value = n
}

function onKey(e) {
  if (e.key === 'Escape') emit('close')
  else if (e.key === 'ArrowRight') goTo(current.value + 1)
  else if (e.key === 'ArrowLeft') goTo(current.value - 1)
}

onMounted(async () => {
  prevOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden' // que no se mueva la lista detrás
  document.addEventListener('keydown', onKey)
  closeBtn.value?.focus()
  await nextTick()
  goTo(props.index, false)
})
onBeforeUnmount(() => {
  document.body.style.overflow = prevOverflow
  document.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div class="viewer" role="dialog" aria-modal="true" :aria-label="title ? `Fotos de ${title}` : 'Fotos'" @click.self="emit('close')">
    <button ref="closeBtn" class="btn viewer-close" type="button" @click="emit('close')">Cerrar ✕</button>

    <div ref="track" class="viewer-track" @scroll.passive="onScroll" @click.self="emit('close')">
      <div v-for="(src, i) in photos" :key="src" class="viewer-slide" @click.self="emit('close')">
        <img v-if="!failed[src]" class="viewer-img" :src="src" :alt="`${title} — foto ${i + 1}`" referrerpolicy="no-referrer" draggable="false" @error="failed = { ...failed, [src]: true }" />
        <p v-else class="viewer-error">No se pudo cargar la foto.</p>
      </div>
    </div>

    <template v-if="photos.length > 1">
      <button class="viewer-arrow prev" type="button" aria-label="Foto anterior" :disabled="current === 0" @click="goTo(current - 1)">‹</button>
      <button class="viewer-arrow next" type="button" aria-label="Foto siguiente" :disabled="current === photos.length - 1" @click="goTo(current + 1)">›</button>
      <div class="dots viewer-dots" role="tablist" aria-label="Fotos">
        <button v-for="(_, i) in photos" :key="i" type="button" class="dot" :class="{ on: i === current }"
                role="tab" :aria-selected="i === current" :aria-label="`Foto ${i + 1}`" @click="goTo(i)"></button>
      </div>
    </template>
    <p v-if="title" class="viewer-title">{{ title }}</p>
  </div>
</template>

<style scoped>
.viewer {
  position: fixed; inset: 0; z-index: 50;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
  padding: max(72px, calc(env(safe-area-inset-top) + 64px)) 0 max(24px, env(safe-area-inset-bottom));
  background: rgb(15 17 20 / 0.94);
}
.viewer-close {
  position: absolute; z-index: 2;
  top: max(14px, env(safe-area-inset-top));
  right: max(14px, env(safe-area-inset-right));
  background: #fff; color: #1b1d21; border-color: #fff;
}
.viewer-track {
  width: 100%; flex: 1; min-height: 0;
  display: flex; overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain;
  scrollbar-width: none;
}
.viewer-track::-webkit-scrollbar { display: none; }
.viewer-slide {
  flex: 0 0 100%; scroll-snap-align: center;
  display: flex; align-items: center; justify-content: center; padding: 0 16px;
}
.viewer-img { width: 100%; max-width: 760px; max-height: 100%; object-fit: contain; border-radius: 12px; user-select: none; }
.viewer-arrow {
  position: absolute; top: 50%; transform: translateY(-50%); z-index: 2;
  width: 48px; height: 48px; border-radius: 50%; border: 0;
  background: rgb(255 255 255 / 0.85); color: #1b1d21; font-size: 32px; line-height: 1; cursor: pointer;
}
.viewer-arrow.prev { left: 10px; }
.viewer-arrow.next { right: 10px; }
.viewer-arrow:disabled { opacity: 0; pointer-events: none; }
@media (hover: none) { .viewer-arrow { display: none; } }
.viewer-title { color: #fff; font-weight: 700; font-size: 20px; text-align: center; margin: 0; padding: 0 16px; max-width: 40ch; overflow-wrap: anywhere; }
.viewer-error { color: #fff; }
</style>
