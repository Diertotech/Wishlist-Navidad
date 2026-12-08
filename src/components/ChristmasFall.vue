<script setup>
import { onMounted, onBeforeUnmount } from 'vue'

// Arbolitos y regalos que caen de arriba hacia abajo (Navidad). No bloquean toques.
const emit = defineEmits(['done'])

const GIFT_COLORS = [['#e63946', '#f1c40f'], ['#2a9d8f', '#f4f1de'], ['#457b9d', '#e63946'], ['#9b5de5', '#f1c40f'], ['#f4a261', '#2a9d8f']]
let seed = Date.now() % 2147483647
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

const items = Array.from({ length: 20 }, (_, i) => {
  const tree = i % 2 === 0
  const [box, ribbon] = GIFT_COLORS[i % GIFT_COLORS.length]
  return {
    id: i,
    tree,
    box,
    ribbon,
    left: 2 + rand() * 88,
    size: (tree ? 44 : 34) + rand() * 26,
    delay: rand() * 2,
    duration: 4.4 + rand() * 2.2,
    sway: (rand() * 2 - 1) * 36,
    spin: (rand() * 2 - 1) * (tree ? 25 : 200),
  }
})

let timer
onMounted(() => {
  const longest = Math.max(...items.map((b) => b.delay + b.duration))
  timer = setTimeout(() => emit('done'), (longest + 0.3) * 1000)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="xmas" aria-hidden="true">
    <div
      v-for="it in items"
      :key="it.id"
      class="faller"
      :style="{
        left: it.left + '%',
        width: it.size + 'px',
        animationDelay: it.delay + 's',
        animationDuration: it.duration + 's',
        '--sway': it.sway + 'px',
        '--spin': it.spin + 'deg',
      }"
    >
      <svg v-if="it.tree" viewBox="0 0 60 76" :width="it.size" :height="it.size * 1.27">
        <polygon points="30,2 33,9 41,9 35,14 37,21 30,17 23,21 25,14 19,9 27,9" fill="#f5c518" />
        <polygon points="30,12 48,36 12,36" fill="#2f8f4e" />
        <polygon points="30,24 54,52 6,52" fill="#25804a" />
        <polygon points="30,38 58,66 2,66" fill="#1d6b47" />
        <rect x="25" y="66" width="10" height="9" rx="1.5" fill="#7a4a24" />
        <circle cx="22" cy="46" r="3" fill="#e63946" />
        <circle cx="38" cy="40" r="3" fill="#f5c518" />
        <circle cx="34" cy="58" r="3" fill="#00bbf9" />
        <circle cx="16" cy="60" r="3" fill="#f15bb5" />
      </svg>
      <svg v-else viewBox="0 0 60 60" :width="it.size" :height="it.size">
        <rect x="6" y="22" width="48" height="34" rx="3" :fill="it.box" />
        <rect x="3" y="14" width="54" height="12" rx="3" :fill="it.box" />
        <rect x="26" y="14" width="8" height="42" :fill="it.ribbon" />
        <rect x="3" y="18" width="54" height="5" :fill="it.ribbon" opacity="0.0" />
        <path d="M30 14 C22 2 10 4 14 12 C16 16 24 15 30 14 Z M30 14 C38 2 50 4 46 12 C44 16 36 15 30 14 Z" :fill="it.ribbon" />
      </svg>
    </div>
  </div>
</template>

<style scoped>
.xmas { position: fixed; inset: 0; z-index: 40; pointer-events: none; overflow: hidden; }
.faller {
  position: absolute; top: 0;
  transform: translate3d(0, -25vh, 0);
  animation-name: fall; animation-timing-function: cubic-bezier(.35,.1,.6,1); animation-fill-mode: forwards;
  will-change: transform;
}
@keyframes fall {
  0%   { transform: translate3d(0, -25vh, 0) rotate(0deg); }
  35%  { transform: translate3d(var(--sway), 30vh, 0) rotate(calc(var(--spin) * 0.35)); }
  70%  { transform: translate3d(calc(var(--sway) * -0.6), 75vh, 0) rotate(calc(var(--spin) * 0.7)); }
  100% { transform: translate3d(calc(var(--sway) * 0.4), 125vh, 0) rotate(var(--spin)); }
}
@media (prefers-reduced-motion: reduce) { .xmas { display: none; } }
</style>
