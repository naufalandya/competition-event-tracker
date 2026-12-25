$startupDir = [System.Environment]::GetFolderPath('Startup')
$targetScript = Join-Path $startupDir "EventTracker_Port7000_AutoStart.vbs"

$vbsContent = @"
Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "d:\Andya\Lomba\event-tracker"
nodePath = "C:\Users\HP\scoop\apps\fnm\current\aliases\default\node.exe"
WshShell.Run """" & nodePath & """ server.js", 0, False
"@

Set-Content -Path $targetScript -Value $vbsContent -Encoding UTF8
Write-Host "✅ Auto-start berhasil dipasang di Windows Startup Folder:"
Write-Host "   $targetScript"
Write-Host "   Setiap kali laptop dinyalakan / login, Event Tracker otomatis aktif di port 7000 tanpa jendela CMD popup!"
