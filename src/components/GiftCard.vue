<script setup>
import { ref, computed, watch } from 'vue'

const props = defineProps({
  gift: { type: Object, required: true },
  canEdit: { type: Boolean, default: false },
  photos: { type: Array, default: () => [] }, // URLs de fotos a mostrar, en orden
  busy: { type: Boolean, default: false },
  // Reservas: solo se muestran en listas ajenas (el dueño nunca las ve)
  canClaim: { type: Boolean, default: false },
  claim: { type: Object, default: null }, // { id, claimer_member_id }
  claimedByMe: { type: Boolean, default: false },
  claimerName: { type: String, default: '' },
})
const emit = defineEmits(['edit', 'delete', 'zoom', 'claim', 'unclaim'])

const confirming = ref(false)
const failed = ref({})
watch(() => props.photos.join('|'), () => { failed.value = {} ; current.value = 0 })
const shown = computed(() => props.photos.filter((src) => /^(https:|blob:)/i.test(src) && !failed.value[src]))

// Carrusel: deslizar con el dedo, puntitos abajo
const track = ref(null)
const current = ref(0)
function onScroll() {
  const el = track.value
  if (el && el.clientWidth) current.value = Math.round(el.scrollLeft / el.clientWidth)
}
function goTo(i) {
  const el = track.value
  if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' })
}

const host = computed(() => {
  try { return new URL(props.gift.url).hostname.replace(/^www\./, '') } catch { return '' }
})
const safeUrl = computed(() => (/^https?:\/\//i.test(props.gift.url || '') ? props.gift.url : ''))

</script>

<template>
  <article class="gift" :class="{ taken: canClaim && claim && !claimedByMe, mine: canClaim && claimedByMe }">
    <div class="gift-main">
      <div v-if="shown.length" class="gift-photos">
        <div ref="track" class="gift-carousel" @scroll.passive="onScroll">
          <button
            v-for="(src, i) in shown"
            :key="src"
            type="button"
            class="gift-slide"
            :aria-label="`Ver foto ${i + 1} de ${shown.length} de ${gift.title} en grande`"
            @click="emit('zoom', { photos: shown, index: i, title: gift.title })"
          >
            <img class="gift-img" :src="src" alt="" loading="lazy" referrerpolicy="no-referrer" draggable="false" @error="failed = { ...failed, [src]: true }" />
          </button>
        </div>
        <span class="zoom-hint" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16"><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M15 15l5 5M10.5 7.5v6M7.5 10.5h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>
        </span>
        <div v-if="shown.length > 1" class="dots" role="tablist" aria-label="Fotos">
          <button
            v-for="(_, i) in shown"
            :key="i"
            type="button"
            class="dot"
            :class="{ on: i === current }"
            role="tab"
            :aria-selected="i === current"
            :aria-label="`Foto ${i + 1}`"
            @click="goTo(i)"
          ></button>
        </div>
      </div>
      <span v-else class="gift-img placeholder" aria-hidden="true">
        <svg viewBox="0 0 48 48" width="34" height="34"><rect x="8" y="20" width="32" height="22" rx="3" fill="currentColor" opacity=".25"/><rect x="6" y="14" width="36" height="9" rx="2" fill="currentColor" opacity=".45"/><rect x="21" y="14" width="6" height="28" fill="currentColor"/><path d="M24 14c-4-7-12-7-12-2 0 3 6 2 12 2zm0 0c4-7 12-7 12-2 0 3-6 2-12 2z" fill="none" stroke="currentColor" stroke-width="3"/></svg>
      </span>
      <div class="gift-text">
        <h3 class="gift-title">{{ gift.title }}</h3>
        <p v-if="gift.note" class="gift-note">{{ gift.note }}</p>
        <a v-if="safeUrl" class="gift-link" :href="safeUrl" target="_blank" rel="noopener noreferrer">
          Ver producto<span v-if="host"> en {{ host }}</span>
        </a>
      </div>
    </div>

    <div v-if="canClaim" class="claim-row">
      <template v-if="!claim">
        <button class="btn small claim-btn" type="button" :disabled="busy" @click="emit('claim', gift)">
          Asignarme este regalo
        </button>
      </template>
      <template v-else-if="claimedByMe">
        <p class="claim-tag me">✓ Lo regalas tú</p>
        <button class="btn small" type="button" :disabled="busy" @click="emit('unclaim', claim)">Ya no lo regalaré</button>
      </template>
      <p v-else class="claim-tag other">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>
        Este regalo ya fue asignado por alguien
      </p>
    </div>

    <div v-if="canEdit && !confirming" class="gift-actions">
      <button class="btn small" type="button" :disabled="busy" @click="emit('edit', gift)">Editar</button>
      <button class="btn small" type="button" :disabled="busy" @click="confirming = true">Eliminar</button>
    </div>

    <div v-if="canEdit && confirming" class="confirm" role="alertdialog" :aria-label="`Eliminar ${gift.title}`">
      <p>¿Eliminar este regalo?</p>
      <div class="gift-actions">
        <button class="btn small danger" type="button" :disabled="busy" @click="emit('delete', gift); confirming = false">
          Sí, eliminar
        </button>
        <button class="btn small" type="button" :disabled="busy" @click="confirming = false">Cancelar</button>
      </div>
    </div>
  </article>
</template>
