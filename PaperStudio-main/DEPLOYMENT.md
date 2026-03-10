# PaperStudio Deployment Guide

## Run backend in the cloud (use app from mobile / anywhere)

If your **frontend is already on Netlify** and you want the app to work from **mobile or any device**, deploy the **backend to the cloud** (instead of running it only on your PC). Then the Netlify frontend will call the cloud backend and everything works from anywhere.

### 1. Deploy backend on Render (recommended, free tier)

1. **Push the repo to GitHub** (if not already).
2. Go to **[Render](https://dashboard.render.com/)** → **New +** → **Blueprint**.
3. Connect GitHub and select the PaperStudio repo. Render will read `render.yaml` and create **paperstudio-backend**.
4. Open the new **paperstudio-backend** service → **Environment**.
5. Add at least:
   - `DATABASE_URL` — Supabase Postgres URL (Supabase → Project Settings → Database)
   - `SUPABASE_URL` — e.g. `https://YOUR_REF.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY` — Supabase → Project Settings → API
   - `JWT_SECRET` or `SUPABASE_JWT_SECRET` — Supabase → Project Settings → API → JWT Secret
   - `GEMINI_API_KEY` — your Gemini API key
   - **`FRONTEND_URL`** — your Netlify frontend URL, e.g. `https://your-site.netlify.app` (no trailing slash)
6. **Deploy.** Wait until the service is live. Note the URL, e.g. `https://paperstudio-backend.onrender.com`.

### 2. Point Netlify frontend to the cloud backend

1. In **Netlify** → your site → **Site configuration** → **Environment variables**, add:
   - **`VITE_API_URL`** = your backend URL, e.g. `https://paperstudio-backend.onrender.com`
   - **`VITE_WS_URL`** = same URL but with `wss://`, e.g. `wss://paperstudio-backend.onrender.com`
2. **Trigger deploy** (Deploys → Trigger deploy) so the frontend is rebuilt with these values.

### 3. Use from mobile or anywhere

Open your Netlify site on your phone or any browser. The frontend will call the backend in the cloud; no need to run the backend on your own machine.

**Optional:** Backend can also be deployed on **Railway**, **Fly.io**, or a **VPS**; set the same env vars and use that URL for `VITE_API_URL` / `VITE_WS_URL` and `FRONTEND_URL` as above. See [Deploy backend on Render](#deploy-backend-on-render) for the full list of backend environment variables.

---

## Deploy frontend to Netlify

The frontend is configured to run on [Netlify](https://www.netlify.com/) using the repo’s `netlify.toml`.

### Steps

1. **Push the repo to GitHub** (or GitLab/Bitbucket).
2. **Log in to [Netlify](https://app.netlify.com/)** and click **Add new site → Import an existing project**.
3. **Connect** your Git provider and select the PaperStudio repository.
4. **Build settings** (usually auto-filled from `netlify.toml`):
   - **Base directory:** `frontend`
   - **Build command:** `npm run build`
   - **Publish directory:** `frontend/dist`
5. **Deploy.** Netlify will install dependencies in `frontend`, run `npm run build`, and publish `frontend/dist`. SPA routing is handled by the redirects in `netlify.toml`.

### Separate hosting (frontend and backend on different URLs)

To host the frontend and backend on different domains (e.g. frontend on Netlify, backend on Railway or a VPS):

1. **Frontend:** Set build-time environment variables so the app calls your backend directly:
   - `VITE_API_URL` = backend base URL (e.g. `https://api.yourapp.com`). No trailing slash.
   - `VITE_WS_URL` = backend WebSocket URL (e.g. `wss://api.yourapp.com`) if you use features that need `/ws`.
   On Netlify: **Site settings → Environment variables**, add these, then redeploy.
2. **Backend:** Set `FRONTEND_URL` to the frontend origin (e.g. `https://yourapp.netlify.app`) for invite links and optional CORS. CORS currently allows all origins; you can restrict it to `FRONTEND_URL` in production if desired.

No proxy is required: the frontend will call the backend at `VITE_API_URL` when that variable is set.

### Using the backend from the Netlify frontend (alternatives)

- **Same domain:** Deploy the backend behind the same domain (e.g. reverse proxy so `yourapp.com/api` and `yourapp.com/ws` hit your backend). Leave `VITE_API_URL` and `VITE_WS_URL` unset.
- **Proxy instead of env:** You can still proxy `/api` and `/ws` via Netlify redirects to a backend URL instead of setting `VITE_API_URL`; the app works with either approach.

### Optional: environment variables

Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and (for separate hosting) `VITE_API_URL` / `VITE_WS_URL` in Netlify: **Site settings → Environment variables**, then redeploy.

### If the repo has a broken submodule (e.g. `backend/paper-editor`)

Netlify is configured with `GIT_SUBMODULE_STRATEGY = "none"` in `netlify.toml`, so it skips submodule checkout and the frontend build can succeed. To remove the submodule from the repo permanently (so you don't rely on this workaround), run locally and push:

```bash
git submodule deinit -f backend/paper-editor
git rm -f backend/paper-editor
# If .gitmodules only had this entry, delete it; otherwise remove the [submodule "backend/paper-editor"] block
git add .gitmodules
git commit -m "Remove backend/paper-editor submodule"
git push
```

---

## Deploy backend on Render

The backend can run as a [Render Web Service](https://render.com/docs/web-services) using the repo’s `render.yaml` Blueprint.

### Option A: Deploy with Blueprint (recommended)

1. **Push the repo to GitHub** (or GitLab) and ensure `render.yaml` is in the repo root.
2. **Log in to [Render](https://dashboard.render.com/)** and open your workspace.
3. Click **New +** → **Blueprint**.
4. Connect your Git provider and select the PaperStudio repository. Render will detect `render.yaml` and create a web service named `paperstudio-backend`.
5. **Set environment variables** for the new service (Dashboard → your service → **Environment**). See [Backend environment variables](#backend-environment-variables-on-render) below.
6. **Deploy.** Render runs `npm install && npm run build` from the `backend` directory, then `npm start`. The service is available at `https://<service-name>.onrender.com` and uses `/health` for health checks.

### Option B: Deploy without Blueprint (manual)

1. **New +** → **Web Service**.
2. Connect the repo and choose the PaperStudio repository.
3. Configure:
   - **Root Directory:** `backend`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Instance type:** Free or paid (Free tier spins down after inactivity.)
4. Add all [environment variables](#backend-environment-variables-on-render) below.
5. **Create Web Service.**

### Backend environment variables on Render

Set these in the Render service **Environment** tab (Dashboard → your service → Environment). Use **Secret Files** for large or sensitive values if needed.

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes* | PostgreSQL connection string (e.g. Supabase: `postgresql://postgres:PASSWORD@db.REF.supabase.co:5432/postgres`) |
| `SUPABASE_URL` | Yes* | Supabase project URL (e.g. `https://REF.supabase.co`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes* | Supabase service role key (Dashboard → Project Settings → API) |
| `JWT_SECRET` or `SUPABASE_JWT_SECRET` | Yes | Supabase JWT Secret (Dashboard → Project Settings → API) |
| `GEMINI_API_KEY` | Yes** | Google Gemini API key (for generation, chatbot, AI detector) |
| `FRONTEND_URL` | Recommended | Frontend origin (e.g. `https://yourapp.netlify.app`) for invite links and CORS |
| `NODE_ENV` | Optional | Set to `production` in production |
| `MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY` | If using MinIO/S3 | Storage for projects and PDFs (or use Supabase Storage) |
| `RESEND_API_KEY`, `INVITE_FROM_EMAIL` | Optional | For email invitations |
| `COMPILE_TIMEOUT_MS`, `MAX_FILE_SIZE_MB` | Optional | Compilation limits (defaults in `backend/env.example`) |

\* Required for DB-backed features (projects, auth, etc.).  
\** Required for AI/generation features; without it those routes will fail.

**Note:** Render sets `PORT` automatically; the app reads it from the environment. After deploy, use the service URL (e.g. `https://paperstudio-backend.onrender.com`) as `VITE_API_URL` (and `VITE_WS_URL` with `wss://`) in your frontend when using [separate hosting](#separate-hosting-frontend-and-backend-on-different-urls).

---

## Deploy frontend on Render (static site)

If you deploy the **frontend** on Render as a static site, you must set the **Root Directory** to `frontend`. Otherwise the build runs from the repo root and will fail with errors like **Cannot find module 'lucide-react'** or **react/jsx-runtime**, because dependencies are installed from `frontend/package.json`.

1. **New +** → **Static Site**.
2. Connect the repo and select the PaperStudio repository.
3. Configure:
   - **Root Directory:** `frontend` *(required)*
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`
4. Add environment variables (e.g. `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and for separate hosting `VITE_API_URL`, `VITE_WS_URL`).
5. **Create Static Site.**

---

## Production Deployment with Kubernetes

### Prerequisites

- Kubernetes cluster (GKE, EKS, or AKS)
- kubectl configured
- Docker registry access
- Domain name with SSL certificate

### Infrastructure Components

#### 1. PostgreSQL
Use managed database service:
- **GCP**: Cloud SQL for PostgreSQL
- **AWS**: RDS for PostgreSQL
- **Azure**: Azure Database for PostgreSQL

```yaml
# k8s/postgres-config.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: postgres-config
data:
  POSTGRES_DB: paperstudio
  POSTGRES_HOST: your-postgres-host
```

#### 2. Redis
Use managed Redis:
- **GCP**: Cloud Memorystore
- **AWS**: ElastiCache for Redis
- **Azure**: Azure Cache for Redis

#### 3. Object Storage
- **GCP**: Cloud Storage
- **AWS**: S3
- **Azure**: Blob Storage

### Kubernetes Deployments

#### Backend Deployment

```yaml
# k8s/backend-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: paperstudio-backend
spec:
  replicas: 3
  selector:
    matchLabels:
      app: paperstudio-backend
  template:
    metadata:
      labels:
        app: paperstudio-backend
    spec:
      containers:
      - name: backend
        image: your-registry/paperstudio-backend:latest
        ports:
        - containerPort: 3000
        env:
        - name: GEMINI_API_KEY
          valueFrom:
            secretKeyRef:
              name: paperstudio-secrets
              key: gemini-api-key
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: paperstudio-secrets
              key: database-url
        resources:
          requests:
            memory: "512Mi"
            cpu: "500m"
          limits:
            memory: "1Gi"
            cpu: "1000m"
---
apiVersion: v1
kind: Service
metadata:
  name: paperstudio-backend
spec:
  type: LoadBalancer
  selector:
    app: paperstudio-backend
  ports:
  - port: 80
    targetPort: 3000
```

#### Compile Worker Deployment

```yaml
# k8s/compile-worker-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: paperstudio-compile-worker
spec:
  replicas: 2
  selector:
    matchLabels:
      app: compile-worker
  template:
    metadata:
      labels:
        app: compile-worker
    spec:
      containers:
      - name: worker
        image: your-registry/paperstudio-compile-worker:latest
        securityContext:
          runAsNonRoot: true
          runAsUser: 1000
          capabilities:
            drop: ["ALL"]
          readOnlyRootFilesystem: true
        resources:
          requests:
            memory: "1Gi"
            cpu: "1000m"
          limits:
            memory: "2Gi"
            cpu: "2000m"
```

#### Frontend Deployment

```yaml
# k8s/frontend-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: paperstudio-frontend
spec:
  replicas: 3
  selector:
    matchLabels:
      app: paperstudio-frontend
  template:
    metadata:
      labels:
        app: paperstudio-frontend
    spec:
      containers:
      - name: frontend
        image: nginx:alpine
        ports:
        - containerPort: 80
        volumeMounts:
        - name: frontend-dist
          mountPath: /usr/share/nginx/html
          readOnly: true
      volumes:
      - name: frontend-dist
        configMap:
          name: frontend-build
```

### Security Hardening

#### 1. Secrets Management

```bash
# Create secrets
kubectl create secret generic paperstudio-secrets \
  --from-literal=gemini-api-key=YOUR_KEY \
  --from-literal=database-url=postgresql://... \
  --from-literal=jwt-secret=YOUR_SECRET
```

#### 2. Network Policies

```yaml
# k8s/network-policy.yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: compile-worker-isolation
spec:
  podSelector:
    matchLabels:
      app: compile-worker
  policyTypes:
  - Ingress
  - Egress
  egress:
  - to:
    - podSelector:
        matchLabels:
          app: redis
  - to:
    - podSelector:
        matchLabels:
          app: minio
```

#### 3. Pod Security Standards

```yaml
# k8s/pod-security-policy.yaml
apiVersion: policy/v1beta1
kind: PodSecurityPolicy
metadata:
  name: restricted
spec:
  privileged: false
  allowPrivilegeEscalation: false
  requiredDropCapabilities:
    - ALL
  runAsUser:
    rule: MustRunAsNonRoot
  seLinux:
    rule: RunAsAny
  fsGroup:
    rule: RunAsAny
  volumes:
    - 'configMap'
    - 'emptyDir'
    - 'projected'
    - 'secret'
```

### CI/CD Pipeline

#### GitHub Actions Example

```yaml
# .github/workflows/deploy.yml
name: Deploy to Production

on:
  push:
    branches: [main]

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Build Backend
        run: |
          cd backend
          docker build -t your-registry/paperstudio-backend:${{ github.sha }} .
          docker push your-registry/paperstudio-backend:${{ github.sha }}
      
      - name: Build Frontend
        run: |
          cd frontend
          npm install
          npm run build
          docker build -t your-registry/paperstudio-frontend:${{ github.sha }} .
          docker push your-registry/paperstudio-frontend:${{ github.sha }}
      
      - name: Deploy to Kubernetes
        run: |
          kubectl set image deployment/paperstudio-backend \
            backend=your-registry/paperstudio-backend:${{ github.sha }}
          kubectl set image deployment/paperstudio-frontend \
            frontend=your-registry/paperstudio-frontend:${{ github.sha }}
```

### Monitoring

#### Prometheus & Grafana

```yaml
# k8s/monitoring-config.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: prometheus-config
data:
  prometheus.yml: |
    global:
      scrape_interval: 15s
    scrape_configs:
      - job_name: 'paperstudio-backend'
        kubernetes_sd_configs:
          - role: pod
        relabel_configs:
          - source_labels: [__meta_kubernetes_pod_label_app]
            regex: paperstudio-backend
            action: keep
```

### Scaling

#### Horizontal Pod Autoscaler

```yaml
# k8s/hpa.yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: paperstudio-backend-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: paperstudio-backend
  minReplicas: 3
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
```

### Backup & Disaster Recovery

1. **Database Backups**: Enable automated backups on managed PostgreSQL
2. **Object Storage**: Enable versioning and lifecycle policies
3. **Configuration Backups**: Store Kubernetes configs in Git

### Cost Optimization

1. Use spot/preemptible instances for compile workers
2. Implement auto-scaling with appropriate min/max
3. Use CDN for frontend assets
4. Monitor Gemini API usage and implement caching
5. Set up billing alerts

## Local Development Setup

See main README.md for local development instructions.

