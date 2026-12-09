# 0009 — El punto de fin es un punto de la lista con rol propio

- **Estado:** aceptada, en implementación
- **Fecha:** 2026-12-05
- **Código:** `src/lib/tsp.ts`, `src/lib/osrm.ts`, `src/lib/share.ts`, `src/hooks/useStops.ts`

## Contexto

Un viaje podía terminar de dos maneras: volviendo al punto de partida o donde el optimizador decidiera. No había forma de decir "termino en este lugar", por ejemplo en casa o en el depósito.

El punto de partida ya existía como un punto de la lista con rol propio: se muestra como "Origen", va primero y nunca cuenta como entrega.

## Decisión

El punto de fin copia el modelo del origen:

- **Se elige** con el botón "Terminar acá" en cualquier punto de la lista. Para terminar en casa o en el depósito, se agrega como cualquier otro punto y se marca.
- **Se muestra** como "Fin", se visita último y no es una entrega: no tiene casilla de entregado ni suma en el contador.
- **Es excluyente con ida y vuelta:** marcar un fin destilda "Volver al punto de partida", y tildar esa casilla quita el fin.
- **El origen no puede ser fin:** eso ya es ida y vuelta.
- **Si se borra el punto marcado como fin,** el viaje vuelve a terminar donde convenga.

## Por qué

- **Un solo modelo para entender:** quien ya sabe usar "Empezar acá" sabe usar "Terminar acá".
- **Sin costo de infraestructura:** el orden de visita se calcula en el teléfono (decisión [0002](0002-optimizacion-en-el-cliente.md)). Fijar el último punto solo le quita libertad al optimizador.
- **No rompe lo que ya existe:** ver "El formato".

## El formato

El viaje se guarda en el dispositivo y viaja en los links con el mismo formato (decisión [0001](0001-estado-en-el-dispositivo.md)). Ese formato no tenía dónde anotar un fin.

Se agrega un dato opcional, sin cambiar la versión del formato:

- Un viaje **sin fin** se guarda exactamente igual que antes. Los links, el historial y el viaje activo que ya existen siguen abriendo.
- Un viaje **con fin** lleva una marca que dice "el último punto es el fin".

Lo que se resigna: un link nuevo con fin, abierto en una pestaña que tenga cargada una versión vieja de la app, ignora la marca y muestra el viaje sin fin. Se corrige al recargar.

Esta es la parte delicada de la función. El algoritmo se puede cambiar cuando haga falta; un formato que ya está guardado en teléfonos y pegado en chats de WhatsApp no.

## Qué resignamos

- **No hay "fines recientes" ni "terminar en mi ubicación actual",** como los que tiene el punto de partida.
- **El fin ocupa un lugar en la lista:** cuenta para el máximo de 30 puntos de un link.
- **Un solo fin por viaje.**

## Señal de revisión

- Usuarios que terminan siempre en el mismo lugar y piden no cargarlo cada vez.
- Pedidos de terminar "donde esté" al final del día.
- Necesidad de un cambio de formato que no se pueda expresar como dato opcional: ahí hay que subir la versión y decidir qué pasa con los links viejos.
