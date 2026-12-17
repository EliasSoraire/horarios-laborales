# Horarios laborales

App para organizar los turnos de 3 compañeros (React + Vite + Supabase).

## Comandos (en PowerShell, dentro de esta carpeta)

| Comando | Para qué sirve |
|---|---|
| `npm install` | Instala lo necesario (una sola vez) |
| `npm run dev` | Abre la app en http://localhost:5173 |
| `npm test` | Prueba las reglas de la rueda, avisos y conteos |
| `npm run test:sql` | Prueba el SQL de Supabase en un Postgres de prueba |
| `npm run build` | Arma la versión para publicar en la carpeta `dist/` |

## Modo de prueba

Sin archivo `.env`, la app arranca con datos de ejemplo y te deja elegir quién sos.
Los datos quedan en el navegador. Abrí otra pestaña para ser otra persona.
Para simular otro día: `http://localhost:5173/?hoy=2027-01-13`.

## Con Supabase

1. Correr `supabase/01_esquema.sql` y después `supabase/02_mis_datos.sql` (con tus datos) en el SQL Editor.
2. Copiar `.env.example` como `.env` y completar URL y clave pública (nunca la `service_role`).

## Dónde está cada cosa

- `src/lib/` — reglas (rueda, pedidos, avisos, conteos) y sus pruebas.
- `src/pantallas/` — las pantallas.
- `src/datos/` — modo de prueba (`demo.js`) y Supabase (`supabase.js`).
- `src/config.js` — nombres, fecha de inicio y feriados del modo de prueba.
- `supabase/` — tablas, funciones, permisos y tus datos.
