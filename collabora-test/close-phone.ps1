# Close the LAN ports opened for the phone. (Run as Administrator)
# ASCII only on purpose: PowerShell 5.1 reads .ps1 as ANSI without a BOM,
# so Korean text in a UTF-8 file would be garbled.
$out = "$env:TEMP\gw-close.txt"
$log = @()
try {
    foreach ($p in @(8912, 8913)) {
        netsh interface portproxy delete v4tov4 listenport=$p listenaddress=0.0.0.0 2>$null | Out-Null
        $log += "portproxy $p removed"
    }

    # Our rule is the only inbound one pinned to the phone IP.
    $gone = 0
    Get-NetFirewallRule -Direction Inbound -ErrorAction SilentlyContinue | ForEach-Object {
        $a = $_ | Get-NetFirewallAddressFilter -ErrorAction SilentlyContinue
        if ($a -and ($a.RemoteAddress -contains "10.21.4.65")) {
            Remove-NetFirewallRule -Name $_.Name
            $gone++
        }
    }
    $log += "firewall rules removed: $gone"
    $log += "OK"
} catch {
    $log += "ERR " + $_.Exception.Message
}
$log -join "`r`n" | Out-File -Encoding utf8 $out
