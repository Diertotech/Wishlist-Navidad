<script setup>
import { computed, ref, watch } from 'vue'
import { AVATAR_COLORS } from '../config/family.js'

const props = defineProps({
  member: { type: Object, required: true },
  photoUrl: { type: String, default: '' },
  index: { type: Number, default: 0 },
  size: { type: Number, default: 96 },
})

const failed = ref(false)
watch(() => props.photoUrl, () => { failed.value = false })

const initial = computed(() => (props.member.display_name || '?').trim().charAt(0).toUpperCase())
const color = computed(() => AVATAR_COLORS[props.index % AVATAR_COLORS.length])
</script>

<template>
  <span class="avatar" :style="{ width: size + 'px', height: size + 'px', background: color }" aria-hidden="true">
    <img v-if="photoUrl && !failed" :src="photoUrl" alt="" @error="failed = true" />
    <span v-else class="avatar-initial" :style="{ fontSize: Math.round(size * 0.44) + 'px' }">{{ initial }}</span>
  </span>
</template>

<style scoped>
.avatar { display: inline-grid; place-items: center; border-radius: 50%; overflow: hidden; flex: none; box-shadow: inset 0 0 0 3px rgb(255 255 255 / 0.35); }
.avatar img { width: 100%; height: 100%; object-fit: cover; }
.avatar-initial { color: #fff; font-weight: 800; line-height: 1; }
</style>
