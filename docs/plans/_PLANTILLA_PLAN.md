# Plan de Implementación — `<Nombre de la Feature o Mejora>`

> **Baseline:** TRAMA `<versión / commit SHA>` (`D:\NetworKnight\Documents\Antigravity\trama-app`)  
> **Nivel de riesgo:** `Bajo-Medio` *(máx. 1 ronda auditoría PLAN + 1 ronda DIFF)* | `Alto` *(máx. 2 rondas PLAN + 1 ronda obligatoria DIFF)*  
> **Problema real y criterio de éxito:** `<1 oración describiendo qué fricción real resuelve y cómo se mide que quedó resuelta>`  
> **Informe de auditoría asociado:** `docs/plans/<mismo-nombre>.audit.md`

---

## 1. Decisiones Vinculantes e Invariantes (Innegociables)

*(Todo lo declarado en esta sección es contrato obligatorio; el agente no puede desviarse sin detenerse y consultar).*

- **Alcance incluido:**
  - `<Decisión cerrada 1>`
- **Exclusiones duras:**
  - `<Qué NO se toca ni se agrega>`
- **Contratos de datos y persistencia (`schemaVersion = 1`):**
  - `<Campos nuevos en LienzoObject / WeaveCardNode / WorkspaceState, retrocompatibilidad y rutas de portabilidad>`
- **Invariantes de seguridad, archivos protegidos y bundle:**
  - Seguridad H2 (`HtmlEmbedBody` sin `allow-same-origin`), 100 % español en `src/i18n/`, `InteractiveWorkspace.tsx` intacto fuera de contrato mínimo, `index-*.js < 500 kB`, puerto `5175`.

---

## 2. Criterios de Aceptación Observables (Definition of Done)

*(Comportamientos concretos verificables en tests o en `http://localhost:5175`, sin atarlos a números de línea internos).*

1. `[ ]` `<Comportamiento observable 1 — ej. Al recargar con F5, ocurre X sin montar Y>`
2. `[ ]` `<Comportamiento observable 2 — ej. Ctrl+Z revierte atómicamente en 1 paso>`
3. `[ ]` `[ ]` `npx.cmd tsc -b` (0 errores), `npm.cmd run test` (100 % verde, incl. `portabilityContract` y `workflowStateE2E`) y `npm.cmd run build` (0 warnings, `index-*.js < 500 kB`).

---

## 3. Guía de Implementación Sugerida (Adaptable con Reporte de Desvíos)

*(Arquitectura interna recomendada. Si al codificar aparece un caso borde real que aconseja ajustar una fórmula o validación interna sin violar la Sección 1, el agente puede aplicarlo declarándolo obligatoriamente en «Desvíos respecto al Plan»).*

### Mapa de archivos previstos
- **Nuevos:** `<rutas>`
- **Modificados:** `<rutas>`

### Diseño técnico sugerido
- `<Módulos, flujos de datos y manejo de estado>`

---

## 4. Sub-etapas Incrementales (Cortes Verificables)

### Sub-etapa 1 — `<Contratos / Motor Puro + Tests>`
- **Entregable:** `<Archivos y tests>`
- **Compuerta:** `npx.cmd tsc -b` + `npm.cmd run test` + reporte de desvíos + commit tras aprobación.

### Sub-etapa 2 — `<Integración UI / Flujo Completo>`
- **Entregable:** `<Archivos>`
- **Cómo probarlo en `http://localhost:5175` (3 pasos):**
  1. `<Dónde entrar>`
  2. `<Qué acción ejecutar>`
  3. `<Qué resultado confirmar>`
- **Compuerta:** `npx.cmd tsc -b` + `npm.cmd run test` + `npm.cmd run build` + reporte de desvíos + commit tras aprobación.

---

## 5. Prompts de Auditoría (`auditoria-diff-puntual`)

- **Antes de implementar (Modo `PLAN`):**
  `Usa la skill auditoria-diff-puntual en modo PLAN sobre D:\NetworKnight\Documents\Antigravity\trama-app\docs\plans\<este-archivo>.md.`
- **Antes del cierre final (Modo `DIFF` sobre código real):**
  `Usa la skill auditoria-diff-puntual en modo DIFF sobre D:\NetworKnight\Documents\Antigravity\trama-app tomando como BASE=<commit-base> contra docs/plans\<este-archivo>.md.`
