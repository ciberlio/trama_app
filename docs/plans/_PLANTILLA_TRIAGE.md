# Triage de Iteración — `<Título o Lote de Observaciones>`

> **Fecha:** `YYYY-MM-DD`  
> **Origen:** `Uso real en proyecto` | `Revisión en localhost:5175`  
> **Baseline:** `<commit / tag actual>`

---

## 1. Clasificación y Filtro de Problema Real

Todo pedido u observación pasa por esta tabla antes de entrar a `/grill-me` o a un plan técnico. Si un ítem no resuelve una fricción real de uso o su costo/riesgo supera el beneficio, se difiere explícitamente al backlog.

| # | Observación / Pedido | Problema real de uso que resuelve | ¿Qué pasa si NO lo hacemos ahora? | Factibilidad | Complejidad | Riesgo de regresión | Decisión (`Entra` / `Backlog` / `Descartar`) |
|---|---|---|---|---|---|---|---|
| 1 | `<Resumen corto>` | `<Fricción concreta en trabajo real>` | `<Impacto real de postergarlo>` | Alta / Media / Baja | Baja / Media / Alta | Bajo / Medio / Alto | `Entra` |

---

## 2. Agrupación Recomendada de Ejecución

- **Lote inmediato (esta iteración):** `<Ítems aprobados acoplados al mismo subsistema>`
- **Requiere `/grill-me` previo:** `Sí / No` *(listar solo decisiones ambiguas de UX o datos)*
- **Requiere Mockup HTML (`visual-proposal-mockups`):** `Sí / No` *(solo si introduce paneles, modales, layouts o rediseño de tarjetas)*
- **Diferido a Backlog:** `<Ítems postergados para no inflar alcance>`
