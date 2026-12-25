$conn = Get-NetTCPConnection -LocalPort 7000 -ErrorAction SilentlyContinue
if ($conn) {
    $pids = $conn.OwningProcess | Select-Object -Unique
    foreach ($p in $pids) {
        Stop-Process -Id $p -Force -ErrorAction SilentlyContinue
        Write-Host "Terminated PID: $p"
    }
    Write-Host "✅ Master Event Tracker pada Port 7000 berhasil dihentikan."
} else {
    Write-Host "ℹ️ Port 7000 tidak sedang aktif."
}
