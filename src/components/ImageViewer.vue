<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'

defineProps({
  src: { type: String, required: true },
  title: { type: String, default: '' },
})
const emit = defineEmits(['close'])

const closeBtn = ref(null)
const failed = ref(false)
let prevOverflow = ''

function onKey(e) {
  if (e.key === 'Escape') emit('close')
}

onMounted(() => {
  prevOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden' // que no se mueva la lista detrás
  document.addEventListener('keydown', onKey)
  closeBtn.value?.focus()
})
onBeforeUnmount(() => {
  document.body.style.overflow = prevOverflow
  document.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div class="viewer" role="dialog" aria-modal="true" :aria-label="title ? `Foto de ${title}` : 'Foto'" @click.self="emit('close')">
    <button ref="closeBtn" class="btn viewer-close" type="button" @click="emit('close')">Cerrar ✕</button>
    <img v-if="!failed" class="viewer-img" :src="src" :alt="title" referrerpolicy="no-referrer" @error="failed = true" />
    <p v-else class="viewer-error">No se pudo cargar la foto.</p>
    <p v-if="title" class="viewer-title">{{ title }}</p>
  </div>
</template>

<style scoped>
.viewer {
  position: fixed; inset: 0; z-index: 50;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px;
  padding: max(72px, calc(env(safe-area-inset-top) + 64px)) 16px max(24px, env(safe-area-inset-bottom));
  background: rgb(15 17 20 / 0.94);
}
.viewer-close {
  position: absolute;
  top: max(14px, env(safe-area-inset-top));
  right: max(14px, env(safe-area-inset-right));
  background: #fff; color: #1b1d21; border-color: #fff;
}
.viewer-img {
  width: 100%; max-width: 760px; min-height: 0; flex: 0 1 auto;
  max-height: calc(100% - 60px);
  object-fit: contain; border-radius: 12px;
}
.viewer-title { color: #fff; font-weight: 700; font-size: 20px; text-align: center; margin: 0; max-width: 40ch; overflow-wrap: anywhere; }
.viewer-error { color: #fff; }
</style>
