param(
    [Parameter(Mandatory)]
    [ValidatePattern('^[a-z][a-z0-9-]{4,28}[a-z0-9]$')]
    [string] $ProjectId,

    [ValidatePattern('^[a-z]+-[a-z]+[0-9]+$')]
    [string] $Region = 'asia-south1',

    [ValidatePattern('^[a-z][a-z0-9-]{0,48}[a-z0-9]$')]
    [string] $Service = 'datavault'
)

$ErrorActionPreference = 'Stop'
Get-Command gcloud -ErrorAction Stop | Out-Null
$serviceUrl = gcloud run services describe $Service --region=$Region --project=$ProjectId --format='value(status.url)'
if ($LASTEXITCODE -ne 0 -or !$serviceUrl) { throw 'Could not resolve the deployed Cloud Run service URL.' }
$endpoint = [uri]$serviceUrl
if (!$endpoint.IsAbsoluteUri -or $endpoint.Scheme -ne 'https') { throw 'Cloud Run did not return an HTTPS service URL.' }

$health = Invoke-WebRequest -Uri ([uri]::new($endpoint, '/healthz')) -TimeoutSec 20
if ($health.StatusCode -ne 200 -or $health.Content.Trim() -ne 'ok') { throw 'The Cloud Run health endpoint returned an unexpected response.' }

$checkName = "$Service-$Region-https"
$checksJson = gcloud monitoring uptime list-configs --project=$ProjectId --format=json
if ($LASTEXITCODE -ne 0) { throw 'Could not list uptime checks in this project.' }
$existing = @($checksJson | ConvertFrom-Json | Where-Object { $_.displayName -eq $checkName })
if ($existing.Count) {
    $matching = @($existing | Where-Object {
        $_.monitoredResource.labels.host -eq $endpoint.DnsSafeHost -and
        $_.httpCheck.path -eq '/healthz' -and $_.httpCheck.useSsl
    })
    if (!$matching.Count) { throw 'An uptime check with this name already exists but targets a different endpoint.' }
    $matching | Select-Object name, displayName
    return
}

$checkFlags = @(
    "--project=$ProjectId"
    '--resource-type=uptime-url'
    "--resource-labels=host=$($endpoint.DnsSafeHost),project_id=$ProjectId"
    '--protocol=https'
    '--validate-ssl=true'
    '--path=/healthz'
    '--status-codes=200'
    '--matcher-content=ok'
    '--matcher-type=contains-string'
    '--period=1'
)
gcloud monitoring uptime create $checkName @checkFlags
if ($LASTEXITCODE -ne 0) { throw 'Cloud Monitoring did not create the uptime check.' }
