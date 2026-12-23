# 폰 한 대만 들어올 수 있게 포트를 연다.
#
#   .\open-phone.ps1 -PhoneIp 10.20.7.88      열기 (폰 IP 지정)
#   .\open-phone.ps1 -Refresh                 재부팅 뒤 되살리기
#   .\open-phone.ps1 -Close                   도로 닫기
#
# 관리자 권한 PowerShell 에서 실행해야 한다.
param(
  [string]$PhoneIp = "",
  [switch]$Refresh,
  [switch]$Close
)

$ErrorActionPreference = "Stop"
$ports = @(8912, 8913)
$ruleName = "그룹웨어 폰 접속"

function Assert-Admin {
  $me = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
  if (-not $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host "관리자 권한으로 다시 실행하세요." -ForegroundColor Red
    Write-Host "  시작 > PowerShell 에 오른쪽 클릭 > 관리자 권한으로 실행"
    exit 1
  }
}

function Get-WslIp {
  $ip = (wsl -d Ubuntu -u root hostname -I).Trim().Split(" ")[0]
  if (-not $ip) { throw "WSL 주소를 못 찾았습니다. WSL 이 떠 있는지 보세요." }
  return $ip
}

function Remove-All {
  foreach ($p in $ports) {
    netsh interface portproxy delete v4tov4 listenport=$p listenaddress=0.0.0.0 2>$null | Out-Null
  }
  Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue | Remove-NetFirewallRule
}

Assert-Admin

if ($Close) {
  Remove-All
  Write-Host "닫았습니다. 이 PC 밖에서는 못 들어옵니다." -ForegroundColor Green
  exit 0
}

# 되살리기일 때는 전에 쓴 폰 IP 를 그대로 쓴다
$store = "$env:LOCALAPPDATA\gw-phone-ip.txt"
if ($Refresh -and -not $PhoneIp) {
  if (Test-Path $store) { $PhoneIp = (Get-Content $store -Raw).Trim() }
}
if (-not $PhoneIp) {
  Write-Host "폰 IP 를 주세요.  예)  .\open-phone.ps1 -PhoneIp 10.20.7.88" -ForegroundColor Yellow
  exit 1
}
Set-Content -Path $store -Value $PhoneIp -Encoding ascii

$wsl = Get-WslIp
Write-Host "WSL 주소 : $wsl"
Write-Host "폰  주소 : $PhoneIp"
Write-Host ""

Remove-All

foreach ($p in $ports) {
  netsh interface portproxy add v4tov4 `
    listenport=$p listenaddress=0.0.0.0 connectport=$p connectaddress=$wsl | Out-Null
  Write-Host "  포트 $p → WSL $wsl"
}

# 이 폰에서 들어오는 것만 받는다. 다른 PC 는 막힌다
New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Action Allow `
  -Protocol TCP -LocalPort $ports -RemoteAddress $PhoneIp -Profile Any | Out-Null
Write-Host "  방화벽 : $PhoneIp 에서만 허용"

Write-Host ""
Write-Host "=== 지금 상태 ===" -ForegroundColor Cyan
netsh interface portproxy show v4tov4

$pcIp = (Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '172.*' -and $_.PrefixOrigin -ne 'WellKnown' } |
  Select-Object -First 1).IPAddress

Write-Host ""
Write-Host "=== 폰에서 할 일 ===" -ForegroundColor Cyan
Write-Host "  1. 크롬 주소창에  http://${pcIp}:8912/ca.crt   → 인증서 받기"
Write-Host "  2. 설정 > 보안 및 개인정보 보호 > 기타 보안 설정 > 인증서 설치 > CA 인증서"
Write-Host "  3. 크롬 주소창에  https://${pcIp}:8913         → 로그인"
Write-Host "  4. 오른쪽 위 ⋮ > 앱 설치"
Write-Host ""
Write-Host "재부팅한 뒤에는  .\open-phone.ps1 -Refresh  만 실행하면 됩니다."
