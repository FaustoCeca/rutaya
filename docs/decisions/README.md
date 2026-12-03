# Decisiones de arquitectura

Registro corto de las decisiones de arquitectura de RutaYa: qué se eligió, por qué, qué se resignó y **qué señal indicaría que hay que revisarla**. La idea no es defender cada decisión para siempre, sino saber cuándo dejó de ser válida.

Los primeros cuatro registros se escribieron de forma retroactiva el 2026-12-03: la app ya funcionaba así, acá queda el razonamiento.

## Contexto de escala

- **Hoy:** muy pocos usuarios (número exacto a confirmar).
- **Horizonte de trabajo:** x3 a x5 sobre eso.
- **Supuesto para las cuentas:** 10 usuarios hoy → 50 con x5, 2 viajes por día, 15 paradas por viaje. Si el número real es otro, las cuentas cambian pero las conclusiones no, salvo que sea un orden de magnitud más.

Con ese supuesto, el peor caso (todas las paradas cargadas a mano) son unas 2.800 llamadas diarias a OSRM repartidas entre los teléfonos de los usuarios. La arquitectura actual lo soporta sin cambios.

## Registros

| # | Decisión | Estado |
|---|---|---|
| [0001](0001-estado-en-el-dispositivo.md) | El estado vive en el dispositivo y en el link, sin backend ni base de datos | Vigente |
| [0002](0002-optimizacion-en-el-cliente.md) | El orden de visita se resuelve en el navegador | Vigente |
| [0003](0003-servicios-publicos-de-mapas.md) | Rutas, geocoding y tiles salen de servicios públicos gratuitos | Vigente |
| [0004](0004-importacion-serverless-con-ia.md) | La importación de archivos usa una función serverless y la API de Claude | Vigente, con riesgos abiertos |
| [0005](0005-limites-sin-identidad.md) | El endpoint de importación se protege con límites, sin identidad | Aceptada, etapa A a medias |
| [0006](0006-modelo-de-importacion.md) | La importación usa Claude Sonnet 5.5 | Aceptada, sin verificar contra la API real |
| [0007](0007-errores-que-se-explican-solos.md) | Los errores se explican solos, sin servicio de seguimiento | Aceptada |
| [0008](0008-gancho-local-sin-ci.md) | Los chequeos corren en un gancho local antes del push, sin CI | Aceptada |

Ver también: [Etapas de crecimiento](crecimiento.md).

## Riesgos abiertos

No dependen de la cantidad de usuarios: valen igual con 5 que con 500. Los riesgos 1 y 2 ya tienen decisión en [0005](0005-limites-sin-identidad.md): el tope de gasto está puesto y la regla por IP sigue pendiente. Los riesgos 3 y 4 se deciden en [0007](0007-errores-que-se-explican-solos.md) y [0008](0008-gancho-local-sin-ci.md), que los cierran solo en parte.

1. **Endpoint de importación abierto.** `/api/extract-stops` no pide autenticación y llama a un modelo caro. Una sola persona con un script alcanza para gastar la API key.
2. **Rate limit sin tope garantizado.** El contador de `api/extract-stops.ts` vive en memoria por instancia. Amortigua a quien manda pedidos seguidos a una misma instancia, pero cuando hay más de una atendiendo cada una cuenta por separado: no hay un tope total.
3. **Errores invisibles.** Los `catch {}` de la importación y del cálculo de rutas no registran nada. Una falla en producción solo se conoce si un usuario avisa.
4. **Sin CI.** Nada corre los tests ni el lint antes de un deploy.
5. ~~El README y el código no coinciden.~~ Resuelto en [0006](0006-modelo-de-importacion.md): los dos dicen `claude-sonnet-5-5`.

## Formato de un registro

- **Contexto:** qué problema había y con qué restricciones.
- **Decisión:** qué se eligió.
- **Por qué:** el razonamiento, con números cuando los hay.
- **Qué resignamos:** lo que esta decisión no permite.
- **Señal de revisión:** el hecho observable que la invalida.
- **Opciones si se revisa:** por dónde seguir, sin elegir todavía.
