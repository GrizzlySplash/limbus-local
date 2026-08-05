$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$UpdaterPath = Join-Path $ProjectRoot "tools\update-data.mjs"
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
    Write-Host "Node.js 실행 파일을 찾지 못했습니다." -ForegroundColor Red
    Write-Host "Codex에게 데이터 갱신을 요청하거나 Node.js를 설치해 주세요: https://nodejs.org/"
    Read-Host "Enter를 누르면 닫힙니다"
    exit 1
}

Set-Location -LiteralPath $ProjectRoot
Write-Host "Limbus Local 도감을 갱신합니다. 인터넷 연결이 필요합니다."
Write-Host ""
& $NodePath $UpdaterPath

if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "갱신 중 오류가 발생했습니다. 위 내용을 Codex에게 보여 주세요." -ForegroundColor Red
    Read-Host "Enter를 누르면 닫힙니다"
    exit $LASTEXITCODE
}

Write-Host ""
Write-Host "갱신이 끝났습니다. 사이트를 새로고침해 주세요." -ForegroundColor Green
Read-Host "Enter를 누르면 닫힙니다"
