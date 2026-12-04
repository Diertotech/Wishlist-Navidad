import { ref, readonly } from 'vue'
import { supabase, isConfigured, isNetworkError } from '../lib/supabase.js'

// Estados: loading | not-configured | offline | error | needs-code | needs-member | ready
const status = ref('loading')
const memberId = ref(null)
const familyId = ref(null)
let userId = null
let initRunning = null

const JOIN_MESSAGES = {
  codigo_incorrecto: 'Ese código no es correcto. Revísalo e inténtalo de nuevo.',
  demasiados_intentos: 'Demasiados intentos. Espera 15 minutos y vuelve a intentarlo.',
  offline: 'No hay conexión a internet. Revisa el wifi o los datos e inténtalo de nuevo.',
  error: 'No se pudo comprobar el código. Inténtalo de nuevo en un momento.',
}

async function ensureSession() {
  const { data } = await supabase.auth.getSession()
  if (data.session) {
    // Revalidar en el servidor: si la sesión fue revocada o caducó sin poder renovarse, empezar de nuevo.
    const { data: u, error } = await supabase.auth.getUser()
    if (u?.user) return u.user
    if (error && isNetworkError(error)) throw error
    await supabase.auth.signOut({ scope: 'local' })
  }
  const { data: s, error } = await supabase.auth.signInAnonymously()
  if (error) throw error
  return s.user
}

async function refreshAccess() {
  const { data, error } = await supabase
    .from('family_access')
    .select('family_id, member_id')
    .eq('user_id', userId)
    .is('revoked_at', null)
    .maybeSingle()
  if (error) throw error
  familyId.value = data?.family_id ?? null
  memberId.value = data?.member_id ?? null
  status.value = !data ? 'needs-code' : !data.member_id ? 'needs-member' : 'ready'
}

async function doInit() {
  if (!isConfigured) {
    status.value = 'not-configured'
    return
  }
  if (status.value !== 'ready') status.value = 'loading'
  try {
    const user = await ensureSession()
    userId = user.id
    await refreshAccess()
  } catch (e) {
    status.value = isNetworkError(e) ? 'offline' : 'error'
  }
}

function init() {
  if (!initRunning) initRunning = doInit().finally(() => { initRunning = null })
  return initRunning
}

async function join(code) {
  const { error } = await supabase.functions.invoke('join-family', { body: { code } })
  if (error) {
    let reason = 'error'
    if (isNetworkError(error)) reason = 'offline'
    else {
      try {
        const body = await error.context?.json?.()
        if (body?.error && JOIN_MESSAGES[body.error]) reason = body.error
      } catch { /* respuesta sin JSON */ }
    }
    throw new Error(JOIN_MESSAGES[reason])
  }
  await refreshAccess()
  if (status.value === 'needs-code') throw new Error(JOIN_MESSAGES.error)
}

async function claimMember(id) {
  const { error } = await supabase.rpc('claim_member', { p_member: id })
  if (error) {
    throw new Error(isNetworkError(error)
      ? JOIN_MESSAGES.offline
      : 'Este teléfono ya tiene a alguien asignado. Pide ayuda a quien administra la app.')
  }
  await refreshAccess()
}

// Cerrar sesión: este teléfono deja de estar autorizado y olvida a quién estaba vinculado.
// Al volver a entrar se pide el código familiar y se elige de nuevo "¿Quién eres?".
async function leave() {
  try { await supabase.rpc('leave_family') } catch { /* sin conexión: igual se cierra localmente */ }
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
  userId = null
  memberId.value = null
  familyId.value = null
  status.value = 'loading'
  await init()
}

export function useAuth() {
  return {
    status: readonly(status),
    memberId: readonly(memberId),
    familyId: readonly(familyId),
    init,
    join,
    claimMember,
    leave,
  }
}
