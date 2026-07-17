import { GestionEntidades } from '../components/GestionEntidades'
import { ClientesConUsuario } from '../components/ClientesConUsuario'

export function GestionClientes() {
  return (
    <GestionEntidades
      tabla="clientes"
      columnaFk="cliente_id"
      etiqueta="Cliente"
      etiquetaPlural="Clientes"
      encabezadoExtra={<ClientesConUsuario />}
    />
  )
}
