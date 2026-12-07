// Ventanas a pantalla completa que se cierran con el botón "atrás" del teléfono
// sin cerrar también el formulario o la lista que están debajo.
let closer = null

export function openOverlay(close) {
  closer = close
  history.pushState({ ...(history.state || {}), overlay: true }, '')
}

export function closeOverlay() {
  if (history.state?.overlay) history.back() // el popstate llamará a consumeOverlayPop
  else consumeOverlayPop()
}

export function consumeOverlayPop() {
  if (!closer) return false
  const c = closer
  closer = null
  c()
  return true
}
