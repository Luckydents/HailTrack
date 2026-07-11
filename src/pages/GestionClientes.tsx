import { GestionEntidades } from '../components/GestionEntidades'

export function GestionClientes() {
  return (
    <GestionEntidades
      tabla="clientes"
      columnaFk="cliente_id"
      etiqueta="Cliente"
      etiquetaPlural="Clientes"
    />
  )
}
