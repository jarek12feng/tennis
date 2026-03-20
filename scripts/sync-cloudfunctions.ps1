$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$src = Join-Path $projectRoot "cloudfunctions"

if (-not (Test-Path $src)) {
    throw "Source cloudfunctions directory not found: $src"
}

$targets = @()

$templateTarget = Join-Path $projectRoot "build-templates\wechatgame\cloudfunctions"
$targets += $templateTarget

$buildRoot = Join-Path $projectRoot "build"
if (Test-Path $buildRoot) {
    Get-ChildItem -Path $buildRoot -Directory | ForEach-Object {
        if ($_.Name -like "wechatgame-*") {
            $targets += (Join-Path $_.FullName "cloudfunctions")
        }
    }
}

if ($targets.Count -eq 0) {
    Write-Output "No target directories found."
    exit 0
}

foreach ($dst in $targets) {
    if (Test-Path $dst) {
        Remove-Item -Path $dst -Recurse -Force
    }
    Copy-Item -Path $src -Destination $dst -Recurse -Force
    Write-Output "Synced cloudfunctions -> $dst"
}

