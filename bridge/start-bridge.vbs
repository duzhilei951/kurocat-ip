Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
bridgeJs = fso.BuildPath(fso.GetParentFolderName(WScript.ScriptFullName), "bridge.mjs")
sh.Run "node """ & bridgeJs & """", 0, False
