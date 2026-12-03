# 0008 — Los chequeos corren en un gancho local antes del push, sin CI

- **Estado:** aceptada
- **Fecha:** 2026-12-03
- **Código:** `.githooks/pre-push`
- **Cierra el riesgo abierto 4** del [índice](README.md), en parte

## Contexto

Nada corría el lint ni los tests antes de publicar. Vercel sí frena un deploy con errores de tipos, porque el build ejecuta `tsc`. El repositorio lo mantiene una sola persona.

## Decisión

Un gancho de git `pre-push`, versionado en `.githooks/`, corre el lint, el chequeo de tipos y los tests unitarios antes de cada push. Si alguno falla, el push no sale.

Se activa una vez por copia del repositorio:

```bash
git config core.hooksPath .githooks
```

No se configura integración continua en GitHub.

## Por qué

- **Sin infraestructura:** no hay servicio que configurar ni mantener.
- **Respuesta inmediata:** el error aparece antes de subir, no después.
- **Alcanza para una sola persona:** todo el código pasa por la misma máquina.

## Qué resignamos

- **Se puede saltear** con `git push --no-verify`.
- **Solo existe donde se activó:** una copia nueva del repositorio, otra máquina u otra persona no lo tienen hasta correr el comando.
- **GitHub no muestra el resultado:** un pull request no indica si los chequeos pasaron, y no se puede exigir que pasen para mergear.
- **Los cambios hechos desde la web de GitHub no se chequean.**
- **No corre los tests de punta a punta.**

## Opciones descartadas

- **GitHub Actions con lint, build y tests unitarios:** chequea cada pull request sin depender de la máquina de nadie. Era la opción recomendada en el análisis; se eligió el gancho local por simplicidad.
- **GitHub Actions más tests de punta a punta:** lo anterior, con corridas más lentas.

## Señal de revisión

- Entra una segunda persona a contribuir.
- Llega a producción un error que los tests habrían detectado.
- Se quiere exigir chequeos aprobados antes de mergear.

## Opciones si se revisa

1. **GitHub Actions** con los mismos tres pasos del gancho. El gancho puede quedar como chequeo rápido local.
2. **Sumar los tests de punta a punta** una vez comprobado que pasan de forma estable.
