# Asks for the Atlas DB user's password (hidden input) and writes it into .env.
# The password never appears on screen or in shell history.
$envFile = Join-Path $PSScriptRoot '.env'
$secure = Read-Host 'Paste the lld-studio-app password' -AsSecureString
$plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
if (-not $plain) { Write-Host 'No password entered.'; exit 1 }
$encoded = [Uri]::EscapeDataString($plain)
$lines = [IO.File]::ReadAllLines($envFile) | ForEach-Object {
  if ($_ -match '^MONGODB_URI=') { $_ -replace 'lld-studio-app:[^@]*@', ('lld-studio-app:' + $encoded.Replace('$', '$$') + '@') } else { $_ }
}
[IO.File]::WriteAllLines($envFile, $lines, (New-Object Text.UTF8Encoding $false))
Write-Host 'Saved password into .env'
