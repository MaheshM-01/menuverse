# Phase 5: DevOps & Deployment Architecture Plan (Complete)

This document covers the **complete deployment strategy** mapped to all 7 core flows, ensuring every component runs reliably on a zero-budget infrastructure.

---

## 1. Deployment Tech Stack

*   **Hosting:** $5/month DigitalOcean Droplet (1 vCPU, 1GB RAM) OR local restaurant PC
*   **Containerization:** Docker + Docker Compose
*   **Reverse Proxy & SSL:** Nginx (with Let's Encrypt for free HTTPS — required for AR camera access)
*   **CI/CD:** GitHub Actions (free tier) for automated testing and deployment
*   **Monitoring:** Docker logs + optional Uptime Kuma (self-hosted)

---

## 2. Container Architecture

```mermaid
graph TD
    A[Customer Phone / Admin Tablet] -->|HTTPS :443| B[Nginx Container]
    
    subgraph "Docker Compose Stack"
        B -->|/api/*| C[FastAPI Container :8000]
        B -->|/ws/*| C
        B -->|/*| D[Next.js Container :3000]
        
        C -->|SQL queries| E[(PostgreSQL :5432)]
        C -->|Pub/Sub & Cache| F[(Redis :6379)]
        C -->|Read/Write files| G[(Volume: /uploads)]
        D -->|Static .glb/.jpg| G
    end
```

---

## 3. Docker Compose Blueprint

```yaml
# docker-compose.yml
version: "3.8"
services:
  db:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: restaurant_mvp
      POSTGRES_USER: mvp_user
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  backend:
    build: ./backend
    environment:
      DATABASE_URL: postgresql://mvp_user:${DB_PASSWORD}@db:5432/restaurant_mvp
      REDIS_URL: redis://redis:6379
      JWT_SECRET: ${JWT_SECRET}
      STRIPE_SECRET_KEY: ${STRIPE_KEY}
    volumes:
      - uploads:/app/public/uploads
    ports:
      - "8000:8000"
    depends_on:
      - db
      - redis

  frontend:
    build: ./frontend
    environment:
      NEXT_PUBLIC_API_URL: https://menu.yourrestaurant.com/api
      NEXT_PUBLIC_WS_URL: wss://menu.yourrestaurant.com/ws
    ports:
      - "3000:3000"

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf
      - ./certbot:/etc/letsencrypt
      - uploads:/uploads:ro
    depends_on:
      - backend
      - frontend

volumes:
  postgres_data:
  uploads:
```

---

## 4. Deployment by Flow

### Flow 1: Menu Management — Asset Storage
*   `.jpg` and `.glb` files are saved to a shared Docker Volume (`uploads`)
*   Both the Backend (write) and Nginx (serve static) mount this volume
*   Volume is mapped to the host disk, so files survive container restarts

### Flow 2: QR Scan — DNS & Domain
*   QR codes encode URLs like `https://menu.yourrestaurant.com/?table=4`
*   Domain points to the DigitalOcean Droplet's public IP
*   Nginx routes `/` to the Next.js container

### Flow 3: AR Experience — HTTPS Requirement
*   **Critical:** Browsers require HTTPS to access the camera for WebXR/AR
*   Nginx uses Certbot to auto-generate and auto-renew free Let's Encrypt SSL certificates
*   Without this, the "View in AR" feature will be blocked by the browser

### Flow 4: Ordering & AI — Model Loading
*   The `wait_time.pkl` and `rules.json` are baked into the backend Docker image during `docker build`
*   FastAPI loads them into RAM on container startup
*   No external API calls needed (zero latency, zero cost)

### Flow 5: Kitchen Tracking — WebSocket Routing
*   Nginx is configured to proxy WebSocket connections:
    ```nginx
    location /ws/ {
        proxy_pass http://backend:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
    ```
*   This ensures real-time tracking works through the reverse proxy

### Flow 6: Payments — Stripe Webhook Security
*   Stripe webhooks must hit a public HTTPS URL
*   Nginx routes `POST /api/v1/payments/webhook` to FastAPI
*   FastAPI validates the Stripe signature to prevent spoofed requests

### Flow 7: Full System — Startup Sequence
```mermaid
sequenceDiagram
    participant Dev as Developer
    participant Server as $5 Server
    participant Docker as Docker Compose
    
    Dev->>Server: git pull (latest code)
    Dev->>Server: docker-compose up -d --build
    Docker->>Docker: 1. Start PostgreSQL (wait for healthy)
    Docker->>Docker: 2. Start Redis
    Docker->>Docker: 3. Build & Start FastAPI
    Note over Docker: Runs alembic upgrade head (DB migrations)
    Note over Docker: Loads .pkl model into RAM
    Docker->>Docker: 4. Build & Start Next.js
    Docker->>Docker: 5. Start Nginx (routes traffic)
    Note over Docker: Certbot generates SSL cert
    Server-->>Dev: System live at https://menu.yourrestaurant.com
```

---

## 5. Backup & Recovery Strategy

| What | How | Frequency |
|------|-----|-----------|
| PostgreSQL data | `pg_dump` to compressed SQL file | Daily at 3 AM (cron) |
| Uploaded assets (.jpg/.glb) | `tar` the uploads volume to backup disk | Daily at 3 AM |
| ML Models (.pkl, .json) | Stored in Git (they're small ~50KB) | On every retrain |
| Environment variables | `.env` file (git-ignored, backed up manually) | On change |

---

## 6. Monitoring & Health Checks

*   **Docker Health Checks:** Each service has a `healthcheck` in docker-compose
*   **Uptime Kuma (Optional):** Self-hosted monitoring dashboard that pings the API every 60 seconds and sends email/Telegram alerts if the site goes down
*   **Log aggregation:** `docker-compose logs -f backend` to tail FastAPI logs in real-time
