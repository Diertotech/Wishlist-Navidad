<script setup>
import { ref, computed, watch } from 'vue'
import { useAuth } from '../composables/useAuth.js'
import { useWishlist } from '../composables/useWishlist.js'
import MemberAvatar from './MemberAvatar.vue'
import { APP_NAME } from '../config/family.js'

const { status, join, claimMember } = useAuth()
const { members, avatarUrls, load, loadError } = useWishlist()

const code = ref('')
const busy = ref(false)
const error = ref('')
const chosen = ref(null)

const chosenMember = computed(() => members.value.find((m) => m.id === chosen.value))

watch(status, (s) => { if (s === 'needs-member') load() }, { immediate: true })

async function submitCode() {
  if (busy.value || !code.value.trim()) return
  busy.value = true
  error.value = ''
  try {
    await join(code.value)
    code.value = '' // no se guarda en ningún lado
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}

async function confirmMember() {
  if (busy.value || !chosen.value) return
  busy.value = true
  error.value = ''
  try {
    await claimMember(chosen.value)
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="access">
    <h1 class="title">{{ APP_NAME }}</h1>

    <!-- Paso 1: código familiar -->
    <form v-if="status === 'needs-code'" class="panel narrow" @submit.prevent="submitCode">
      <h2>Bienvenido</h2>
      <p>Escribe el código familiar que te compartieron. Solo se pide una vez en este teléfono.</p>
      <label for="family-code">Código familiar</label>
      <input
        id="family-code"
        v-model="code"
        type="text"
        autocomplete="off"
        autocapitalize="off"
        autocorrect="off"
        spellcheck="false"
        enterkeyhint="go"
        maxlength="200"
        required
      />
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button class="btn primary wide" type="submit" :disabled="busy">
        {{ busy ? 'Comprobando…' : 'Entrar' }}
      </button>
    </form>

    <!-- Paso 2: ¿quién eres? -->
    <div v-else-if="status === 'needs-member'" class="narrow">
      <template v-if="!chosenMember">
        <h2>¿Quién eres?</h2>
        <p class="muted">Toca tu nombre. Así podrás anotar tus regalos.</p>
        <p v-if="loadError" class="error" role="alert">{{ loadError }}</p>
        <div class="member-grid">
          <button
            v-for="(m, i) in members"
            :key="m.id"
            type="button"
            class="member-card"
            @click="chosen = m.id"
          >
            <MemberAvatar :member="m" :index="i" :photo-url="avatarUrls[m.avatar_path] || ''" :size="88" />
            <span class="member-name">{{ m.display_name }}</span>
          </button>
        </div>
      </template>

      <div v-else class="panel" role="dialog" aria-labelledby="confirm-who">
        <MemberAvatar
          :member="chosenMember"
          :index="members.indexOf(chosenMember)"
          :photo-url="avatarUrls[chosenMember.avatar_path] || ''"
          :size="96"
        />
        <h2 id="confirm-who">¿Eres {{ chosenMember.display_name }}?</h2>
        <p class="muted">Este teléfono quedará como el de {{ chosenMember.display_name }}. Si te equivocas, puedes cerrar sesión y elegir de nuevo.</p>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <div class="stack">
          <button class="btn primary wide" type="button" :disabled="busy" @click="confirmMember">
            {{ busy ? 'Guardando…' : `Sí, soy ${chosenMember.display_name}` }}
          </button>
          <button class="btn wide" type="button" :disabled="busy" @click="chosen = null; error = ''">
            No, elegir otra persona
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
