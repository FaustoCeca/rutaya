# E2E Tests: Planner

**Suite ID:** `PLANNER`
**Feature:** Planificación de rutas de entrega: agregar paradas, calcular la ruta óptima, crear/terminar viajes y compartirlos por link.

Todas las APIs externas (OSRM, Photon, Georef, Nominatim, tiles OSM) se mockean en `tests/helpers.ts`; cada tramo de ruta responde 10 min / 3 km.

---

## `PLANNER-E2E-001` — Planificar una ruta con el buscador

**Priority:** `critical`

**Flow:** Buscar y agregar dos paradas → ver resumen "2 paradas · 10 min · 3 km" → expandir panel → marcar el punto de partida con "Empezar acá".

**Key verification points:** resumen con totales; sin punto de partida elegido "Crear viaje" está deshabilitado y se ofrece el selector "¿Desde dónde salís?"; al marcarlo la parada muestra "Origen" y el botón se habilita.

## `PLANNER-E2E-002` — Ida y vuelta

**Priority:** `high`

**Flow:** Con 2 paradas cargadas, activar "Volver al punto de partida".

**Key verification points:** el resumen suma el tramo de vuelta (20 min · 6 km); aparece la fila "Vuelta al origen".

## `PLANNER-E2E-003` — Crear viaje y persistencia

**Priority:** `critical`

**Flow:** Cargar 2 paradas → marcar el punto de partida → "Crear viaje" → recargar la página.

**Key verification points:** badge "Viaje en curso"; el buscador desaparece (edición bloqueada); tras reload el viaje sigue activo (localStorage).

## `PLANNER-E2E-004` — Terminar viaje e historial

**Priority:** `high`

**Flow:** Crear viaje (con punto de partida marcado) → "Terminar viaje" → confirmar en el diálogo → expandir panel.

**Key verification points:** vuelve al editor vacío; el viaje aparece en "Viajes anteriores" con su origen.

## `PLANNER-E2E-005` — Abrir link compartido

**Priority:** `critical`

**Preconditions:** `?r=` generado con `encodeRouteState` real (helpers.buildShareParam).

**Flow:** Abrir `/?r=<payload>` → "Guardar como mi viaje".

**Key verification points:** badge "Viaje recibido" con resumen calculado; al guardarlo pasa a "Viaje en curso".

## `PLANNER-E2E-006` — Link inválido

**Priority:** `medium`

**Flow:** Abrir `/?r=enlace-invalido`.

**Key verification points:** toast "El enlace no es válido"; cae al editor vacío.

## `PLANNER-E2E-007` — Tour de bienvenida

**Priority:** `medium`

**Preconditions:** primera visita (sin flags en localStorage).

**Flow:** Abrir la app → cerrar el tour con "¡Empezar!".

**Key verification points:** el tour aparece solo en la primera visita y se puede cerrar.

## `PLANNER-E2E-008` — Historial de puntos de partida

**Priority:** `high`

**Flow:** Crear un viaje con origen marcado → terminarlo → elegir ese origen desde las partidas rápidas del selector.

**Key verification points:** el origen del viaje anterior aparece como botón de partida rápida (se guardan los últimos 3); al tocarlo queda elegido como punto de partida ("Salís desde …").

## `PLANNER-E2E-011` — Marcar un punto de fin

**Priority:** `critical`

**Preconditions:** `/table` de OSRM mockeado con tramos cortos Obelisco–Caminito–Congreso (`helpers.mockNearPlaces`), así sin fin fijo Caminito se visita segundo.

**Flow:** Cargar 3 paradas → marcar Obelisco con "Empezar acá" → "Terminar acá" en Caminito → "Crear viaje".

**Key verification points:** el origen no ofrece "Terminar acá"; Caminito pasa al último lugar de la lista con la etiqueta "Fin" y el botón "Quitar fin"; el link "Abrir en Google Maps" sale del origen y tiene a Caminito como destino.

## `PLANNER-E2E-012` — Fin e ida y vuelta son excluyentes

**Priority:** `high`

**Flow:** Con 3 paradas y origen marcado, activar "Volver al punto de partida" → "Terminar acá" en Caminito → volver a tildar la vuelta → "Terminar acá" en Congreso → "Quitar fin".

**Key verification points:** marcar el fin destilda la vuelta (desaparece "Vuelta al origen" y el resumen vuelve a 20 min · 6 km); tildar la vuelta quita el "Fin"; "Quitar fin" saca la etiqueta sin borrar la parada ni volver a tildar la vuelta.

## `PLANNER-E2E-013` — Viaje en curso con punto de fin

**Priority:** `critical`

**Flow:** Origen Obelisco, fin Caminito → "Crear viaje" → recargar → marcar Congreso entregada → "Terminar viaje" → reabrir el viaje desde "Viajes anteriores".

**Key verification points:** el fin no tiene casilla de entregado ni suma ("Entregadas 0 de 1"); el fin sigue tras el reload; con todo entregado se mantiene "¡Todas las paradas entregadas!" y "Ir a la próxima parada" lleva al fin; el viaje reabierto del historial conserva el "Fin".

## `PLANNER-E2E-014` — Link compartido con punto de fin

**Priority:** `critical`

**Preconditions:** el share sheet nativo se reemplaza para capturar el link (`helpers.captureNativeShare`); el receptor es otro contexto del navegador, sin el viaje de quien comparte.

**Flow:** Crear un viaje con fin en Caminito → "Compartir" → abrir el link en el otro contexto.

**Key verification points:** el receptor ve "Viaje recibido" con las mismas 3 paradas y Caminito último, con la etiqueta "Fin".
