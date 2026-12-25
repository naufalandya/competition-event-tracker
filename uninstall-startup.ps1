$startupDir = [System.Environment]::GetFolderPath('Startup')
$targetScript = Join-Path $startupDir "EventTracker_Port7000_AutoStart.vbs"

if (Test-Path $targetScript) {
    Remove-Item -Path $targetScript -Force
    Write-Host "✅ Auto-start berhasil dihapus dari Windows Startup:"
    Write-Host "   $targetScript"
} else {
    Write-Host "ℹ️ File auto-start tidak ditemukan di Startup folder."
}
