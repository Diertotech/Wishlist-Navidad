<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useAuth } from '../composables/useAuth.js'
import { useWishlist, photosOf } from '../composables/useWishlist.js'
import MemberAvatar from './MemberAvatar.vue'
import GiftCard from './GiftCard.vue'
import GiftForm from './GiftForm.vue'
import ImageViewer from './ImageViewer.vue'
import BirthdayCrown from './BirthdayCrown.vue'
import BirthdayBalloons from './BirthdayBalloons.vue'
import ChristmasFall from './ChristmasFall.vue'
import { nextEvent, isBirthdaySoon, isBirthdayToday } from '../lib/nextEvent.js'
import { consumeOverlayPop } from '../lib/overlayBack.js'
import { APP_NAME, CHRISTMAS_COUNTDOWN } from '../config/family.js'

const { memberId, familyId, leave } = useAuth()
const {
  members, gifts, avatarUrls, photoUrls, loaded, loadError, multiPhotos,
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

// Globos el día del cumpleaños de cualquiera: al abrir la app y al entrar a la lista del cumpleañero
const balloons = ref(false)
let balloonsShownOnOpen = false
watch(() => members.value.length, () => {
  if (!balloonsShownOnOpen && members.value.some((m) => isBirthdayToday(m))) {
    balloonsShownOnOpen = true
    balloons.value = true
  }
}, { immediate: true })
// Navidad: arbolitos y regalos que caen el 25 de diciembre al abrir la app
const xmasNow = new Date()
const xmas = ref(xmasNow.getMonth() === 11 && xmasNow.getDate() === 25)

// Vistas previas: ?globos o ?navidad muestran la animación solo en ese teléfono
const preview = new URLSearchParams(location.search)
if (preview.has('globos')) {
  balloonsShownOnOpen = true
  balloons.value = true
}
if (preview.has('navidad')) xmas.value = true
if (preview.has('globos') || preview.has('navidad')) history.replaceState(history.state, '', location.pathname)
watch(selectedId, (id) => {
  const m = members.value.find((x) => x.id === id)
  if (m && isBirthdayToday(m)) { balloons.value = false; nextTick(() => { balloons.value = true }) }
})

// Próxima fecha especial: Navidad o el cumpleaños más cercano
// Se calcula solo cuando ya llegaron los cumpleaños; antes mostraría Navidad por error
const christmasLine = computed(() => (CHRISTMAS_COUNTDOWN && loaded.value ? nextEvent(members.value, memberId.value) : ''))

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

// Fotos que se muestran en la tarjeta: las propias (en orden) o, si no hay, la del enlace
function cardPhotos(g) {
  const own = photosOf(g).map((p) => photoUrls.value[p]).filter(Boolean)
  if (own.length) return own
  return /^https:\/\//i.test(g.image_url || '') ? [g.image_url] : []
}

async function onSave(fields, { done, fail }, photo = { items: [] }) {
  const oldPaths = editing.value ? photosOf(editing.value) : []
  const uploaded = []
  try {
    const finalPaths = []
    for (const it of photo.items) {
      if (it.path) finalPaths.push(it.path)
      else {
        const p = await uploadPhoto(familyId.value, memberId.value, it.blob)
        uploaded.push(p)
        finalPaths.push(p)
      }
    }
    const row = { ...fields, photo_path: finalPaths[0] || null }
    if (multiPhotos.value) row.photo_paths = finalPaths
    if (editing.value) await updateGift(editing.value.id, row)
    else await addGift(memberId.value, row)
    for (const p of oldPaths) if (!finalPaths.includes(p)) removePhoto(p)
    done()
    closeForm()
    flash('Regalo guardado')
  } catch (e) {
    for (const p of uploaded) removePhoto(p) // no dejar fotos huérfanas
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
          <p v-if="CHRISTMAS_COUNTDOWN" class="season" aria-live="polite">{{ christmasLine || '\u00a0' }}</p>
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
          <BirthdayCrown v-if="isBirthdaySoon(m)" class="card-crown" />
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
          <h1 class="title">{{ isMine ? 'Mi lista' : selected.display_name }}<BirthdayCrown v-if="isBirthdaySoon(selected)" class="title-crown" /></h1>
          <p class="muted">
            {{ selectedGifts.length === 1 ? '1 regalo' : `${selectedGifts.length} regalos` }}
          </p>
        </div>
      </header>

      <GiftForm
        v-if="formOpen && isMine"
        :key="editing?.id || 'new'"
        :gift="editing"
        :photo-urls="photoUrls"
        :max-photos="multiPhotos ? 3 : 1"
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
            :photos="cardPhotos(g)"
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

    <ImageViewer v-if="viewer" :photos="viewer.photos" :index="viewer.index" :title="viewer.title" @close="closeViewer" />

    <BirthdayBalloons v-if="balloons" @done="balloons = false" />
    <ChristmasFall v-if="xmas" @done="xmas = false" />

    <p v-if="notice" class="toast" role="status" aria-live="polite">{{ notice }}</p>
  </div>
</template>
