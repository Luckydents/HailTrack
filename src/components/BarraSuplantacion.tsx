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
      <Desplegable
        valor={usuarioVisto?.id ?? ''}
        onCambiar={(v) => suplantar(usuarios.find((u) => u.id === v) ?? null)}
        placeholder="Mis datos"
        opciones={[
          { valor: '', etiqueta: 'Mis datos' },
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
