# SentinelOps Integrated MVP

A local-development bundle containing the React dashboard, Spring Boot incident API, Python rule-based AI analysis API, PostgreSQL, Prometheus and Grafana.

## Quick start (Windows)

### One-time prerequisites
- Docker Desktop with WSL 2 enabled and Engine running
- Java JDK 21+ (the backend project targets Java 21)
- Maven 3.9+
- Python 3.11+ (Python 3.13 may also work with the pinned ranges)
- Node.js 22.12+ (LTS recommended; required by the included Vite 8 setup)

### Start everything
1. Extract this ZIP.
2. Open the extracted `SentinelOps-Integrated` folder.
3. Double-click **`start.bat`**.
4. On the first run, the launcher creates the Python virtual environment, installs Python and npm dependencies, starts Docker services, and opens the dashboard.

The launcher opens separate PowerShell windows for the backend, Python AI API and frontend. Keep those windows open while using SentinelOps.

### Open the services
| Component | URL | Local development login |
|---|---|---|
| React dashboard | http://localhost:5173 | — |
| Spring Boot API health | http://localhost:8080/actuator/health | — |
| Spring Boot API docs / endpoints | http://localhost:8080 | — |
| Python AI API docs | http://localhost:8001/docs | — |
| Prometheus | http://localhost:9090 | — |
| Grafana | http://localhost:3000 | admin / admin |

Grafana's Prometheus data source is provisioned automatically. On first login Grafana may ask you to change its default password.

## How the parts connect
- The React dashboard reads and updates incidents/services through the Spring Boot REST API.
- The AI Analysis page sends log text to the Python FastAPI endpoint (`POST /api/v1/analyze`).
- When you choose **Save as incident**, the frontend stores the incident, AI summary and recommendations through Spring Boot; PostgreSQL persists them.
- Prometheus scrapes Spring Boot Actuator metrics at `/actuator/prometheus` every five seconds and evaluates the included backend-down alert rule.
- Grafana is preconfigured to use Prometheus.

The Python analysis in this MVP is deterministic/rule-based. It uses log signatures and a small local knowledge base; it does not use an LLM and does not execute automatic repairs. Its diagnosis is a hypothesis that should be verified.

## Stop everything
Double-click **`stop.bat`**. This stops the local service processes and Docker containers. The PostgreSQL Docker volume is preserved, so your local database records remain.

## Manual startup (if needed)
From this folder:
1. `docker compose up -d postgres prometheus grafana`
2. Backend terminal:
   - `cd SentinelOps-Backend-main`
   - `$env:DB_PASSWORD="postgres"`
   - `$env:JAVA_TOOL_OPTIONS="-Duser.timezone=UTC"`
   - `mvn spring-boot:run`
3. Python terminal:
   - `cd SentinalOPs-sentinelops-api-mvp`
   - `.env\Scripts\Activate.ps1`
   - `uvicorn app.main:app --reload --port 8001`
4. Frontend terminal:
   - `cd SentinelOps-Frontend-frontend-upload-main`
   - `npm install` (first run only)
   - `npm run dev`

## Monitoring test
After the backend starts, open `http://localhost:8080/test/500` to generate a test HTTP 500 response. Prometheus scrapes backend metrics at `http://localhost:8080/actuator/prometheus`. The included alert rule reports when the backend scrape target is down; alert notifications to email/Slack are not configured.

## Database settings (development only)
- Database: `sentinelops`
- Username: `postgres`
- Password: `postgres`
- Port: `5432`

These defaults are for localhost development only. Do not expose this setup to the public internet or use these credentials in production.

## Troubleshooting
- **Docker API / engine error:** Open Docker Desktop, wait for Engine running, then run `start.bat` again.
- **Port already in use:** Stop the previous SentinelOps session with `stop.bat`, then retry.
- **Python launcher cannot find 3.11:** Install Python 3.11+ and rerun `start.bat`. The launcher tries Python 3.11 first, then the default Python launcher version.
- **Maven / Java not found:** Reopen PowerShell after updating PATH; confirm `mvn -version` and `java -version`.
- **Frontend dependency issue:** From the frontend folder, run `npm install`, then `npm run dev`.

## Project structure
- `SentinelOps-Frontend-frontend-upload-main/` — React + Vite dashboard
- `SentinelOps-Backend-main/` — Spring Boot + PostgreSQL REST API
- `SentinalOPs-sentinelops-api-mvp/` — FastAPI log analysis and retrieval modules
- `monitoring/` — Prometheus scrape config, alert rules and Grafana provisioning
- `docker-compose.yml` — PostgreSQL, Prometheus and Grafana
- `start.bat` / `stop.bat` — one-click local startup and shutdown
