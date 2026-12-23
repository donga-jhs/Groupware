# 폰 한 대만 들어오게 방화벽을 연다 (관리자 권한 필요)
param([string]$PhoneIp = "10.21.4.65")
$out = "$env:TEMP\gw-fw.txt"
$name = "그룹웨어 폰 접속"
try {
    Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    New-NetFirewallRule -DisplayName $name -Direction Inbound -Action Allow `
        -Protocol TCP -LocalPort @("8912","8913") -RemoteAddress $PhoneIp `
        -Profile Any -ErrorAction Stop | Out-Null
    "OK  $PhoneIp 허용" | Out-File -Encoding utf8 $out
} catch {
    "ERR " + $_.Exception.Message | Out-File -Encoding utf8 $out
}
