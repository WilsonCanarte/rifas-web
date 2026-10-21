// Componentes clave · React + Tailwind + lucide-react + @supabase/supabase-js
// Fuente sugerida (legible para todas las edades): Atkinson Hyperlegible
// Paleta: azul petróleo #0F4C5C · dorado #E0A526 · fondo #F6F8F9
//         semáforo: #1E9E5A (libre) · #F2B01E (pendiente) · #D6403A (vendido)
import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import { Check, Clock, Lock, ChevronLeft, ChevronRight, Dices, MessageCircle, Upload, X } from 'lucide-react'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

const pad = (n, d = 3) => String(n).padStart(d, '0')

/* ---------- Hook: números en tiempo real ---------- */
export function useNumeros(rifaId) {
  const [rows, setRows] = useState([])
  useEffect(() => {
    supabase.from('numeros').select('numero,estado').eq('rifa_id', rifaId).order('numero')
      .then(({ data }) => setRows(data ?? []))
    const ch = supabase.channel('numeros-' + rifaId)
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'numeros', filter: `rifa_id=eq.${rifaId}` },
        ({ new: n }) => setRows(r => r.map(x => x.numero === n.numero ? { ...x, estado: n.estado } : x)))
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [rifaId])
  return rows
}

/* ---------- 1. Galería de premios (hasta 5 fotos) ---------- */
export function PrizeGallery({ premios }) {
  const [i, setI] = useState(0)
  if (!premios.length) return null
  const go = d => setI((i + d + premios.length) % premios.length)
  return (
    <section aria-label="Premios" className="mx-auto max-w-3xl">
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-200">
        <img src={premios[i].imagen_url} alt={premios[i].titulo ?? 'Premio'}
             className="h-full w-full object-cover" />
        <button onClick={() => go(-1)} aria-label="Anterior"
          className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-3 shadow">
          <ChevronLeft /></button>
        <button onClick={() => go(1)} aria-label="Siguiente"
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-3 shadow">
          <ChevronRight /></button>
      </div>
      <div className="mt-3 flex justify-center gap-2">
        {premios.map((p, k) => (
          <button key={p.id} onClick={() => setI(k)} aria-label={`Foto ${k + 1}`}
            className={`h-14 w-14 overflow-hidden rounded-lg border-2 ${k === i ? 'border-[#E0A526]' : 'border-transparent opacity-70'}`}>
            <img src={p.imagen_url} alt="" className="h-full w-full object-cover" /></button>
        ))}
      </div>
    </section>
  )
}

/* ---------- 2. Cuadrícula de números (semáforo) ---------- */
const ESTILO = {
  disponible: 'bg-[#1E9E5A] text-white hover:brightness-110',
  pendiente:  'bg-[#F2B01E] text-slate-900 cursor-not-allowed',
  vendido:    'bg-[#D6403A] text-white cursor-not-allowed',
}
export function NumberGrid({ numeros, seleccion, onToggle, digitos = 3 }) {
  return (
    <div>
      <ul className="mb-4 flex flex-wrap gap-4 text-base" aria-label="Leyenda">
        <li className="flex items-center gap-2"><span className="h-4 w-4 rounded bg-[#1E9E5A]" />Disponible</li>
        <li className="flex items-center gap-2"><span className="h-4 w-4 rounded bg-[#F2B01E]" />Por confirmar</li>
        <li className="flex items-center gap-2"><span className="h-4 w-4 rounded bg-[#D6403A]" />Vendido</li>
      </ul>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
        {numeros.map(({ numero, estado }) => {
          const activo = seleccion.includes(numero)
          return (
            <button key={numero} disabled={estado !== 'disponible'}
              onClick={() => onToggle(numero)} aria-pressed={activo}
              aria-label={`Número ${pad(numero, digitos)}, ${estado}`}
              className={`relative flex h-14 items-center justify-center rounded-xl text-lg font-bold
                transition ${ESTILO[estado]} ${activo ? 'ring-4 ring-[#0F4C5C] ring-offset-2' : ''}`}>
              {pad(numero, digitos)}
              {estado === 'pendiente' && <Clock className="absolute right-1 top-1 h-3.5 w-3.5" />}
              {estado === 'vendido' && <Lock className="absolute right-1 top-1 h-3.5 w-3.5" />}
              {activo && <Check className="absolute right-1 top-1 h-4 w-4" />}
            </button>)
        })}
      </div>
    </div>
  )
}

// Botón "¡Elegir número al azar!"
export function RandomPick({ numeros, onPick }) {
  const libres = numeros.filter(n => n.estado === 'disponible')
  return (
    <button disabled={!libres.length}
      onClick={() => onPick(libres[Math.floor(Math.random() * libres.length)].numero)}
      className="flex items-center gap-2 rounded-xl bg-[#0F4C5C] px-5 py-3 text-lg font-semibold text-white">
      <Dices /> ¡Elegir número al azar!
    </button>)
}

/* ---------- 3. Modal de reserva + comprobante ---------- */
const MAX_MB = 5   // debe coincidir con file_size_limit del bucket
function mensajeSubida(err, file) {
  const m = (err?.message ?? '').toLowerCase(), code = String(err?.statusCode ?? err?.status ?? '')
  if (!navigator.onLine || m.includes('failed to fetch') || m.includes('network'))
    return 'No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.'
  if (code === '413' || m.includes('exceeded') || m.includes('too large') || m.includes('payload'))
    return `La imagen pesa demasiado (máximo ${MAX_MB} MB). Elige una más liviana o reduce su tamaño.`
  if (m.includes('mime') || m.includes('not allowed') || code === '415')
    return 'Formato no permitido. Sube una imagen JPG, PNG o WebP.'
  if (code === '403' || m.includes('row-level security') || m.includes('unauthorized'))
    return 'No se pudo guardar el comprobante por permisos. Envíalo por WhatsApp.'
  return 'No se pudo subir la imagen. Intenta otra vez o envíala por WhatsApp.'
}
const VACIO = { primer_apellido: '', segundo_apellido: '', nombres: '', telefono: '' }
const mismo = (a, b) => ['primer_apellido', 'segundo_apellido', 'nombres', 'telefono']
  .every(k => (a[k] ?? '').trim().toLowerCase() === (b[k] ?? '').trim().toLowerCase())

export function ReserveModal({ rifa, seleccion, onClose, onDone }) {
  const guardado = useMemo(() => JSON.parse(localStorage.getItem('comprador') ?? 'null'), [])
  const [f, setF] = useState(guardado ?? VACIO)
  const [file, setFile] = useState(null)
  const [conflicto, setConflicto] = useState(null)   // pregunta "¿datos actuales o nuevo comprador?"
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const total = (rifa.precio_numero * seleccion.length).toFixed(2)

  async function reservar(via, datos = f) {
    setBusy(true); setError('')
    try {
      let ruta = null
      if (via === 'web' && file) {
        ruta = `${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, '_')}`
        let up
        try { up = await supabase.storage.from('comprobantes').upload(ruta, file) }
        catch (e) { up = { error: e } }                    // fallo de red
        if (up.error) { setError(mensajeSubida(up.error, file)); setBusy(false); return }  // no reserva si no subió
      }
      const { error } = await supabase.rpc('crear_reserva', {
        p_rifa: rifa.id, p_numeros: seleccion, p_comprador: datos,
        p_comprobante: ruta, p_via: via })
      if (error) throw error
      localStorage.setItem('comprador', JSON.stringify(datos))
      if (via === 'whatsapp') {
        const msg = `Hola, soy ${datos.nombres} ${datos.primer_apellido} ${datos.segundo_apellido}. ` +
          `Reservé los números ${seleccion.map(n => pad(n, rifa.digitos)).join(', ')} ` +
          `(total $${total}). Adjunto mi comprobante. Tel: ${datos.telefono}`
        window.open(`https://wa.me/${rifa.whatsapp_admin}?text=${encodeURIComponent(msg)}`, '_blank')
      }
      onDone()
    } catch (e) { setError(e.message || 'No se pudo reservar. Intenta de nuevo.') }
    setBusy(false)
  }

  function enviar(via) {
    if (!f.primer_apellido || !f.nombres || !f.telefono) return setError('Completa apellido, nombres y teléfono.')
    if (via === 'web' && !file) return setError('Adjunta la imagen del comprobante.')
    if (guardado && !mismo(guardado, f)) return setConflicto(via)
    reservar(via)
  }

  const campo = (k, label) => (
    <label className="block text-base font-medium">{label}
      <input value={f[k]} onChange={set(k)} inputMode={k === 'telefono' ? 'tel' : 'text'}
        className="mt-1 w-full rounded-xl border-2 border-slate-300 px-4 py-3 text-lg focus:border-[#0F4C5C] focus:outline-none" />
    </label>)

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">Reservar números</h2>
            <p className="text-lg">{seleccion.map(n => pad(n, rifa.digitos)).join(', ')} · <b>${total}</b></p>
          </div>
          <button onClick={onClose} aria-label="Cerrar"><X /></button>
        </div>

        {conflicto ? (
          <div className="mt-5 rounded-xl bg-amber-50 p-4">
            <p className="text-lg font-semibold">¿Deseas registrar con tus datos actuales o agregar un nuevo comprador?</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <button className="rounded-xl border-2 border-[#0F4C5C] px-4 py-3 font-semibold"
                onClick={() => { const v = conflicto; setConflicto(null); setF(guardado); reservar(v, guardado) }}>
                Usar mis datos guardados</button>
              <button className="rounded-xl bg-[#0F4C5C] px-4 py-3 font-semibold text-white"
                onClick={() => { const v = conflicto; setConflicto(null); reservar(v) }}>
                Agregar nuevo comprador</button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {campo('primer_apellido', 'Primer apellido')}
            {campo('segundo_apellido', 'Segundo apellido')}
            {campo('nombres', 'Nombres')}
            {campo('telefono', 'Teléfono')}
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-slate-300 p-4 text-lg">
              <Upload /> {file ? file.name : 'Subir captura del pago'}
              <input type="file" accept="image/*" className="hidden" onChange={e => {
                const f0 = e.target.files[0]; if (!f0) return
                if (!f0.type.startsWith('image/')) { setFile(null); return setError('El comprobante debe ser una imagen (JPG, PNG o WebP).') }
                if (f0.size > MAX_MB * 1024 * 1024) { setFile(null); return setError(`La imagen pesa ${(f0.size / 1048576).toFixed(1)} MB. El máximo es ${MAX_MB} MB.`) }
                setError(''); setFile(f0) }} />
            </label>
            {error && <p role="alert" className="text-base font-medium text-[#D6403A]">{error}</p>}
            <button disabled={busy} onClick={() => enviar('web')}
              className="w-full rounded-xl bg-[#0F4C5C] py-4 text-lg font-bold text-white">
              Reservar y subir comprobante</button>
            <button disabled={busy} onClick={() => enviar('whatsapp')}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] py-4 text-lg font-bold text-white">
              <MessageCircle /> Enviar comprobante por WhatsApp</button>
            <p className="text-sm text-slate-600">Tus números quedan apartados {rifa.horas_expiracion} horas mientras confirmamos el pago.</p>
          </div>
        )}
      </div>
    </div>
  )
}

/* ---------- 4. Panel de administrador ---------- */
export function AdminPanel() {
  const [sesion, setSesion] = useState(null)
  const [cred, setCred] = useState({ email: '', password: '' })
  const [pagos, setPagos] = useState([])
  const [conteo, setConteo] = useState({ vendido: 0, pendiente: 0, disponible: 0 })
  const [recaudado, setRecaudado] = useState(0)

  useEffect(() => { supabase.auth.getSession().then(({ data }) => setSesion(data.session)) }, [])

  async function cargar() {
    const { data } = await supabase.from('pagos')
      .select('*, rifas(horas_expiracion), compradores(nombres,primer_apellido,segundo_apellido,telefono)')
      .order('created_at', { ascending: false })
    setPagos(data ?? [])
    setRecaudado((data ?? []).filter(p => p.estado === 'aprobado').reduce((s, p) => s + Number(p.monto), 0))
    const { data: n } = await supabase.from('numeros').select('estado')
    const c = { vendido: 0, pendiente: 0, disponible: 0 }
    n?.forEach(x => c[x.estado]++); setConteo(c)
  }
  useEffect(() => {
    if (!sesion) return
    cargar()
    const ch = supabase.channel('admin')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pagos' }, cargar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'numeros' }, cargar)
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [sesion])

  async function login(e) {
    e.preventDefault()
    const { data, error } = await supabase.auth.signInWithPassword(cred)
    if (error) alert('Correo o contraseña incorrectos'); else setSesion(data.session)
  }
  async function verComprobante(ruta) {
    const { data } = await supabase.storage.from('comprobantes').createSignedUrl(ruta, 120)
    window.open(data.signedUrl, '_blank')
  }
  const resolver = (fn, id) => supabase.rpc(fn, { p_pago: id }).then(cargar)

  if (!sesion) return (
    <form onSubmit={login} className="mx-auto mt-20 max-w-sm space-y-3 rounded-2xl bg-white p-6 shadow">
      <h1 className="text-2xl font-bold">Acceso administrador</h1>
      <input type="email" placeholder="Correo" className="w-full rounded-xl border-2 p-3"
        onChange={e => setCred({ ...cred, email: e.target.value })} />
      <input type="password" placeholder="Contraseña" className="w-full rounded-xl border-2 p-3"
        onChange={e => setCred({ ...cred, password: e.target.value })} />
      <button className="w-full rounded-xl bg-[#0F4C5C] py-3 font-bold text-white">Entrar</button>
    </form>)

  const pendientes = pagos.filter(p => p.estado === 'pendiente')
  const horasRestantes = p => Math.max(0, (p.rifas?.horas_expiracion ?? 48) - (Date.now() - new Date(p.created_at)) / 36e5).toFixed(1)
  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[['Vendidos', conteo.vendido, '#D6403A'], ['Pendientes', conteo.pendiente, '#F2B01E'],
          ['Disponibles', conteo.disponible, '#1E9E5A'], ['Recaudado', `$${recaudado.toFixed(2)}`, '#0F4C5C']]
          .map(([t, v, c]) => (
            <div key={t} className="rounded-2xl bg-white p-4 shadow" style={{ borderLeft: `6px solid ${c}` }}>
              <p className="text-base text-slate-600">{t}</p><p className="text-3xl font-bold">{v}</p>
            </div>))}
      </div>

      {pendientes.length > 0 && (
        <div role="status" className="flex items-center gap-2 rounded-xl bg-[#F2B01E] p-4 text-lg font-bold">
          <Clock /> {pendientes.length} pago(s) por confirmar
        </div>)}

      <ul className="space-y-3">
        {pendientes.map(p => (
          <li key={p.id} className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow md:flex-row md:items-center">
            <div className="flex-1">
              <p className="text-lg font-bold">{p.compradores.nombres} {p.compradores.primer_apellido} {p.compradores.segundo_apellido}</p>
              <p>{p.compradores.telefono} · Números: {p.numeros.map(n => pad(n)).join(', ')} · ${p.monto}</p>
              <p className="text-sm text-slate-600">Se libera en {horasRestantes(p)} h · vía {p.via}</p>
            </div>
            {p.comprobante_url && <button onClick={() => verComprobante(p.comprobante_url)}
              className="rounded-xl border-2 px-4 py-2 font-semibold">Ver comprobante</button>}
            <button onClick={() => resolver('aprobar_pago', p.id)}
              className="rounded-xl bg-[#1E9E5A] px-4 py-2 font-bold text-white">Aprobar</button>
            <button onClick={() => resolver('rechazar_pago', p.id)}
              className="rounded-xl bg-[#D6403A] px-4 py-2 font-bold text-white">Rechazar</button>
          </li>))}
      </ul>
    </div>)
}
