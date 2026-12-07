// Actualizaciones de la app (PWA).
// - Revisa si hay versión nueva al abrir, al volver a la app y cada 30 minutos.
// - Si la persona está usando la app, muestra un aviso con el botón "Actualizar".
// - Si sale de la app y no estaba escribiendo un regalo, se actualiza sola en ese momento.
import { ref } from 'vue'
import { registerSW } from 'virtual:pwa-register'

export const updateReady = ref(false)

const CHECK_EVERY_MS = 30 * 60 * 1000
let busy = 0
let updateSW = null
let applying = false

// Formularios abiertos: mientras haya uno, no se recarga sola para no perder lo escrito
export function setBusy(on) {
  busy = Math.max(0, busy + (on ? 1 : -1))
}

export function applyUpdate() {
  if (!updateSW || applying) return
  applying = true
  updateSW(true) // activa la versión nueva y recarga la página
}

export function initUpdates() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      updateReady.value = true
      if (document.hidden && busy === 0) applyUpdate()
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => {
        if (navigator.onLine) registration.update().catch(() => {})
      }
      setInterval(() => { if (!document.hidden) check() }, CHECK_EVERY_MS)
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) check()
        else if (updateReady.value && busy === 0) applyUpdate()
      })
    },
  })
}
