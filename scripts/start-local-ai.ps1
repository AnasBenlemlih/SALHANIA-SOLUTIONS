# Lance l'IA gratuite du générateur de commande sur ce PC : Ollama + tunnel ngrok protégé.
# Le mot de passe du tunnel est lu dans %USERPROFILE%\salhania-ollama-acces.txt (format utilisateur:motdepasse),
# jamais stocké dans Git. Laisser cette fenêtre ouverte : fermer la fenêtre coupe le tunnel.

$authFile = Join-Path $env:USERPROFILE 'salhania-ollama-acces.txt'
if (-not (Test-Path $authFile)) {
	Write-Error "Fichier $authFile introuvable : créez-le avec une ligne utilisateur:motdepasse."
	exit 1
}

try {
	Invoke-RestMethod http://127.0.0.1:11434/api/version | Out-Null
} catch {
	Start-Process (Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe') -ArgumentList 'serve' -WindowStyle Hidden
	Start-Sleep -Seconds 4
}

$auth = (Get-Content $authFile -Raw).Trim()
Write-Host 'Tunnel en cours de démarrage. Adresse publique visible sur http://127.0.0.1:4040'
ngrok http 11434 --host-header=rewrite --basic-auth $auth
