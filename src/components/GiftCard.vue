<script setup>
import { ref, computed, watch } from 'vue'

const props = defineProps({
  gift: { type: Object, required: true },
  canEdit: { type: Boolean, default: false },
  photoUrl: { type: String, default: '' },
  busy: { type: Boolean, default: false },
  // Reservas: solo se muestran en listas ajenas (el dueño nunca las ve)
  canClaim: { type: Boolean, default: false },
  claim: { type: Object, default: null }, // { id, claimer_member_id }
  claimedByMe: { type: Boolean, default: false },
  claimerName: { type: String, default: '' },
})
const emit = defineEmits(['edit', 'delete', 'zoom', 'claim', 'unclaim'])

const confirming = ref(false)
const imgFailed = ref(false)
watch(() => [props.photoUrl, props.gift.image_url], () => { imgFailed.value = false })

const host = computed(() => {
  try { return new URL(props.gift.url).hostname.replace(/^www\./, '') } catch { return '' }
})
const safeUrl = computed(() => (/^https?:\/\//i.test(props.gift.url || '') ? props.gift.url : ''))
const safeImg = computed(() => {
  if (imgFailed.value) return ''
  if (props.photoUrl) return props.photoUrl
  return /^https:\/\//i.test(props.gift.image_url || '') ? props.gift.image_url : ''
})
</script>

<template>
  <article class="gift" :class="{ taken: canClaim && claim && !claimedByMe, mine: canClaim && claimedByMe }">
    <div class="gift-main">
      <button
        v-if="safeImg"
        type="button"
        class="gift-img-btn"
        :aria-label="`Ver foto de ${gift.title} en grande`"
        @click="emit('zoom', { src: safeImg, title: gift.title })"
      >
        <img class="gift-img" :src="safeImg" alt="" loading="lazy" referrerpolicy="no-referrer" @error="imgFailed = true" />
        <span class="zoom-hint" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16"><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M15 15l5 5M10.5 7.5v6M7.5 10.5h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>
        </span>
      </button>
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
