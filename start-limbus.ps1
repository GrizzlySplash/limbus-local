$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$ServerPath = Join-Path $ProjectRoot "server.mjs"
$NodeCommand = Get-Command node -ErrorAction SilentlyContinue

if ($NodeCommand) {
    $NodePath = $NodeCommand.Source
} else {
    $RuntimeRoot = Join-Path $env:USERPROFILE ".cache\codex-runtimes"
    $NodePath = Get-ChildItem -LiteralPath $RuntimeRoot -Filter "node.exe" -Recurse -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -match "\\dependencies\\node\\bin\\node\.exe$" } |
        Select-Object -First 1 -ExpandProperty FullName
}

if (-not $NodePath) {
    Write-Host "Node.js could not be found." -ForegroundColor Red
    Write-Host "Install Node.js once, then run this file again: https://nodejs.org/"
    Read-Host "Press Enter to close"
    exit 1
}

Set-Location -LiteralPath $ProjectRoot
& $NodePath $ServerPath 4173 --open
