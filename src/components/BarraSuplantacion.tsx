import { Desplegable } from './Desplegable'
import {
  useSuplantacion,
  VISTA_PROPIA,
  VISTA_TODOS,
} from '../contexts/SuplantacionContext'

// Barra de soporte del administrador: elige qué está mirando y lo deja siempre
// a la vista. Se marca en ámbar en cuanto lo que hay en pantalla no son sus
// datos — ni los de una cuenta ajena ni el conjunto de todas —, porque
// confundirse ahí sale caro.
export function BarraSuplantacion() {
  const { esAdmin, usuarios, vista, usuarioVisto, cambiarVista } = useSuplantacion()
  if (!esAdmin) return null

  const activa = vista !== VISTA_PROPIA

  const etiqueta =
    vista === VISTA_PROPIA
      ? 'Modo administrador'
      : vista === VISTA_TODOS
        ? 'Viendo'
        : 'Viendo los datos de'

  return (
    <div className={'barra-suplantacion' + (activa ? ' activa' : '')}>
      <span className="barra-suplantacion-etiqueta">{etiqueta}</span>
      <Desplegable
        valor={vista}
        onCambiar={cambiarVista}
        placeholder="Mis datos"
        opciones={[
          { valor: VISTA_PROPIA, etiqueta: 'Mis datos' },
          { valor: VISTA_TODOS, etiqueta: 'Todos los usuarios' },
          ...usuarios.map((u) => ({ valor: u.id, etiqueta: `${u.nombre} · ${u.rol}` })),
        ]}
      />
      {activa && (
        <button
          type="button"
          className="boton-secundario boton-pequeno"
          onClick={() => cambiarVista(VISTA_PROPIA)}
        >
          Volver a mis datos
        </button>
      )}
      {usuarioVisto && <span className="nota-campo">{usuarioVisto.email}</span>}
    </div>
  )
}
