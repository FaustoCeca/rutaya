# 0004 — La importación usa una función serverless y la API de Claude

- **Estado:** vigente, con riesgos abiertos
- **Registrada:** 2026-12-03 (retroactiva)
- **Código:** `api/extract-stops.ts`, `vite.config.ts` (réplica en dev)

## Contexto

Los repartidores reciben las direcciones en planillas y PDF sin formato fijo, a veces escaneados. Escribir un parser por formato no escala. Llamar a la API de Claude desde el navegador expondría la API key.

## Decisión

Una única función serverless en Vercel recibe el texto de la planilla o el PDF en base64, llama a Claude con salida estructurada y devuelve una lista de `{ address, locality }`. La geolocalización no pasa por la IA: la hace el navegador con Georef y Photon, y el usuario revisa el resultado antes de cargarlo.

## Por qué

- **Es el único secreto de la app,** y una función serverless alcanza para guardarlo.
- **Se paga por uso:** sin importaciones no hay gasto, ni de servidor ni de modelo.
- **La IA hace solo lo que no se puede programar:** leer un documento desordenado. Las coordenadas salen de fuentes oficiales, así que el modelo no puede inventar una ubicación.
- **El usuario revisa:** un error del modelo se corrige en pantalla antes de crear el viaje.
- **Entradas acotadas:** 30.000 caracteres de texto, 2 MB de PDF y 50 paradas por archivo.

## Qué resignamos

- **Costo variable sin techo propio:** cada importación cuesta, y el costo depende del modelo y del tamaño del archivo.
- **Latencia:** la función tiene hasta 60 segundos; el usuario espera mirando la pantalla.
- **Dependencia de un solo proveedor** para una función clave.
- **Los archivos de los usuarios pasan por un tercero.**

## Riesgos abiertos

Están en el [índice](README.md#riesgos-abiertos): endpoint sin autenticación, rate limit que no limita en total, y errores sin registro. Los dos primeros se deciden en [0005](0005-limites-sin-identidad.md). El modelo que usa la importación se decide en [0006](0006-modelo-de-importacion.md).

## Señal de revisión

- El gasto mensual de la API supera lo que estás dispuesto a pagar.
- Importaciones que cortan por tiempo.
- Aparece uso que no viene de usuarios reales.

## Opciones si se revisa

1. **Tope de gasto en la consola del proveedor:** no evita el abuso, pero le pone techo. Es lo primero.
2. **Identidad mínima:** un código de acceso por usuario o equipo. Permite cortar a uno sin cortar a todos.
3. **Rate limit con almacén compartido:** un contador en un clave-valor externo, por usuario o por IP.
4. **Modelo en cascada:** probar primero con un modelo barato y subir al caro solo si el resultado no convence.
5. **Caché por contenido:** el mismo archivo importado dos veces no vuelve a pagar.
6. **Cola de trabajos:** la importación corre en segundo plano y avisa al terminar. Recién vale la pena con mucho volumen.
