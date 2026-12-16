param(
    [Parameter(Mandatory = $true)][string]$ConnectionString,
    [Parameter(Mandatory = $true)][string]$DatabaseName,
    [string]$OutputDirectory = ".\backups",
    [int]$RetentionDays = 30
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$archive = Join-Path $OutputDirectory "$DatabaseName-$timestamp.archive"

Write-Host "Creating MongoDB backup: $archive"
mongodump --uri="$ConnectionString" --db="$DatabaseName" --archive="$archive" --gzip

Get-ChildItem -Path $OutputDirectory -Filter "$DatabaseName-*.archive" |
    Where-Object { $_.LastWriteTimeUtc -lt (Get-Date).ToUniversalTime().AddDays(-$RetentionDays) } |
    Remove-Item -Force

Write-Host "Backup completed and files older than $RetentionDays days were removed."
