# Etapas de crecimiento

Qué se rompe primero si RutaYa crece mucho más que x5, y qué opciones hay en cada etapa. No es un plan para construir ahora: es el orden en que conviene mirar.

Los rangos de usuarios son orientativos. Lo que manda es la **señal**, no el número.

## Idea central

Crecer rápido no obliga a construir todo antes. Obliga a dos cosas:

1. **Saber qué se rompe primero** y poder verlo cuando pasa.
2. **Mantener barato el cambio:** las decisiones fáciles de revertir se toman rápido; las difíciles de revertir (el modelo de datos, las cuentas, el formato de los links) se piensan antes.

## Orden de rotura

| Orden | Qué se rompe | Por qué primero |
|---|---|---|
| 1 | Costo de la importación | Es lo único que cuesta plata por uso, y está abierto. |
| 2 | Tiles y rutas públicas | Dependen de políticas de uso justo de terceros. |
| 3 | Falta de visibilidad | Sin registro de errores, los problemas 1 y 2 se descubren tarde. |
| 4 | Falta de cuentas | Aparece cuando hay equipos, no cuando hay más individuos. |
| 5 | Cómputo en el cliente | Solo si cambia el tipo de problema (varios vehículos, ventanas horarias). |

## Etapa 0 — Hoy hasta x5 (decenas de usuarios)

La arquitectura no cambia. El trabajo es cerrar los riesgos que no dependen de la escala.

- Tope de gasto en el proveedor de IA.
- Protección mínima del endpoint de importación.
- Registro de errores.
- CI con lint y tests.

## Etapa 1 — Cientos de usuarios

**Señales:** el gasto de IA se nota en la factura, aparecen errores de mapa en hora pico, no sabés cuánta gente usa la app.

| Problema | Opciones |
|---|---|
| Costo de importación | Identidad mínima y cuota por usuario; modelo en cascada; caché por contenido. |
| Tiles | Proveedor de tiles con clave y plan gratuito o pago. Es el cambio más barato y el que antes conviene hacer. |
| Visibilidad | Seguimiento de errores en el navegador y en la función; métricas de uso básicas. |

## Etapa 2 — Miles de usuarios

**Señales:** bloqueos de los servicios públicos, pedidos de equipos y empresas, usuarios que quieren su historial.

| Problema | Opciones |
|---|---|
| Rutas y geocoding | Proveedor pago por uso (costo variable, nada que operar) o servidor propio (costo fijo, hay que operarlo). El punto de cruce depende del volumen: se calcula con datos reales de uso. |
| Cuentas y datos | Base de datos gestionada con autenticación. Modelo con empresa → repartidores desde el primer día, porque cambiarlo después es caro. |
| Links | Guardados en servidor con id corto, sin tope de paradas. |
| Cobro | Si hay costo por usuario, tiene que haber ingreso por usuario o un límite de uso gratuito. |

## Etapa 3 — Decenas de miles o más

**Señales:** el costo de terceros es la línea más grande del presupuesto; una caída afecta a clientes que pagan.

| Problema | Opciones |
|---|---|
| Rutas | OSRM propio con el mapa de Argentina, con más de una instancia. |
| Importación | Cola de trabajos, procesamiento en segundo plano y reintentos. |
| Disponibilidad | Monitoreo con alertas, respaldo entre proveedores, objetivos de servicio escritos. |
| Optimización | Solver en servidor si aparecen varios vehículos o ventanas horarias. |

## Lo que ya está bien preparado

- **Formato de viaje versionado** (`v: 1` en `src/lib/share.ts`): se puede cambiar sin romper links viejos.
- **Un módulo por servicio externo** (`osrm.ts`, `geocoding.ts`): cambiar de proveedor toca pocos archivos.
- **Fallback en el cálculo de rutas** (`fetchTrip` en `osrm.ts`).
- **La IA no decide coordenadas:** cambiar de modelo no afecta la precisión de las ubicaciones.

## Lo que conviene no hacer todavía

- **Microservicios, colas o Kubernetes:** no hay ningún problema actual que resuelvan, y suman costo y operación.
- **Servidor propio de rutas:** con este volumen cuesta más que lo que ahorra.
- **Cuentas de usuario "por las dudas":** agregan fricción al producto y datos personales que cuidar, sin un pedido concreto detrás.
