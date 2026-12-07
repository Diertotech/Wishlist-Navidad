<script setup>
import { onMounted, onBeforeUnmount } from 'vue'
import { useAuth } from './composables/useAuth.js'
import FamilyAccess from './components/FamilyAccess.vue'
import FamilyWishlist from './components/FamilyWishlist.vue'
import { APP_NAME } from './config/family.js'
import { updateReady, applyUpdate } from './lib/appUpdate.js'

const { status, init } = useAuth()

function onResume() {
  // Al volver a la app, revalidar acceso si aún no está listo (ej. se abrió sin internet)
  if (!document.hidden && status.value !== 'ready') init()
}

onMounted(() => {
  init()
  document.addEventListener('visibilitychange', onResume)
  window.addEventListener('online', onResume)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onResume)
  window.removeEventListener('online', onResume)
})
</script>

<template>
  <div class="shell">
    <div v-if="updateReady" class="update-banner" role="status">
      <span>Hay una versión nueva de la app.</span>
      <button class="btn small primary" type="button" @click="applyUpdate">Actualizar</button>
    </div>

    <p v-if="status === 'loading'" class="center-msg" role="status">Cargando…</p>

    <section v-else-if="status === 'not-configured'" class="panel narrow">
      <h1 class="title">{{ APP_NAME }}</h1>
      <p>Falta configurar Supabase. Crea el archivo <code>.env.local</code> como indica el README.</p>
    </section>

    <section v-else-if="status === 'offline' || status === 'error'" class="panel narrow" role="alert">
      <h1 class="title">{{ status === 'offline' ? 'Sin conexión' : 'Algo salió mal' }}</h1>
      <p>
        {{ status === 'offline'
          ? 'Para ver y anotar regalos se necesita internet. Revisa el wifi o los datos.'
          : 'No se pudo abrir la lista en este momento.' }}
      </p>
      <button class="btn primary" type="button" @click="init">Reintentar</button>
    </section>

    <FamilyAccess v-else-if="status === 'needs-code' || status === 'needs-member'" />

    <FamilyWishlist v-else />
  </div>
</template>
