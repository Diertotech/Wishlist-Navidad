import { ref } from 'vue'
import { supabase, isNetworkError } from '../lib/supabase.js'

const members = ref([])
const gifts = ref([])
const avatarUrls = ref({})
const photoUrls = ref({})
const claims = ref([]) // reservas visibles para este teléfono (nunca incluye las de su propia lista)
const claimsAvailable = ref(false)
const loaded = ref(false)
const loadError = ref('')
let channel = null
let loading = null
let photoTimer = null

const GIFT_FIELDS = 'id, member_id, title, url, image_url, photo_path, note, created_at, updated_at'
const PHOTO_BUCKET = 'gift-photos'
const SIGNED_URL_SECONDS = 60 * 60 * 12

function friendly(error) {
  if (isNetworkError(error)) return new Error('No hay conexión. Revisa el wifi o los datos y vuelve a intentarlo.')
  if (error?.code === 'PGRST116' || error?.code === '42501') return new Error('Solo puedes cambiar tu propia lista.')
  if (error?.code === '23514') return new Error('Revisa los datos: el nombre es obligatorio y el enlace debe empezar con http:// o https://')
  return new Error('No se pudo guardar. Inténtalo de nuevo.')
}

function sortGifts() {
  gifts.value.sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0))
}

// Las fotos están en un bucket privado: se piden URLs firmadas solo para las que faltan
async function refreshPhotoUrls() {
  const missing = [...new Set(gifts.value.map((g) => g.photo_path).filter((p) => p && !photoUrls.value[p]))]
  if (!missing.length) return
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(missing, SIGNED_URL_SECONDS)
  if (error || !data) return
  const next = { ...photoUrls.value }
  for (const item of data) if (item.signedUrl && item.path) next[item.path] = item.signedUrl
  photoUrls.value = next
}

function schedulePhotoUrls() {
  clearTimeout(photoTimer)
  photoTimer = setTimeout(refreshPhotoUrls, 150)
}

function upsertLocal(row) {
  const i = gifts.value.findIndex((g) => g.id === row.id)
  if (i >= 0) gifts.value.splice(i, 1, row)
  else { gifts.value.push(row); sortGifts() }
  if (row.photo_path) schedulePhotoUrls()
}

function removeLocal(id) {
  gifts.value = gifts.value.filter((g) => g.id !== id)
}

async function loadAvatars() {
  const paths = members.value.map((m) => m.avatar_path).filter(Boolean)
  if (!paths.length) return
  const { data, error } = await supabase.storage.from('avatars').createSignedUrls(paths, SIGNED_URL_SECONDS)
  if (error || !data) return
  const map = {}
  for (const item of data) if (item.signedUrl && item.path) map[item.path] = item.signedUrl
  avatarUrls.value = map
}

async function doLoad() {
  const [m, g] = await Promise.all([
    supabase.from('members').select('id, display_name, avatar_path, sort_order').order('sort_order'),
    supabase.from('gifts').select(GIFT_FIELDS).order('created_at'),
  ])
  const err = m.error || g.error
  if (err) {
    loadError.value = isNetworkError(err)
      ? 'Sin conexión. Las listas pueden no estar al día.'
      : 'No se pudieron cargar las listas.'
    return false
  }
  members.value = m.data
  gifts.value = g.data
  loadClaims()
  loaded.value = true
  loadError.value = ''
  photoUrls.value = {} // las URLs firmadas caducan: se renuevan en cada carga completa
  loadAvatars()
  refreshPhotoUrls()
  return true
}

function load() {
  if (!loading) loading = doLoad().catch(() => {
    loadError.value = 'Sin conexión. Las listas pueden no estar al día.'
    return false
  }).finally(() => { loading = null })
  return loading
}

async function loadClaims() {
  const { data, error } = await supabase.from('gift_claims').select('id, gift_id, claimer_member_id')
  if (error) {
    // Si la tabla aún no existe en Supabase, la función simplemente no se muestra
    claimsAvailable.value = false
    return
  }
  claims.value = data
  claimsAvailable.value = true
}

function upsertClaim(row) {
  claims.value = [...claims.value.filter((c) => c.id !== row.id && c.gift_id !== row.gift_id), row]
}

function subscribe() {
  if (channel) return
  channel = supabase
    .channel('gifts-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'gifts' }, (payload) => {
      if (payload.eventType === 'DELETE') {
        removeLocal(payload.old.id)
        claims.value = claims.value.filter((c) => c.gift_id !== payload.old.id)
      } else if (payload.new?.id) upsertLocal(payload.new)
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'gift_claims' }, (payload) => {
      if (payload.eventType === 'DELETE') claims.value = claims.value.filter((c) => c.id !== payload.old.id)
      else if (payload.new?.id) upsertClaim(payload.new)
    })
    .subscribe((state) => {
      // Al (re)conectar, recargar para no perder cambios hechos mientras estaba desconectado
      if (state === 'SUBSCRIBED' && loaded.value) load()
    })
}

function unsubscribe() {
  if (channel) supabase.removeChannel(channel)
  channel = null
}

async function uploadPhoto(familyId, memberId, blob) {
  const path = `${familyId}/${memberId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, {
    contentType: 'image/jpeg',
    cacheControl: '31536000',
    upsert: false,
  })
  if (error) {
    throw new Error(isNetworkError(error)
      ? 'No hay conexión. La foto no se pudo subir.'
      : 'No se pudo subir la foto. Inténtalo de nuevo.')
  }
  const local = URL.createObjectURL(blob)
  photoUrls.value = { ...photoUrls.value, [path]: local }
  return path
}

async function removePhoto(path) {
  if (!path) return
  await supabase.storage.from(PHOTO_BUCKET).remove([path]).catch(() => {})
}

async function addGift(memberId, fields) {
  const { data, error } = await supabase
    .from('gifts')
    .insert({ member_id: memberId, ...fields })
    .select(GIFT_FIELDS)
    .single()
  if (error) throw friendly(error)
  upsertLocal(data)
  return data
}

async function updateGift(id, fields) {
  const { data, error } = await supabase
    .from('gifts')
    .update(fields)
    .eq('id', id)
    .select(GIFT_FIELDS)
    .single()
  if (error) throw friendly(error)
  upsertLocal(data)
  return data
}

async function deleteGift(gift) {
  const { error } = await supabase.from('gifts').delete().eq('id', gift.id)
  if (error) throw friendly(error)
  removeLocal(gift.id)
  removePhoto(gift.photo_path)
}

async function claimGift(giftId, memberId) {
  const { data, error } = await supabase
    .from('gift_claims')
    .insert({ gift_id: giftId, claimer_member_id: memberId })
    .select('id, gift_id, claimer_member_id')
    .single()
  if (error) {
    if (error.code === '23505') {
      await loadClaims()
      throw new Error('Alguien más acaba de asignarse este regalo.')
    }
    throw friendly(error)
  }
  upsertClaim(data)
}

async function unclaimGift(claimId) {
  const { error } = await supabase.from('gift_claims').delete().eq('id', claimId)
  if (error) throw friendly(error)
  claims.value = claims.value.filter((c) => c.id !== claimId)
}

function reset() {
  unsubscribe()
  claims.value = []
  claimsAvailable.value = false
  members.value = []
  gifts.value = []
  avatarUrls.value = {}
  photoUrls.value = {}
  loaded.value = false
  loadError.value = ''
}

export function useWishlist() {
  return {
    members, gifts, avatarUrls, photoUrls, loaded, loadError, claims, claimsAvailable, claimGift, unclaimGift,
    load, subscribe, unsubscribe, reset,
    addGift, updateGift, deleteGift, uploadPhoto, removePhoto,
  }
}
