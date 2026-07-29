import { Desplegable } from './Desplegable'
import { useSuplantacion } from '../contexts/SuplantacionContext'

// Barra de soporte del administrador: elige a quién está mirando y lo deja
// siempre a la vista. Es deliberadamente ruidosa — mientras esté activa, lo que
// se ve en pantalla no son los datos propios, y confundirse ahí sale caro.
export function BarraSuplantacion() {
  const { esAdmin, usuarios, usuarioVisto, suplantar } = useSuplantacion()
  if (!esAdmin) return null

  return (
    <div className={'barra-suplantacion' + (usuarioVisto ? ' activa' : '')}>
      <span className="barra-suplantacion-etiqueta">
        {usuarioVisto ? 'Viendo los datos de' : 'Modo administrador'}
      </span>
      {/* Sin cuenta elegida el administrador NO ve "sus datos": ve los de
          todo el mundo, porque es_admin() se los enseña todos. La opción se
          llama por lo que hace. */}
      <Desplegable
        valor={usuarioVisto?.id ?? ''}
        onCambiar={(v) => suplantar(usuarios.find((u) => u.id === v) ?? null)}
        placeholder="Todos los usuarios"
        opciones={[
          { valor: '', etiqueta: 'Todos los usuarios' },
          ...usuarios.map((u) => ({ valor: u.id, etiqueta: `${u.nombre} · ${u.rol}` })),
        ]}
      />
      {usuarioVisto && (
        <button type="button" className="boton-secundario boton-pequeno" onClick={() => suplantar(null)}>
          Salir
        </button>
      )}
    </div>
  )
}
