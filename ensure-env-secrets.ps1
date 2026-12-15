$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function New-Secret {
  $bytes = New-Object byte[] 32
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  return ([BitConverter]::ToString($bytes) -replace '-', '').ToLowerInvariant()
}

$path = Join-Path $PSScriptRoot '.env'
if (-not (Test-Path $path)) {
  throw 'File .env tidak ditemukan. Jalankan install.bat terlebih dahulu.'
}

$content = Get-Content -Path $path -Raw
$changed = $false
foreach ($key in @('AUTH_SECRET', 'AUDIT_HASH_SECRET', 'CRON_SECRET')) {
  $pattern = '(?m)^[ \t]*' + [regex]::Escape($key) + '[ \t]*=[ \t]*(.*?)[ \t]*$'
  $match = [regex]::Match($content, $pattern)
  $value = if ($match.Success) { $match.Groups[1].Value.Trim().Trim('"').Trim("'") } else { '' }
  if ([string]::IsNullOrWhiteSpace($value) -or $value -match '^(replace-|changeme|your[-_])') {
    $secret = New-Secret
    if ($match.Success) {
      $regex = [regex]::new($pattern)
      $content = $regex.Replace($content, ($key + '="' + $secret + '"'), 1)
    } else {
      if ($content.Length -gt 0 -and -not $content.EndsWith("`n")) { $content += "`r`n" }
      $content += $key + '="' + $secret + '"' + "`r`n"
    }
    $changed = $true
    Write-Host "$key berhasil dibuat otomatis." -ForegroundColor Green
  }
}
if ($changed) {
  Set-Content -Path $path -Value $content -Encoding ASCII
} else {
  Write-Host 'Semua secret wajib sudah tersedia di .env.' -ForegroundColor Green
}
