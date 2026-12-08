<script setup>
import { computed, ref, watch } from 'vue'
import { AVATAR_COLORS } from '../config/family.js'

const props = defineProps({
  member: { type: Object, required: true },
  photoUrl: { type: String, default: '' },
  index: { type: Number, default: 0 },
  size: { type: Number, default: 96 },
  crown: { type: Boolean, default: false }, // coronita el día de su cumpleaños
})

const failed = ref(false)
watch(() => props.photoUrl, () => { failed.value = false })

const initial = computed(() => (props.member.display_name || '?').trim().charAt(0).toUpperCase())
const color = computed(() => AVATAR_COLORS[props.index % AVATAR_COLORS.length])
</script>

<template>
  <span class="avatar-wrap" :style="{ width: size + 'px', height: size + 'px' }">
    <span class="avatar" :style="{ width: size + 'px', height: size + 'px', background: color }" aria-hidden="true">
      <img v-if="photoUrl && !failed" :src="photoUrl" alt="" @error="failed = true" />
      <span v-else class="avatar-initial" :style="{ fontSize: Math.round(size * 0.44) + 'px' }">{{ initial }}</span>
    </span>
    <svg v-if="crown" class="crown" :style="{ width: Math.round(size * 0.46) + 'px' }" viewBox="0 0 64 44" role="img" aria-label="Está de cumpleaños">
      <path d="M6 38 L2 10 L18 22 L32 4 L46 22 L62 10 L58 38 Z" fill="#f5c518" stroke="#b8860b" stroke-width="3" stroke-linejoin="round"/>
      <rect x="6" y="34" width="52" height="8" rx="3" fill="#e0a800" stroke="#b8860b" stroke-width="3"/>
      <circle cx="2" cy="10" r="4" fill="#f5c518" stroke="#b8860b" stroke-width="2"/>
      <circle cx="32" cy="4" r="4" fill="#f5c518" stroke="#b8860b" stroke-width="2"/>
      <circle cx="62" cy="10" r="4" fill="#f5c518" stroke="#b8860b" stroke-width="2"/>
      <circle cx="32" cy="26" r="4" fill="#d63a4f"/>
    </svg>
  </span>
</template>

<style scoped>
.avatar-wrap { position: relative; display: inline-block; flex: none; }
.crown { position: absolute; top: -18%; right: -14%; transform: rotate(18deg); filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.25)); pointer-events: none; overflow: visible; }
.avatar { display: inline-grid; place-items: center; border-radius: 50%; overflow: hidden; flex: none; box-shadow: inset 0 0 0 3px rgb(255 255 255 / 0.35); }
.avatar img { width: 100%; height: 100%; object-fit: cover; }
.avatar-initial { color: #fff; font-weight: 800; line-height: 1; }
</style>
