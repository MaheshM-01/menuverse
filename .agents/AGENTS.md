# 🚀 Agentic Awesome Skills (AAS) Workspace Governance Rules
## B2B Multi-Tenant AI Restaurant & Kitchen Platform (`4d-menukit` / `menuverse`)

Every code change, feature addition, bug fix, test execution, and deployment in this project MUST strictly follow the **Agentic Awesome Skills (AAS)** 9-Phase Engineering Standard:

---

### 1. 🧠 Phase 1: Planning & Risk Review (`brainstorming`, `idea-os`, `before-you-build`, `feature-tracking`)
- Before making major code changes, evaluate multi-tenant customer session boundaries (`/r/:tenant/table/:id`), active bill order merging, and UI component layout impacts.
- Maintain implementation plan artifacts (`implementation_plan.md`) with explicit user review gates.

---

### 2. 🏗️ Phase 2: Backend Architecture & API Engineering (`backend-dev-guidelines`, `api-platform-builder`)
- All FastAPI endpoints in `backend/app/api/v1/` must be async and strictly typed with Pydantic models.
- Enforce customer-scoped active order lookup (`Order.table_id == table_id AND Order.customer_id == customer_id`) in `order_service.py`.
- Consolidate item quantities (`existing_item.quantity += qty`, `existing_item.subtotal += subtotal`) for same-session re-orders.

---

### 3. 🗄️ Phase 3: Database & Check Constraint Governance (`postgres-best-practices`, `sql-sentinel`)
- All database state mutations must respect PostgreSQL check constraints:
  - `ck_tables_status`: `['EMPTY', 'OCCUPIED_BROWSING', 'FOOD_COOKING', 'FOOD_SERVED', 'PAYMENT_PENDING']`
  - `ck_payments_status`: `['PENDING', 'SUCCESS', 'FAILED']`
- Execute database queries with asyncpg and clean transaction commits to prevent `IntegrityError` failures.

---

### 4. 🧪 Phase 4: E2E Test Automation & Quality Assurance (`qa-test-automation`, `webapp-uat`, `mock-hunter`)
- Mandatory verification: Run `python test_e2e_journey.py` after any backend or database modification to ensure 100% test suite pass (13/13 tests).
- Mandatory build verification: Run `npx vite build` after any frontend UI modification to ensure 0 compilation errors.

---

### 5. 🔒 Phase 5: Security, RBAC & IDOR Defense (`security-auditor`, `api-security-best-practices`, `idor-testing`)
- Validate customer JWT tokens and session ownership on all customer routes.
- Enforce Role-Based Access Control (RBAC) (`owner`, `manager`, `chef`) on kitchen kanban and floor plan management APIs.
- Use parameterized ORM queries to prevent SQL injection vulnerabilities.

---

### 6. 📊 Phase 6: Performance & Canvas Rendering Optimization (`brendangregg-use-tsa`, `frontend-lighthouse`)
- Optimize Three.js 3D dining table canvas rendering in `VisualDiningTable.tsx`.
- Maintain fast Vite build times (~1.5s) and efficient bundle sizes.

---

### 7. 🐛 Phase 7: Systematic Debugging (`systematic-debugging`, `debug-skill`)
- **Zero-Guess Diagnostic Rule**: Inspect exact log files (`task-*.log`) and stack tracebacks before forming diagnostic hypotheses.
- Resolve root cause bugs directly at the source rather than applying superficial patches or swallowing exceptions.

---

### 8. 🚀 Phase 8: DevOps & Pre-Release Gates (`pre-ship-gate`, `dos-verify-done-claims`)
- Verify build cleanliness and test suite success before pushing changes to GitHub.
- Stage, commit with structured conventional commit messages (`feat(v2.0.0): ...`, `fix(v2.0.0): ...`), and push to `release/v2.0.0-major-upgrade`.

---

### 9. 🧠 Phase 9: Memory Governance (`lore`, `project-state-governor`)
- Maintain session memory of running ports (Backend `8000`, Frontend `3000`), localtunnel URLs (`fluffy-kings-greet`), and state progression across environment restarts.
