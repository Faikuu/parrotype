# ParroType Helm chart

Deploys ParroType to Kubernetes: the API, the web app (nginx), PostgreSQL (optional, bundled) and an Ingress that serves
both from one host. It is the Kubernetes counterpart of the root `docker-compose.yml`.

## Requirements

- Kubernetes 1.25 or newer, and Helm 3.12 or newer.
- An **Ingress controller** (for example ingress-nginx). Traffic only reaches the app through the Ingress, because the web app calls `/api` on its own address and only the Ingress routes that to the API.
- A **container registry** the cluster can pull from, to hold two images (see below).
- Optional: a **cert-manager** or another source for a TLS secret, and an **SMTP** server for account emails.

## 1. Build and push the images

Build from the repository root (the npm workspace needs the root manifests). Use the same version as the chart's
`appVersion` (2.0.0), or set `api.image.tag` and `web.image.tag` yourself:

```sh
REGISTRY=registry.example.com/yourteam

docker build -f stack/backend/Dockerfile --build-arg DATABASE_PROVIDER=postgresql -t $REGISTRY/parrotype-api:2.0.0 .
docker build -f stack/frontend/Dockerfile -t $REGISTRY/parrotype-web:2.0.0 .

docker push $REGISTRY/parrotype-api:2.0.0
docker push $REGISTRY/parrotype-web:2.0.0
```

The API image must be built with `DATABASE_PROVIDER=postgresql`. The chart only supports PostgreSQL.

## 2. Install

Minimal install with a bundled PostgreSQL and generated secrets:

```sh
helm install parrotype ./deploy/helm/parrotype \
  --namespace parrotype --create-namespace \
  --set api.image.repository=$REGISTRY/parrotype-api \
  --set web.image.repository=$REGISTRY/parrotype-web \
  --set appUrl=https://parrotype.example.com \
  --set ingress.enabled=true \
  --set ingress.className=nginx \
  --set 'ingress.hosts[0].host=parrotype.example.com' \
  --set 'ingress.tls[0].secretName=parrotype-tls' \
  --set 'ingress.tls[0].hosts[0]=parrotype.example.com'
```

`ingress.tls` needs the Secret `parrotype-tls` to exist (cert-manager creates it if you use an annotation such as
`cert-manager.io/cluster-issuer` in `ingress.annotations`). Leave out the `tls` lines to serve plain HTTP.

Check the rollout and the health endpoint:

```sh
kubectl -n parrotype rollout status deploy/parrotype-api
helm test parrotype -n parrotype
```

Use a values file instead of many `--set` flags for anything you keep. Copy `values.yaml`, change what you need, and pass
`-f my-values.yaml`.

## 3. Secrets

Without `secrets.existingSecret`, the chart creates the Secret `<release>-secrets` on the first install:

| Key | Value |
| --- | --- |
| `JWT_SECRET` | random, 64 characters |
| `TOTP_ENCRYPTION_KEY` | random, 64 characters |
| `DATABASE_URL` | connection string, built for the bundled database |
| `POSTGRES_PASSWORD` | random, used by the bundled database |
| `SMTP_URL` | only when `config.smtpUrl` is set |

Upgrades reuse these values; they are not regenerated. **Back the Secret up.** Losing `TOTP_ENCRYPTION_KEY` makes
two-factor sign-in unusable for every user.

To manage the secrets yourself (for example with External Secrets or Sealed Secrets), create a Secret and set
`secrets.existingSecret` to its name. It must contain:

- `JWT_SECRET`: at least 32 characters.
- `TOTP_ENCRYPTION_KEY`: at least 32 characters, different from `JWT_SECRET`.
- `DATABASE_URL`: `postgresql://user:password@host:5432/database`. URL-encode the password.
- `POSTGRES_PASSWORD`: only when `postgresql.enabled=true`. It must be the same password as in `DATABASE_URL`.
- `SMTP_URL`: only when `config.mailTransport=smtp`. Format: `smtp://user:password@host:587` (`smtps://` for port 465).

## 4. Database

- **Bundled (default):** `postgresql.enabled=true` runs one PostgreSQL 16 StatefulSet with a 5 Gi volume
  (`postgresql.persistence.size`, `storageClass`). It is fine for a single site. Back the volume up.
- **External:** set `postgresql.enabled=false` and either `externalDatabaseUrl`, or put `DATABASE_URL` in `secrets.existingSecret`.

Migrations (`prisma migrate deploy`) run in a Helm hook Job, once per install and before each upgrade. The API pods do not migrate themselves while `api.migrations.job` is `true` (the default). Set it to `false` to let each API pod migrate at startup, as before.

## 4a. Several API replicas

Rate limits and open races are kept in memory per pod unless Redis is set. Pick one:

- `redis.enabled=true`: the chart runs one Redis pod with no persistence (counts and open races are lost on a restart).
- `config.redisUrl=redis://...` (or `rediss://`): an external Redis, stored in the Secret.

Without either, `api.replicas` above 1 fails the install with a message. The chart cannot see keys in `secrets.existingSecret`, so a `REDIS_URL` placed only there does not satisfy this check: set `redis.enabled` or `config.redisUrl` too.

## 5. Email

By default `config.mailTransport=console`: emails are logged and **not delivered**, so password resets and email
verification links cannot be used. For real use:

```sh
--set config.mailTransport=smtp --set config.smtpUrl='smtp://user:password@mail.example.com:587'
```

Passing the SMTP URL with `--set` leaves it in your shell history. Prefer `secrets.existingSecret`.

## 6. Values

The common settings are documented in `values.yaml`. The ones you will most often change:

| Value | Default | Meaning |
| --- | --- | --- |
| `appUrl` | derived from the Ingress host | Public address of the web app. Used in account emails and as the CORS origin. |
| `api.image.repository` / `web.image.repository` | empty (required) | Your registry paths. |
| `api.image.tag` / `web.image.tag` | chart `appVersion` | Image tags. |
| `api.replicas` / `web.replicas` | 1 | The API needs Redis (see 4a) above 1. |
| `api.migrations.job` | true | Run migrations in a Helm Job, not in each API pod. |
| `redis.enabled`, `config.redisUrl` | false, empty | Shared store for rate limits and races (see 4a). |
| `ingress.enabled`, `ingress.className`, `ingress.hosts`, `ingress.tls`, `ingress.annotations` | off | Routing. |
| `postgresql.persistence.size`, `postgresql.persistence.storageClass` | 5Gi, cluster default | Database volume. |
| `config.mailTransport`, `config.mailFrom` | `console`, the default sender | Account email. |

`api.trustProxy` stays at `1`: the Ingress is one proxy in front of the API, so the rate limiter uses the client address.

## Upgrade and uninstall

```sh
helm upgrade parrotype ./deploy/helm/parrotype -n parrotype -f my-values.yaml
helm uninstall parrotype -n parrotype
```

`helm uninstall` removes the generated Secret, including the JWT and TOTP keys. Back those up first if you may want the
data back. It does **not** delete the database volume: the StatefulSet keeps its PersistentVolumeClaim, so delete it
yourself (`kubectl -n parrotype delete pvc -l app.kubernetes.io/instance=parrotype`) once you no longer need the data.

## Known limits

- **Ingress is required** for the app to work from outside the cluster. The web container's own `/api` proxy (`stack/frontend/nginx.conf`)
  points at a host named `api`, which only resolves under Docker Compose, so the chart does not use it.
- **PostgreSQL only.** MySQL and SQLite are not supported by the chart.
- **Redis data is ephemeral.** The in-cluster Redis keeps nothing across a restart, so rate-limit counts and open races are lost. Use an external Redis with persistence if that matters.
- **No autoscaling, network policies or pod disruption budgets** are included. Add them with your own tooling if you need them.
