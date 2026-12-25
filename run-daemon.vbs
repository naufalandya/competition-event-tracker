Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "d:\Andya\Lomba\event-tracker"
nodePath = "C:\Users\HP\scoop\apps\fnm\current\aliases\default\node.exe"
WshShell.Run """" & nodePath & """ server.js", 0, False
