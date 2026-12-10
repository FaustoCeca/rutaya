# 0005 — El endpoint de importación se protege con límites, sin identidad

- **Estado:** aceptada, etapa A a medias (tope de gasto hecho; regla por IP pendiente)
- **Fecha:** 2026-12-03
- **Código afectado:** `api/extract-stops.ts`
- **Cierra los riesgos abiertos 1 y 2** del [índice](README.md)

## Contexto

`/api/extract-stops` es público, no pide autenticación y cada llamada cuesta plata (API de Claude). El único freno es un contador en memoria (20 pedidos por minuto). Amortigua a quien manda pedidos seguidos a una misma instancia, pero no garantiza un tope: cada instancia serverless tiene el suyo.

Hoy los usuarios son gente conocida. El plan es abrir la app a cualquiera que entre con el link, así que la protección no puede depender de saber quién es el usuario.

## Decisión

El objetivo no es impedir todo abuso, sino **ponerle techo al peor día**. Se hace con capas de límites, sin cuentas ni códigos de acceso:

| Capa | Qué acota | Dónde vive |
|---|---|---|
| Tope de gasto mensual | El gasto total, pase lo que pase | Consola de Anthropic |
| Límite por IP | Que un solo origen se lleve todo | Firewall de Vercel |
| Presupuesto diario global | Que un mal día no agote el mes | Contador en un almacén compartido |

## Por qué

- **Sirve igual con conocidos y con anónimos:** no hay que rehacerlo cuando se abra el link.
- **Sin fricción:** el usuario no hace nada distinto.
- **Mantiene la decisión [0001](0001-estado-en-el-dispositivo.md):** no introduce cuentas ni base de datos de usuarios.

### Por qué hacen falta las tres capas

El límite por IP solo no alcanza. El firewall de Vercel cuenta en ventanas de 10 minutos como máximo, así que no puede expresar "5 por día". Con una regla holgada de 10 pedidos cada 10 minutos, una sola IP todavía puede hacer 1.440 importaciones por día. Y no se puede ajustar mucho más: las operadoras móviles suelen poner a muchos clientes detrás de una misma IP, y un límite estricto bloquearía a repartidores reales.

Por eso el techo real lo ponen las capas globales. El límite por IP solo reparte.

## Opciones descartadas

- **Código de acceso:** simple y suficiente para gente conocida, pero hay que tirarlo al abrir el link.
- **Cuentas de usuario:** el mejor control, pero revierte la decisión 0001 y es mucho trabajo para un problema que hoy no existe.

## Qué resignamos

- **No distingue usuarios reales de abuso:** si alguien agota el presupuesto del día, la importación se corta para todos hasta el día siguiente.
- **No hay cuotas por persona.**
- **Una dependencia más** cuando se agregue el contador compartido.

## Plan propuesto

**Etapa A — ahora, sin código ni infraestructura nueva.**

1. Tope de gasto en la consola de Anthropic. **Hecho el 2026-12-03: 20 USD.**
2. **Pendiente.** Una regla de límite por IP en el firewall de Vercel sobre `/api/extract-stops`. El plan Hobby incluye una regla por proyecto, contada por IP, con ventana de 10 segundos a 10 minutos.
3. El contador en memoria de `api/extract-stops.ts` se queda. No garantiza un tope, pero es gratis y cubre un caso que la regla por IP no cubre: muchos orígenes distintos pegándole a la misma instancia. Se reemplaza recién cuando exista el presupuesto diario de la etapa B.

**Etapa B — antes de abrir el link al público.**

4. Presupuesto diario global con un contador en un almacén clave-valor compartido. El plan gratuito de Upstash Redis (500.000 comandos por mes) sobra: es un incremento por importación.
5. Decidir qué pasa si el almacén no responde: dejar pasar (se pierde la protección un rato) o cortar (se pierde la importación un rato).

## Señal de revisión

- El presupuesto diario se agota con uso real, no con abuso: hay que subirlo o cobrar.
- Abuso repetido que agota el presupuesto y deja sin servicio a los usuarios reales: ahí hace falta identidad o un desafío anti-bots.
- Usuarios que necesitan más cuota que el resto.

## Fuentes consultadas el 2026-12-03

- Límites del firewall de Vercel por plan: <https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting>
- Plan gratuito de Upstash Redis: <https://upstash.com/pricing/redis>

Los precios y límites de terceros cambian: revisarlos antes de implementar.
