# 0003 — Rutas, geocoding y tiles salen de servicios públicos gratuitos

- **Estado:** vigente
- **Registrada:** 2026-12-03 (retroactiva)
- **Código:** `src/lib/osrm.ts`, `src/lib/geocoding.ts`, `src/components/planner/MapView.tsx`

## Contexto

La app necesita cuatro cosas de terceros: tiempos y rutas, autocompletado de direcciones, direcciones argentinas con altura, y las imágenes del mapa. Los proveedores comerciales cobran por pedido y exigen cuenta y tarjeta.

## Decisión

Se usan los servicios públicos, llamados directamente desde el navegador:

| Necesidad | Servicio |
|---|---|
| Tiempos y rutas | `router.project-osrm.org` |
| Autocompletado | `photon.komoot.io` |
| Direcciones con altura | Georef (`apis.datos.gob.ar`) |
| Geocoding inverso | `nominatim.openstreetmap.org` |
| Tiles del mapa | `tile.openstreetmap.org` |

## Por qué

- **Costo cero** y sin claves que proteger.
- **La carga se reparte:** cada teléfono llama desde su propia IP. No hay un servidor nuestro concentrando el tráfico de todos.
- **El volumen es bajo:** con el supuesto de 50 usuarios, menos de una llamada por segundo a OSRM entre todos en la hora pico.
- **Se pide poco:** las rutas calculadas no se repiten (`staleTime` infinito en `useTrip.ts`), y el autocompletado espera a que el usuario deje de tipear y tenga 3 caracteres.

## Qué resignamos

- **Sin garantía de servicio:** si OSRM se cae, la app no calcula rutas. No hay a quién reclamar.
- **Dependemos de políticas ajenas:** estos servicios son de uso justo y pueden limitar o bloquear. Las políticas vigentes hay que leerlas; no están verificadas en este registro.
- **Sin datos de tráfico** y con la cobertura de direcciones que tenga OpenStreetMap en cada ciudad.
- **No vemos las fallas:** como las llamadas salen del navegador, un error no deja rastro en ningún lado nuestro.

## Señal de revisión

- Errores de ruta o de búsqueda que se repiten en hora pico.
- Respuestas de bloqueo o límite (HTTP 429 o 403) de cualquiera de los servicios.
- La app pasa a tener uso comercial sostenido: ahí el uso justo deja de aplicar aunque el volumen sea bajo.
- Un cliente que exige disponibilidad.

## Opciones si se revisa

Se pueden cambiar de a uno; no es todo o nada.

1. **Proveedor pago por uso** (rutas, geocoding o tiles): costo variable, sin operar nada. Conviene mientras el volumen sea bajo o irregular.
2. **Servidor propio** (OSRM con el mapa de Argentina, Photon, tiles): costo fijo y trabajo de operación. Conviene cuando el volumen es alto y parejo.
3. **Proxy propio con caché delante del servicio público:** permite medir y cachear, pero concentra todo el tráfico en una IP nuestra y empeora el problema de uso justo. Solo sirve como paso hacia 1 o 2.

Cada servicio se llama desde un solo módulo, así que cambiar de proveedor toca pocos archivos.
