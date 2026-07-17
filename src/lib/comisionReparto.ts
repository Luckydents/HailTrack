// Reparto de comisión de un presupuesto entre las 3 partes: técnico, empresa
// (de PDR) y taller (el cliente). Las comisiones NOMINALES son lo que puso cada
// perfil; el reparto EFECTIVO aplica la absorción cuando falta el técnico o la
// empresa. La suma de las partes presentes debe dar 100% (la ficha avisa si no).

export interface Reparto {
  tecnico: number
  empresa: number
  taller: number
}

// Reparto efectivo para facturar. Absorción:
// - Sin técnico (empresa creadora, sin técnico colaborador): la empresa absorbe
//   la parte del técnico (empresa += tecnico, tecnico = 0).
// - Sin empresa (técnico creador, sin empresa colaboradora): el técnico absorbe
//   la parte de la empresa (tecnico += empresa, empresa = 0).
export function repartoEfectivo(
  base: Reparto,
  args: { hayTecnico: boolean; hayEmpresa: boolean }
): Reparto {
  let { tecnico, empresa } = base
  const { taller } = base

  if (!args.hayTecnico) {
    empresa += tecnico
    tecnico = 0
  }
  if (!args.hayEmpresa) {
    tecnico += empresa
    empresa = 0
  }
  return { tecnico, empresa, taller }
}

// Suma de las partes que están presentes (para el aviso de "debe sumar 100%").
export function sumaReparto(
  base: Reparto,
  args: { hayTecnico: boolean; hayEmpresa: boolean }
): number {
  return (
    (args.hayTecnico ? base.tecnico : 0) +
    (args.hayEmpresa ? base.empresa : 0) +
    base.taller
  )
}

// ¿Cuadra el reparto? true si las partes presentes suman 100 (con tolerancia por
// decimales).
export function repartoCuadra(
  base: Reparto,
  args: { hayTecnico: boolean; hayEmpresa: boolean }
): boolean {
  return Math.abs(sumaReparto(base, args) - 100) < 0.01
}
