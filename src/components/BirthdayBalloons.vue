<script setup>
import { onMounted, onBeforeUnmount } from 'vue'

// Globos que suben por la pantalla (como el cumpleaños en Twitter).
// No bloquean toques y se borran solos.
const emit = defineEmits(['done'])

const COLORS = ['#e63946', '#f4a261', '#e9c46a', '#2a9d8f', '#457b9d', '#9b5de5', '#f15bb5', '#00bbf9']
let seed = Date.now() % 2147483647
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

const balloons = Array.from({ length: 18 }, (_, i) => {
  const size = 46 + rand() * 34
  return {
    id: i,
    color: COLORS[i % COLORS.length],
    left: 2 + rand() * 90, // % del ancho
    size,
    delay: rand() * 1.6,
    duration: 4.6 + rand() * 2.4,
    sway: (rand() * 2 - 1) * 40, // px a los lados
    tilt: (rand() * 2 - 1) * 12,
  }
})

let timer
onMounted(() => {
  const longest = Math.max(...balloons.map((b) => b.delay + b.duration))
  timer = setTimeout(() => emit('done'), (longest + 0.3) * 1000)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="balloons" aria-hidden="true">
    <div
      v-for="b in balloons"
      :key="b.id"
      class="balloon"
      :style="{
        left: b.left + '%',
        width: b.size + 'px',
        animationDelay: b.delay + 's',
        animationDuration: b.duration + 's',
        '--sway': b.sway + 'px',
        '--tilt': b.tilt + 'deg',
      }"
    >
      <svg viewBox="0 0 60 120" :width="b.size" :height="b.size * 2">
        <path d="M30 70 C30 82 24 90 30 100 C36 110 26 116 30 120" fill="none" stroke="#9aa0a6" stroke-width="1.4" />
        <ellipse cx="30" cy="34" rx="26" ry="32" :fill="b.color" />
        <path d="M26 64 L34 64 L30 71 Z" :fill="b.color" />
        <ellipse cx="20" cy="22" rx="6" ry="10" fill="#fff" opacity="0.35" transform="rotate(-20 20 22)" />
      </svg>
    </div>
  </div>
</template>

<style scoped>
.balloons { position: fixed; inset: 0; z-index: 40; pointer-events: none; overflow: hidden; }
.balloon {
  position: absolute; bottom: 0;
  transform: translate3d(0, 30vh, 0);
  animation-name: rise; animation-timing-function: cubic-bezier(.25,.6,.45,1); animation-fill-mode: forwards;
  will-change: transform;
}
@keyframes rise {
  0%   { transform: translate3d(0, 30vh, 0) rotate(0deg); }
  30%  { transform: translate3d(var(--sway), -25vh, 0) rotate(var(--tilt)); }
  65%  { transform: translate3d(calc(var(--sway) * -0.6), -70vh, 0) rotate(calc(var(--tilt) * -1)); }
  100% { transform: translate3d(calc(var(--sway) * 0.4), -125vh, 0) rotate(0deg); }
}

@media (prefers-reduced-motion: reduce) { .balloons { display: none; } }
</style>
