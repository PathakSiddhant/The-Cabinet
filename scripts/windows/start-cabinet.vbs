' Starts the Cabinet's supervisor (scripts\serve.mjs) with no window.
' The supervisor keeps the server running on http://localhost:4747 and
' refuses to start a second copy, so running this twice is harmless.
' 0 = hidden window, False = do not wait for it to exit.
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
root = fso.GetParentFolderName(fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName)))
shell.CurrentDirectory = root
shell.Run "node """ & root & "\scripts\serve.mjs""", 0, False
