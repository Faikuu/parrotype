{{/* Chart name, truncated to the 63-character DNS label limit. */}}
{{- define "parrotype.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/* Release-scoped name used as the prefix of every object. */}}
{{- define "parrotype.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{- define "parrotype.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
app.kubernetes.io/name: {{ include "parrotype.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/* Selector labels for one component. Usage: include "parrotype.selectorLabels" (dict "root" . "component" "api") */}}
{{- define "parrotype.selectorLabels" -}}
app.kubernetes.io/name: {{ include "parrotype.name" .root }}
app.kubernetes.io/instance: {{ .root.Release.Name }}
app.kubernetes.io/component: {{ .component }}
{{- end }}

{{- define "parrotype.apiName" -}}
{{- printf "%s-api" (include "parrotype.fullname" .) | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "parrotype.webName" -}}
{{- printf "%s-web" (include "parrotype.fullname" .) | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "parrotype.postgresName" -}}
{{- printf "%s-postgres" (include "parrotype.fullname" .) | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "parrotype.secretName" -}}
{{- if .Values.secrets.existingSecret }}
{{- .Values.secrets.existingSecret }}
{{- else }}
{{- printf "%s-secrets" (include "parrotype.fullname" .) | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}

{{- define "parrotype.redisName" -}}
{{- printf "%s-redis" (include "parrotype.fullname" .) | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "parrotype.serviceAccountName" -}}
{{- if .Values.serviceAccount.create }}
{{- default (include "parrotype.fullname" .) .Values.serviceAccount.name }}
{{- else }}
{{- default "default" .Values.serviceAccount.name }}
{{- end }}
{{- end }}

{{- define "parrotype.apiImage" -}}
{{- required "api.image.repository is required: build and push the API image, then set it" .Values.api.image.repository }}:{{ .Values.api.image.tag | default .Chart.AppVersion }}
{{- end }}

{{- define "parrotype.webImage" -}}
{{- required "web.image.repository is required: build and push the web image, then set it" .Values.web.image.repository }}:{{ .Values.web.image.tag | default .Chart.AppVersion }}
{{- end }}

{{/*
Public address of the web app. Uses appUrl when set, otherwise the first ingress host (https when TLS is configured),
otherwise a local address for port-forwarding.
*/}}
{{- define "parrotype.appUrl" -}}
{{- if .Values.appUrl }}
{{- .Values.appUrl | trimSuffix "/" }}
{{- else if and .Values.ingress.enabled .Values.ingress.hosts }}
{{- $scheme := ternary "https" "http" (gt (len .Values.ingress.tls) 0) }}
{{- printf "%s://%s" $scheme (index .Values.ingress.hosts 0).host }}
{{- else }}
{{- "http://localhost:8080" }}
{{- end }}
{{- end }}

{{/* DATABASE_URL for the chart-managed PostgreSQL service. The password is URL-safe (generated alphanumeric). */}}
{{- define "parrotype.internalDatabaseUrl" -}}
{{- printf "postgresql://%s:%s@%s:5432/%s" .Values.postgresql.username .password (include "parrotype.postgresName" .) .Values.postgresql.database }}
{{- end }}
