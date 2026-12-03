// Edge Function: valida el código familiar y autoriza este dispositivo.
// Recibe { code } y el JWT de la sesión anónima en Authorization.
// El código nunca se compara en el navegador: se verifica en Postgres contra un hash bcrypt.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4'

const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '*')
  .split(',').map((s) => s.trim()).filter(Boolean)

function cors(origin: string | null) {
  const allow = ALLOWED_ORIGINS.includes('*') ? '*'
    : origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0] ?? ''
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
}

function json(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin')
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) })
  if (req.method !== 'POST') return json({ error: 'metodo_no_permitido' }, 405, origin)

  const url = Deno.env.get('SUPABASE_URL')!
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  // 1. Verificar la sesión (JWT) en el servidor
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'sin_sesion' }, 401, origin)
  const authClient = createClient(url, anonKey, { auth: { persistSession: false } })
  const { data: userData, error: userErr } = await authClient.auth.getUser(token)
  if (userErr || !userData?.user) return json({ error: 'sesion_invalida' }, 401, origin)

  // 2. Leer el código (sin registrarlo en logs)
  let code = ''
  try {
    const body = await req.json()
    code = typeof body?.code === 'string' ? body.code : ''
  } catch { /* cuerpo inválido */ }
  if (code.trim().length < 8 || code.length > 200) return json({ error: 'codigo_incorrecto' }, 400, origin)

  // 3. Validar contra el hash y registrar el dispositivo (con límite de intentos)
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || null
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
  const { data: familyId, error } = await admin.rpc('join_family', {
    p_user: userData.user.id, p_code: code, p_ip: ip,
  })

  if (error) {
    if (error.message?.includes('demasiados_intentos')) return json({ error: 'demasiados_intentos' }, 429, origin)
    console.error('join_family error', error.code)
    return json({ error: 'error_servidor' }, 500, origin)
  }
  if (!familyId) return json({ error: 'codigo_incorrecto' }, 403, origin)

  return json({ ok: true }, 200, origin)
})
