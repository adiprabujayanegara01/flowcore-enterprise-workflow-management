$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Fail($message) {
  Write-Host "`nERROR: $message" -ForegroundColor Red
  Read-Host 'Tekan Enter untuk keluar' | Out-Null
  exit 1
}

Write-Host ''
Write-Host '==============================================' -ForegroundColor Cyan
Write-Host '       FLOWCORE ENTERPRISE - INSTALLER' -ForegroundColor Cyan
Write-Host '==============================================' -ForegroundColor Cyan
Write-Host 'Installer akan memakai PostgreSQL host port 5433.'
Write-Host 'Port 5432 yang mungkin sedang digunakan tidak akan diganggu.'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fail 'Node.js belum terpasang. Install Node.js LTS lalu jalankan installer lagi.' }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { Fail 'npm tidak ditemukan. Install ulang Node.js LTS.' }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Fail 'Docker belum terpasang. Install Docker Desktop terlebih dahulu.' }

$nodeVersion = (node --version).Trim()
Write-Host "Node.js terdeteksi: $nodeVersion" -ForegroundColor Green
try { docker info *> $null } catch { Fail 'Docker Desktop belum berjalan. Buka Docker Desktop, tunggu sampai Running, lalu ulangi.' }
if ($LASTEXITCODE -ne 0) { Fail 'Docker Desktop belum siap. Buka Docker Desktop, tunggu sampai Running, lalu ulangi.' }

if (-not (Test-Path '.env')) {
  function New-Secret {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $rng.Dispose()
    return ([BitConverter]::ToString($bytes) -replace '-', '').ToLowerInvariant()
  }
  $dbPassword = New-Secret
  $authSecret = New-Secret
  $auditSecret = New-Secret
  $cronSecret = New-Secret
  $envText = @"
DATABASE_URL="postgresql://flowcore:$dbPassword@localhost:5433/flowcore?schema=public"
AUTH_SECRET="$authSecret"
POSTGRES_PASSWORD="$dbPassword"
AUDIT_HASH_SECRET="$auditSecret"
CRON_SECRET="$cronSecret"
FC_PRIVATE_STORAGE_DIR="./.private-storage"
"@
  Set-Content -Path '.env' -Value $envText -Encoding ASCII
  Write-Host 'File .env dibuat dengan secret acak.' -ForegroundColor Green
} else {
  Write-Host 'File .env sudah ada; konfigurasi Anda dipertahankan.' -ForegroundColor Yellow
  $envContent = Get-Content '.env' -Raw
  if ($envContent -match 'localhost:5432') {
    $envContent = $envContent.Replace('localhost:5432', 'localhost:5433')
    Set-Content '.env' $envContent -Encoding ASCII
    Write-Host 'DATABASE_URL disesuaikan ke port 5433.' -ForegroundColor Green
  }
}

Write-Host "`nMemeriksa secret wajib pada .env..." -ForegroundColor Cyan
& (Join-Path $PSScriptRoot 'ensure-env-secrets.ps1')
if ($LASTEXITCODE -ne 0) { Fail 'Gagal melengkapi secret pada .env.' }

Write-Host "`n[1/4] Menginstall dependency Node.js..." -ForegroundColor Cyan
npm install
if ($LASTEXITCODE -ne 0) { Fail 'npm install gagal. Periksa koneksi internet dan coba ulang.' }

Write-Host "`n[2/4] Menjalankan PostgreSQL melalui Docker..." -ForegroundColor Cyan
docker compose up -d db
if ($LASTEXITCODE -ne 0) { Fail 'Database gagal dijalankan. Pastikan Docker Desktop aktif dan port 5433 tidak dipakai aplikasi lain.' }

Write-Host "`n[3/4] Menunggu database siap..." -ForegroundColor Cyan
$ready = $false
for ($i = 1; $i -le 30; $i++) {
  docker compose exec -T db pg_isready -U flowcore -d flowcore *> $null
  if ($LASTEXITCODE -eq 0) { $ready = $true; break }
  Start-Sleep -Seconds 2
}
if (-not $ready) { Fail 'PostgreSQL belum siap setelah 60 detik. Jalankan: docker compose logs db' }

Write-Host "`n[4/4] Menyiapkan Prisma dan data demo..." -ForegroundColor Cyan
npm run setup
if ($LASTEXITCODE -ne 0) {
  Write-Host ''
  Write-Host 'Jika error yang muncul adalah P1000, volume PostgreSQL mungkin masih menyimpan password lama.' -ForegroundColor Yellow
  Write-Host 'Untuk database demo yang belum berisi data penting, tutup installer lalu jalankan repair-database.bat.' -ForegroundColor Yellow
  Write-Host 'PERHATIAN: repair-database.bat menghapus data database FlowCore pada volume PostgreSQL.' -ForegroundColor Red
  Fail 'Setup database/seed gagal. Baca pesan di atas dan ikuti panduan P1000 jika sesuai.'
}

Write-Host "`nINSTALASI SELESAI" -ForegroundColor Green
Write-Host 'Database FlowCore aktif pada localhost:5433.' -ForegroundColor Green
Write-Host 'Menjalankan aplikasi pada http://localhost:3000 ...' -ForegroundColor Green
Write-Host 'Biarkan jendela ini terbuka selama aplikasi digunakan.'
npm run dev
