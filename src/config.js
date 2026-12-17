// Datos por defecto del modo de prueba. Con Supabase, estos datos salen de
// la base (archivo supabase/02_mis_datos.sql).

export const PERSONAS_POR_DEFECTO = [
  { id: 1, nombre: 'Elias' },
  { id: 2, nombre: 'Persona 2' },
  { id: 3, nombre: 'Persona 3' },
]

export const CONFIG_POR_DEFECTO = {
  fechaInicio: '2027-01-01',
  avisoDiasSeguidos: 4,
  horaManana: null, // por ejemplo '6 a 14 h'
  horaTarde: null,
}

// Feriados nacionales 2027 (con los trasladables ya movidos al lunes).
// Revisalos con el calendario oficial cuando salga: se cambian desde Saldo.
export const FERIADOS_2027 = [
  { fecha: '2027-01-01', nombre: 'Año Nuevo' },
  { fecha: '2027-02-08', nombre: 'Carnaval' },
  { fecha: '2027-02-09', nombre: 'Carnaval' },
  { fecha: '2027-03-24', nombre: 'Día de la Memoria' },
  { fecha: '2027-03-26', nombre: 'Viernes Santo' },
  { fecha: '2027-04-02', nombre: 'Malvinas' },
  { fecha: '2027-05-01', nombre: 'Día del Trabajador' },
  { fecha: '2027-05-25', nombre: 'Revolución de Mayo' },
  { fecha: '2027-06-20', nombre: 'Paso a la Inmortalidad de Belgrano' },
  { fecha: '2027-06-21', nombre: 'Paso a la Inmortalidad de Güemes' },
  { fecha: '2027-07-09', nombre: 'Día de la Independencia' },
  { fecha: '2027-08-16', nombre: 'Paso a la Inmortalidad de San Martín' },
  { fecha: '2027-10-11', nombre: 'Día de la Diversidad Cultural' },
  { fecha: '2027-11-20', nombre: 'Día de la Soberanía Nacional' },
  { fecha: '2027-12-08', nombre: 'Inmaculada Concepción' },
  { fecha: '2027-12-25', nombre: 'Navidad' },
]

export const HAY_SUPABASE = Boolean(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY,
)
