# 0007 — Los errores se explican solos, sin servicio de seguimiento

- **Estado:** aceptada
- **Fecha:** 2026-12-03
- **Código:** `api/extract-stops.ts`, `src/router.ts`, `src/components/planner/AppError.tsx`
- **Cierra el riesgo abierto 3** del [índice](README.md), en parte

## Contexto

La app no registraba ningún error, ni en el servidor ni en el navegador:

- La importación convertía cualquier falla del proveedor en un mismo mensaje genérico y descartaba el detalle.
- Un error al dibujar la pantalla mostraba el aviso por defecto de la librería de rutas: un texto en inglés con el error técnico crudo.
- No había manera de saber cuántos tokens consume una importación.

En el plan Hobby, Vercel guarda los registros de las funciones solo 1 hora (1 día en Pro). Escribir en el registro sirve para depurar en vivo, no para investigar algo que pasó ayer.

Los usuarios de hoy son gente conocida: si algo falla, avisan.

## Decisión

Mientras los usuarios sean conocidos, **el usuario es el monitoreo**. Lo que hace falta es que su aviso alcance para saber la causa:

1. **Causas distinguibles.** La importación devuelve un mensaje y un código distintos para cada causa: presupuesto agotado, servicio saturado, configuración, conexión, archivo rechazado, archivo demasiado largo.
2. **Registro en el servidor.** Cada importación escribe una línea con el resultado, la duración y el consumo de tokens. Nunca el contenido del archivo ni las direcciones.
3. **Mensaje propio al fallar.** Si la app falla al dibujar, muestra "Algo salió mal" y un botón para recargar, en vez del aviso técnico en inglés.

No se agrega ningún servicio externo.

## Por qué

- **Proporcional a la escala:** con pocos usuarios conocidos, una captura de pantalla con el mensaje correcto resuelve el diagnóstico.
- **Nada nuevo que operar ni que pagar.**
- **No sale ningún dato hacia un tercero.**
- **Permite medir el costo real:** el registro incluye los tokens de cada importación. Hasta ahora el costo por importación era una estimación.

## Qué resignamos

- **Sin historial:** el registro dura 1 hora en el plan Hobby.
- **Sin alertas:** nadie avisa si la importación empieza a fallar; depende de que un usuario lo cuente.
- **Fallas que siguen invisibles:** el cálculo de rutas que cae al camino alternativo, las fallas al guardar en el dispositivo y los errores del navegador fuera del dibujado de pantalla.

## Señal de revisión

- Se abre el link a gente que no conocés: un usuario anónimo no avisa, se va.
- Un problema que duró días sin que nadie lo reportara.
- Hace falta saber el gasto por día o por semana, no por importación suelta.

## Opciones si se revisa

1. **Servicio de seguimiento de errores** en la función y en el navegador: historial, agrupación y alertas por mail. Hay que cuidar que no viajen direcciones de clientes.
2. **Plan Pro de Vercel:** 1 día de registros. Mejora el diagnóstico, no agrega alertas.
3. **Enviar los registros a un almacén externo:** historial largo y consultas, con más piezas que operar.

## Fuente consultada el 2026-12-03

- Retención de registros por plan: <https://vercel.com/docs/logs/runtime>
