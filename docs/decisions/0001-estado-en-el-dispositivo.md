# 0001 — El estado vive en el dispositivo y en el link

- **Estado:** vigente
- **Registrada:** 2026-12-03 (retroactiva)
- **Código:** `src/lib/tripStorage.ts`, `src/lib/share.ts`

## Contexto

Un repartidor arma su ruta en el teléfono y la usa ese mismo día. Necesita compartirla por WhatsApp con alguien que no tiene la app instalada. No hay equipo de operaciones ni presupuesto mensual.

## Decisión

No hay backend ni base de datos. El viaje activo, el historial (últimos 5) y los puntos de partida recientes (últimos 3) se guardan en `localStorage`. Para compartir, las paradas viajan comprimidas en la URL (`?r=`), con un máximo de 30.

## Por qué

- **Costo fijo cero:** sin base de datos ni servidor, sumar usuarios no suma gasto.
- **Nada que operar:** no hay migraciones, backups ni caídas propias.
- **Sin cuentas:** el usuario abre el link y ya está usando la app. Tampoco se guardan datos personales en un servidor.
- **El caso de uso lo permite:** un repartidor usa un solo teléfono, y un viaje dura horas, no meses.

## Qué resignamos

- El viaje no se ve en otro dispositivo, salvo reenviando el link.
- Si el usuario borra los datos del navegador, pierde el historial.
- Nadie puede asignarle una ruta a otro ni ver cómo va una entrega.
- No sabemos cuántos viajes se crean: no hay datos de uso.
- El link limita el tamaño del viaje a 30 paradas.

## Señal de revisión

- Usuarios que piden ver el viaje en otro dispositivo o recuperar el historial.
- Un encargado que quiere asignar rutas o seguir entregas.
- Viajes de más de 30 paradas que haya que compartir.
- Necesidad de cobrar o de limitar el uso por usuario (hace falta identidad).

## Opciones si se revisa

1. **Links guardados en servidor:** un almacén clave-valor chico que guarda el viaje y devuelve un id corto. Quita el tope de 30 paradas sin introducir cuentas.
2. **Cuentas y base de datos gestionada:** Postgres gestionado con autenticación. Habilita historial entre dispositivos y roles.
3. **Local primero, con sincronización:** el teléfono sigue siendo la fuente y sincroniza cuando hay conexión. Es lo mejor para repartidores con mala señal y lo más complejo de construir.

El payload ya lleva número de versión (`v: 1` en `share.ts`), así que se puede cambiar el formato sin romper los links viejos.
