"""
E2E API Verification Script for Super Admin & DB connection.
Tests all endpoints against the running backend at localhost:8000.
"""
import asyncio
import sys

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

try:
    import httpx
except ImportError:
    print("[!] httpx not installed, using urllib instead")
    httpx = None

import urllib.request
import urllib.error
import json


def sync_request(method, url, body=None):
    """Simple sync HTTP request using stdlib."""
    data = json.dumps(body).encode() if body else None
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"} if data else {},
        method=method,
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        body_text = e.read().decode() if e.fp else ""
        try:
            return e.code, json.loads(body_text)
        except Exception:
            return e.code, {"detail": body_text}
    except Exception as e:
        return 0, {"detail": str(e)}


def main():
    BASE = "http://localhost:8000"
    results = []
    all_ok = True

    def check(num, label, method, path, body=None, validator=None):
        nonlocal all_ok
        url = f"{BASE}{path}"
        status, data = sync_request(method, url, body)
        ok = status == 200
        tag = "[OK]" if ok else "[FAIL]"
        if not ok:
            all_ok = False
        print(f"\n{num}. {method} {path} -> {status}")
        print(f"   {tag} {label}")
        if ok and validator:
            validator(data)
        elif not ok:
            detail = data.get("detail", str(data)[:200])
            print(f"   Error: {detail}")
        results.append((num, label, status, ok))

    print("=" * 60)
    print("🚀 SUPER ADMIN API & DATABASE CONNECTIVITY TEST")
    print("=" * 60)

    # 1. Super Admin Login
    check(
        1, "Super Admin Login (superadmin / admin123)",
        "POST", "/api/v1/super-admin/login",
        body={"username": "superadmin", "password": "admin123"},
        validator=lambda d: print(
            f"   Token: {d.get('access_token','')[:30]}... | "
            f"Name: {d.get('admin_name')} | Email: {d.get('email')}"
        ),
    )

    # 2. Platform Metrics (DB: Tenant, Subscription, Order, DishAsset tables)
    check(
        2, "Platform Metrics (MRR/ARR/Tenants from PostgreSQL)",
        "GET", "/api/v1/super-admin/metrics",
        validator=lambda d: print(
            f"   MRR: ${d.get('mrr',0)} | ARR: ${d.get('arr',0)} | "
            f"Active Tenants: {d.get('active_tenants')} | "
            f"Trialing: {d.get('trialing_tenants')} | "
            f"Churn: {d.get('churn_rate_pct')}% | "
            f"Orders: {d.get('total_orders_platform')} | "
            f"3D Models: {d.get('total_3d_models')}"
        ),
    )

    # 3. Tenants Directory (DB: Tenant table with pagination)
    first_tenant_id = None
    def capture_tenant(d):
        nonlocal first_tenant_id
        tenants = d.get("tenants", [])
        total = d.get("total", 0)
        print(f"   Total in DB: {total} | Fetched: {len(tenants)}")
        if tenants:
            t = tenants[0]
            first_tenant_id = t["id"]
            print(f"   First: {t['name']} (slug: {t['slug']}, "
                  f"plan: {t['plan_tier']}, status: {t['subscription_status']})")

    check(
        3, "Tenant Directory List (DB: tenants table, paginated)",
        "GET", "/api/v1/super-admin/tenants?page=1&per_page=10",
        validator=capture_tenant,
    )

    # 4. Tenant Detail (DB: Tenant + Order + Dish join)
    if first_tenant_id:
        check(
            4, f"Tenant Detail (ID: {first_tenant_id[:8]}...)",
            "GET", f"/api/v1/super-admin/tenants/{first_tenant_id}",
            validator=lambda d: print(
                f"   Name: {d.get('name')} | Plan: {d.get('plan_tier')} | "
                f"Currency: {d.get('currency')} | "
                f"Stats: Orders={d.get('stats',{}).get('total_orders')}, "
                f"Dishes={d.get('stats',{}).get('total_dishes')}"
            ),
        )
    else:
        print("\n4. SKIPPED — No tenant found in DB")

    # 5. Users List (DB: SuperAdmin table)
    check(
        5, "Platform Users List (DB: super_admins table)",
        "GET", "/api/v1/super-admin/users",
        validator=lambda d: print(
            f"   Total Users: {d.get('total')} | "
            f"Sample: {d.get('users',[{}])[0].get('name','N/A')} ({d.get('users',[{}])[0].get('role','N/A')})"
        ),
    )

    # 6. Platform Settings
    check(
        6, "Platform Settings (Global config)",
        "GET", "/api/v1/super-admin/settings",
        validator=lambda d: print(
            f"   Platform: {d.get('platform_name')} | "
            f"Support Email: {d.get('support_email')} | "
            f"2FA Required: {d.get('require_2fa')}"
        ),
    )

    # 7. AI Health Status (DB: DishAsset, ARInteractionLog)
    check(
        7, "AI 3D Engine Health (DB: dish_assets, ar_interaction_logs)",
        "GET", "/api/v1/super-admin/ai-health",
        validator=lambda d: print(
            f"   TripoSR Status: {d.get('triposr_status')} | "
            f"3D Models: {d.get('total_3d_models_generated')} | "
            f"AR Views: {d.get('total_ar_interactions')} | "
            f"Avg Gen Time: {d.get('avg_generation_time_sec')}s"
        ),
    )

    # 8. Suspend Tenant (if exists)
    if first_tenant_id:
        check(
            8, f"Suspend Tenant Action (ID: {first_tenant_id[:8]}...)",
            "POST", f"/api/v1/super-admin/tenants/{first_tenant_id}/suspend",
            validator=lambda d: print(f"   Result: {d.get('message')}"),
        )

        # 9. Reactivate Tenant
        check(
            9, f"Reactivate Tenant Action (ID: {first_tenant_id[:8]}...)",
            "POST", f"/api/v1/super-admin/tenants/{first_tenant_id}/reactivate",
            validator=lambda d: print(f"   Result: {d.get('message')}"),
        )

    # 10. Submit Support Ticket
    check(
        10, "Submit Support Ticket",
        "POST", "/api/v1/super-admin/support/tickets",
        body={"issue_type": "Bug Report", "subject": "Test Ticket", "description": "E2E verification test"},
        validator=lambda d: print(
            f"   Ticket ID: {d.get('ticket_id')} | Status: {d.get('status')}"
        ),
    )

    # Summary
    print("\n" + "=" * 60)
    passed = sum(1 for _, _, _, ok in results if ok)
    failed = sum(1 for _, _, _, ok in results if not ok)
    total = len(results)

    if all_ok:
        print(f"✅ ALL {total} ENDPOINTS PASSED — API & DB FULLY OPERATIONAL")
    else:
        print(f"⚠️  {passed}/{total} passed, {failed} failed")

    print("=" * 60)

    for num, label, status, ok in results:
        icon = "✅" if ok else "❌"
        print(f"  {icon} {num}. {label} [{status}]")

    print("=" * 60)


if __name__ == "__main__":
    main()
