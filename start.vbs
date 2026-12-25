' jianpu-fingering launcher (ASCII only) - starts node server.js hidden on 18800
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = "<WORKSPACE>\agentworkplace1\jianpu-fingering"
sh.Run """C:\nodejs\node.exe"" ""<WORKSPACE>\agentworkplace1\jianpu-fingering\server.js""", 0, False
