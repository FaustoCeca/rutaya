# 0006 — La importación usa Claude Sonnet 5.5

- **Estado:** aceptada, sin verificar contra la API real
- **Fecha:** 2026-12-03
- **Código:** `api/extract-stops.ts`
- **Cierra el riesgo abierto 5** del [índice](README.md)

## Contexto

La importación usaba `claude-opus-5`, que ya tiene sucesor, y el README nombraba `claude-haiku-4-5`. El modelo es el mayor factor de costo de la app: es lo único que se paga por uso.

## Decisión

Se pasa a `claude-sonnet-5-5`, sin medir antes la calidad sobre archivos reales. El resto del pedido no cambia: salida estructurada, `effort: "medium"` y fallback del lado del servidor.

## Por qué

Precios publicados por Anthropic el 2026-12-03, en dólares por millón de tokens:

| Modelo | Entrada | Salida | Por importación (estimado) |
|---|---|---|---|
| `claude-opus-5` (anterior) | 5 | 25 | 0,125 |
| `claude-opus-5-5` | 4 | 20 | 0,10 |
| `claude-sonnet-5-5` (elegido) | 2 | 10 | 0,05 |
| `claude-haiku-5-5` | 0,10 | 0,50 | 0,0025 |

El costo por importación supone 10.000 tokens de entrada y 3.000 de salida. Es una estimación: el consumo real no está medido.

- **60% más barato** que el modelo anterior.
- **Punto medio de riesgo:** Haiku 5.5 cuesta 20 veces menos que Sonnet 5.5, pero el motivo original para usar Opus fue que Haiku 4.5 leía mal las planillas desordenadas y los PDF escaneados.
- **Compatible sin cambios de código:** Sonnet 5.5 acepta `effort: "medium"`, salida estructurada y el fallback que ya usa el pedido, según la guía de migración.

## Qué resignamos

- **Calidad sin medir:** no sabemos si Sonnet 5.5 lee los archivos difíciles tan bien como Opus 5.
- **Ahorro que queda sobre la mesa:** si Haiku 5.5 alcanzara, el costo bajaría otras 20 veces.

## Verificación pendiente

- **Llamada real:** el cambio no se probó contra la API; no había API key en el entorno de desarrollo.
- **Tests:** `api/extract-stops.ts` no tiene tests automáticos. Un error en el pedido se vería recién como "No se pudieron detectar las direcciones" al importar.

Antes de llevarlo a producción conviene importar un archivo real en un despliegue de prueba.

## Señal de revisión

- Usuarios que corrigen más direcciones que antes en la pantalla de revisión.
- Importaciones que fallan o cortan por tiempo.
- El gasto mensual sigue siendo alto: medir Haiku 5.5 con archivos reales.
- Anthropic anuncia el retiro del modelo (no antes del 28 de septiembre de 2027).

## Fuentes consultadas el 2026-12-03

- Modelos y precios: <https://platform.claude.com/docs/en/about-claude/models/overview>
- Guía de migración: <https://platform.claude.com/docs/en/models/sonnet-5-5/migration-guide>
