# 0002 — El orden de visita se resuelve en el navegador

- **Estado:** vigente
- **Registrada:** 2026-12-03 (retroactiva)
- **Código:** `src/lib/tsp.ts`, `src/lib/osrm.ts`

## Contexto

Ordenar las paradas es el problema del viajante (TSP): el costo de la solución exacta crece de forma explosiva con la cantidad de paradas. El servidor público de OSRM ofrece `/trip`, que ordena con una heurística propia.

## Decisión

El navegador pide a OSRM solo la matriz de tiempos (`/table`) y resuelve el orden localmente: exacto con menos de 10 paradas, y 2-opt/Or-opt con varios arranques desde 10. Después pide la geometría real (`/route`). Si algo falla, cae al `/trip` del servidor.

## Por qué

- **El cómputo lo pone el teléfono del usuario:** más usuarios no cuestan más.
- **Mejor resultado:** el orden propio es exacto en los viajes chicos, que son la mayoría.
- **Control del algoritmo:** se puede mejorar sin depender de un tercero.
- **Hay red de seguridad:** el fallback a `/trip` cubre una falla del camino principal.

## Qué resignamos

- El tiempo de cálculo depende del teléfono: uno de gama baja tarda más.
- La matriz crece con el cuadrado de las paradas: 30 paradas son 900 tiempos.
- La matriz usa tiempos sin tráfico; el orden no considera la hora del día.
- No hay ventanas horarias, prioridades ni capacidad del vehículo.

## Señal de revisión

- Demoras visibles al calcular en teléfonos reales.
- Viajes habituales de muchas más paradas que hoy.
- Pedidos de ventanas horarias, varios vehículos o capacidad: eso ya es otro problema (VRP), no un TSP más grande.

## Opciones si se revisa

1. **Web Worker:** saca el cálculo del hilo de la interfaz. Barato y no cambia la arquitectura.
2. **Solver en servidor:** una función que resuelve con más tiempo y memoria. Hace falta para VRP.
3. **Servicio de optimización de terceros:** se paga por uso y se pierde control del algoritmo.
