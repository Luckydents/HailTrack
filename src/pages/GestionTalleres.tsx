import { GestionEntidades } from '../components/GestionEntidades'

export function GestionTalleres() {
  return (
    <GestionEntidades
      tabla="talleres"
      columnaFk="taller_id"
      etiqueta="Taller"
      etiquetaPlural="Talleres"
    />
  )
}
