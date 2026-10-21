import { useState, useEffect } from 'react'
import { 
  useNumeros, 
  NumberGrid, 
  RandomPick, 
  ReserveModal, 
  PrizeGallery, 
  AdminPanel, 
  supabase 
} from './Componentes'

export default function App() {
  const [rifa, setRifa] = useState(null)
  const [premios, setPremios] = useState([])
  const [seleccion, setSeleccion] = useState([])
  const [showModal, setShowModal] = useState(false)
  const [telefonoBuscado, setTelefonoBuscado] = useState('')
  const [misBoletos, setMisBoletos] = useState([])

  const esAdmin = window.location.pathname === '/admin'

  useEffect(() => {
    supabase.from('rifas').select('*').limit(1).single()
      .then(({ data }) => {
        if (data) {
          setRifa(data)
          supabase.from('premios').select('*').eq('rifa_id', data.id).order('orden')
            .then(({ data: p }) => setPremios(p ?? []))
        }
      })
  }, [])

  const numeros = useNumeros(rifa?.id)

  const toggleNumero = (num) => {
    setSeleccion(prev => 
      prev.includes(num) ? prev.filter(n => n !== num) : [...prev, num]
    )
  }

  const buscarBoletos = async (e) => {
    e.preventDefault()
    if (!telefonoBuscado) return
    const { data } = await supabase.rpc('buscar_boletos', { p_telefono: telefonoBuscado })
    setMisBoletos(data ?? [])
  }

  if (esAdmin) return <AdminPanel />
  if (!rifa) return <div className="p-8 text-center text-xl font-sans">Cargando rifa...</div>

  return (
    <div className="min-h-screen bg-[#F6F8F9] p-4 md:p-8 font-sans">
      <header className="mx-auto max-w-4xl text-center mb-8">
        <h1 className="text-4xl font-extrabold text-[#0F4C5C] mb-2">{rifa.titulo}</h1>
        <p className="text-xl font-bold text-amber-600">
          Sorteo: {new Date(rifa.fecha_sorteo).toLocaleString()}
        </p>
        <p className="text-lg text-slate-700 mt-2">Valor por número: <b>${rifa.precio_numero}</b></p>
      </header>

      {premios.length > 0 && (
        <div className="mb-8">
          <PrizeGallery premios={premios} />
        </div>
      )}

      <section className="mx-auto max-w-md bg-white p-4 rounded-2xl shadow mb-8">
        <h3 className="font-bold text-lg mb-2 text-center">Consultar mis boletos</h3>
        <form onSubmit={buscarBoletos} className="flex gap-2">
          <input 
            type="tel" 
            placeholder="Ingresa tu teléfono" 
            value={telefonoBuscado}
            onChange={e => setTelefonoBuscado(e.target.value)}
            className="flex-1 border-2 border-slate-300 rounded-xl px-3 py-2"
          />
          <button className="bg-[#0F4C5C] text-white px-4 py-2 rounded-xl font-bold">Buscar</button>
        </form>
        {misBoletos.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {misBoletos.map(b => (
              <li key={b.numero} className="flex justify-between border-b py-1">
                <span>Número #{String(b.numero).padStart(rifa.digitos, '0')}</span>
                <span className="font-semibold capitalize">{b.estado}</span>
                {b.codigo && <span className="bg-emerald-100 text-emerald-800 px-2 rounded font-mono">{b.codigo}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <main className="mx-auto max-w-5xl bg-white p-6 rounded-3xl shadow">
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-6">
          <RandomPick 
            numeros={numeros} 
            onPick={(n) => !seleccion.includes(n) && setSeleccion([...seleccion, n])} 
          />
          {seleccion.length > 0 && (
            <button 
              onClick={() => setShowModal(true)}
              className="bg-[#1E9E5A] text-white text-xl font-bold px-8 py-3 rounded-xl shadow hover:brightness-110"
            >
              Reservar {seleccion.length} número(s)
            </button>
          )}
        </div>

        <NumberGrid 
          numeros={numeros} 
          seleccion={seleccion} 
          onToggle={toggleNumero} 
          digitos={rifa.digitos} 
        />
      </main>

      {showModal && (
        <ReserveModal 
          rifa={rifa} 
          seleccion={seleccion} 
          onClose={() => setShowModal(false)} 
          onDone={() => {
            setShowModal(false)
            setSeleccion([])
            alert('¡Reserva realizada con éxito!')
          }} 
        />
      )}
    </div>
  )
}