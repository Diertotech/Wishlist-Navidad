<script setup>
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useAuth } from '../composables/useAuth.js'
import { useWishlist } from '../composables/useWishlist.js'
import MemberAvatar from './MemberAvatar.vue'
import GiftCard from './GiftCard.vue'
import GiftForm from './GiftForm.vue'
import ImageViewer from './ImageViewer.vue'
import { consumeOverlayPop } from '../lib/overlayBack.js'
import { APP_NAME, CHRISTMAS_COUNTDOWN } from '../config/family.js'

const { memberId, familyId, leave } = useAuth()
const {
  members, gifts, avatarUrls, photoUrls, loaded, loadError,
  load, subscribe, unsubscribe, reset, addGift, updateGift, deleteGift, uploadPhoto, removePhoto,
  claims, claimsAvailable, claimGift, unclaimGift,
} = useWishlist()

// Reservas de regalos (solo en listas ajenas)
const claimByGift = computed(() => {
  const map = {}
  for (const c of claims.value) map[c.gift_id] = c
  return map
})
const nameOf = (id) => members.value.find((m) => m.id === id)?.display_name || ''
const takenCountFor = (memberId) =>
  gifts.value.filter((g) => g.member_id === memberId && claimByGift.value[g.id]).length

async function onClaim(gift) {
  busyId.value = gift.id
  actionError.value = ''
  try {
    await claimGift(gift.id, memberId.value)
    flash('Listo, este regalo es tuyo')
  } catch (e) {
    actionError.value = e.message
  } finally {
    busyId.value = null
  }
}

async function onUnclaim(claim) {
  busyId.value = claim.gift_id
  actionError.value = ''
  try {
    await unclaimGift(claim.id)
    flash('Regalo liberado')
  } catch (e) {
    actionError.value = e.message
  } finally {
    busyId.value = null
  }
}

const confirmLogout = ref(false)
const leaving = ref(false)
async function onLeave() {
  leaving.value = true
  history.replaceState({}, '')
  reset()
  await leave()
}

const selectedId = ref(null)
const formOpen = ref(false)
const editing = ref(null)
const notice = ref('')
const actionError = ref('')
const busyId = ref(null)
const online = ref(navigator.onLine)
let noticeTimer = null

const me = computed(() => members.value.find((m) => m.id === memberId.value))
const selected = computed(() => members.value.find((m) => m.id === selectedId.value))
const isMine = computed(() => selectedId.value && selectedId.value === memberId.value)
const selectedGifts = computed(() => gifts.value.filter((g) => g.member_id === selectedId.value))
const countFor = (id) => gifts.value.filter((g) => g.member_id === id).length
const indexOf = (m) => members.value.indexOf(m)
const photo = (m) => (m?.avatar_path ? avatarUrls.value[m.avatar_path] || '' : '')

// Yo primero, el resto en su orden
const orderedMembers = computed(() => {
  const list = [...members.value]
  list.sort((a, b) => (b.id === memberId.value) - (a.id === memberId.value) || a.sort_order - b.sort_order)
  return list
})

const christmasLine = computed(() => {
  if (!CHRISTMAS_COUNTDOWN) return ''
  const now = new Date()
  if (now.getMonth() !== 11) return ''
  const days = Math.ceil((new Date(now.getFullYear(), 11, 25) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000)
  if (days < 0) return ''
  if (days === 0) return '¡Feliz Navidad!'
  return days === 1 ? 'Mañana es Navidad' : `Faltan ${days} días para Navidad`
})

function flash(msg) {
  notice.value = msg
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => { notice.value = '' }, 3500)
}

// Navegación simple con el botón "atrás" del teléfono
function openMember(id) {
  selectedId.value = id
  formOpen.value = false
  actionError.value = ''
  history.pushState({ member: id }, '')
  window.scrollTo(0, 0)
}
function goHome() {
  if (history.state?.member) history.back()
  else { selectedId.value = null; formOpen.value = false }
}
// Foto en grande: también se cierra con el botón "atrás" del teléfono
const viewer = ref(null)
function openViewer(photo) {
  viewer.value = photo
  history.pushState({ member: selectedId.value, viewer: true }, '')
}
function closeViewer() {
  if (history.state?.viewer) history.back()
  else viewer.value = null
}

function onPopState(e) {
  if (consumeOverlayPop()) return
  if (viewer.value && !e.state?.viewer) { viewer.value = null; return }
  selectedId.value = e.state?.member ?? null
  formOpen.value = false
  editing.value = null
}

function openForm(gift = null) {
  editing.value = gift
  formOpen.value = true
  actionError.value = ''
  nextTick(() => window.scrollTo(0, 0))
}
function closeForm() {
  formOpen.value = false
  editing.value = null
}

async function onSave(fields, { done, fail }, photo = {}) {
  const oldPath = editing.value?.photo_path || null
  let newPath = null
  try {
    if (photo.photoBlob) newPath = await uploadPhoto(familyId.value, memberId.value, photo.photoBlob)
    const row = { ...fields }
    if (newPath) row.photo_path = newPath
    else if (photo.clearPhoto) row.photo_path = null
    if (editing.value) await updateGift(editing.value.id, row)
    else await addGift(memberId.value, row)
    if (oldPath && (newPath || photo.clearPhoto)) removePhoto(oldPath)
    done()
    closeForm()
    flash('Regalo guardado')
  } catch (e) {
    if (newPath) removePhoto(newPath) // no dejar fotos huérfanas
    fail(e.message)
  }
}

async function onDelete(gift) {
  busyId.value = gift.id
  actionError.value = ''
  try {
    await deleteGift(gift)
    flash('Regalo eliminado')
  } catch (e) {
    actionError.value = e.message
  } finally {
    busyId.value = null
  }
}

function onVisible() { if (!document.hidden) load() }
function onOnline() { online.value = true; load() }
function onOffline() { online.value = false }

onMounted(async () => {
  window.addEventListener('popstate', onPopState)
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  history.replaceState({}, '')
  await load()
  subscribe()
})
onBeforeUnmount(() => {
  window.removeEventListener('popstate', onPopState)
  document.removeEventListener('visibilitychange', onVisible)
  window.removeEventListener('online', onOnline)
  window.removeEventListener('offline', onOffline)
  unsubscribe()
  clearTimeout(noticeTimer)
})
</script>

<template>
  <div class="wishlist">
    <div v-if="!online || loadError" class="banner" role="status">
      <span>{{ !online ? 'Sin conexión. Puedes mirar, pero no guardar cambios.' : loadError }}</span>
      <button class="btn small" type="button" @click="load">Reintentar</button>
    </div>

    <!-- Inicio: tarjetas de la familia -->
    <template v-if="!selected">
      <header class="top">
        <div>
          <h1 class="title">{{ APP_NAME }}</h1>
          <p v-if="christmasLine" class="season">{{ christmasLine }}</p>
        </div>
        <div v-if="me" class="who-am-i">
          <span>Bienvenido <strong>{{ me.display_name }}</strong></span>
          <button class="btn small" type="button" :disabled="leaving" @click="confirmLogout = true">Cerrar sesión</button>
        </div>
      </header>

      <div v-if="confirmLogout" class="confirm logout" role="alertdialog" aria-labelledby="logout-q">
        <p id="logout-q">¿Cerrar sesión en este teléfono?</p>
        <p class="muted">Para volver a entrar tendrás que escribir el código familiar y elegir quién eres. Los regalos no se borran.</p>
        <div class="gift-actions">
          <button class="btn small danger" type="button" :disabled="leaving" @click="onLeave">
            {{ leaving ? 'Cerrando…' : 'Sí, cerrar sesión' }}
          </button>
          <button class="btn small" type="button" :disabled="leaving" @click="confirmLogout = false">Cancelar</button>
        </div>
      </div>

      <p v-if="!loaded && !loadError" class="center-msg" role="status">Cargando listas…</p>

      <div v-else class="member-grid">
        <button
          v-for="m in orderedMembers"
          :key="m.id"
          type="button"
          class="member-card"
          :class="{ mine: m.id === memberId }"
          @click="openMember(m.id)"
        >
          <MemberAvatar :member="m" :index="indexOf(m)" :photo-url="photo(m)" :size="96" />
          <span class="member-name">{{ m.display_name }}</span>
          <span class="member-count">
            {{ countFor(m.id) === 0 ? 'Sin regalos aún' : countFor(m.id) === 1 ? '1 regalo' : `${countFor(m.id)} regalos` }}
          </span>
          <span v-if="m.id !== memberId && claimsAvailable && takenCountFor(m.id) > 0" class="member-taken">
            {{ takenCountFor(m.id) === 1 ? '1 ya asignado' : `${takenCountFor(m.id)} ya asignados` }}
          </span>
          <span v-if="m.id === memberId" class="tag-you">Tu lista</span>
        </button>
      </div>
    </template>

    <!-- Lista de una persona -->
    <template v-else>
      <button class="btn back" type="button" @click="goHome">← Volver</button>

      <header class="list-head">
        <MemberAvatar :member="selected" :index="indexOf(selected)" :photo-url="photo(selected)" :size="72" />
        <div>
          <h1 class="title">{{ isMine ? 'Mi lista' : selected.display_name }}</h1>
          <p class="muted">
            {{ selectedGifts.length === 1 ? '1 regalo' : `${selectedGifts.length} regalos` }}
          </p>
        </div>
      </header>

      <GiftForm
        v-if="formOpen && isMine"
        :key="editing?.id || 'new'"
        :gift="editing"
        :photo-url="editing?.photo_path ? photoUrls[editing.photo_path] || '' : ''"
        @save="onSave"
        @cancel="closeForm"
      />

      <template v-else>
        <button v-if="isMine" class="btn primary wide add" type="button" :disabled="!online" @click="openForm()">
          + Agregar regalo
        </button>
        <p v-else class="muted note-other">
          Solo {{ selected.display_name }} puede cambiar esta lista.
          <template v-if="claimsAvailable"> Si te asignas un regalo, {{ selected.display_name }} no lo verá.</template>
        </p>

        <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>

        <div v-if="selectedGifts.length" class="gift-list">
          <GiftCard
            v-for="g in selectedGifts"
            :key="g.id"
            :gift="g"
            :photo-url="g.photo_path ? photoUrls[g.photo_path] || '' : ''"
            :can-edit="isMine && online"
            :busy="busyId === g.id"
            @edit="openForm"
            @delete="onDelete"
            @zoom="openViewer"
            :can-claim="!isMine && claimsAvailable && online"
            :claim="claimByGift[g.id] || null"
            :claimed-by-me="claimByGift[g.id]?.claimer_member_id === memberId"
            :claimer-name="nameOf(claimByGift[g.id]?.claimer_member_id)"
            @claim="onClaim"
            @unclaim="onUnclaim"
          />
        </div>
        <p v-else class="empty">
          {{ isMine ? 'Tu lista está vacía. Toca «Agregar regalo» para empezar.' : `${selected.display_name} todavía no anota regalos.` }}
        </p>
      </template>
    </template>

    <ImageViewer v-if="viewer" :src="viewer.src" :title="viewer.title" @close="closeViewer" />

    <p v-if="notice" class="toast" role="status" aria-live="polite">{{ notice }}</p>
  </div>
</template>
