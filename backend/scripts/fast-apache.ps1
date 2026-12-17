param(
    [int]$Port = 8000,
    [int]$Threads = 32
)

$ErrorActionPreference = 'Stop'

$backendDir = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$publicDir  = (Resolve-Path (Join-Path $backendDir 'public')).Path
$publicFwd  = $publicDir -replace '\\', '/'

# 1. Prefer partner's portable Nginx + FastCGI pool if installed
$nginxExe = Join-Path $env:LOCALAPPDATA 'Programs\nginx\nginx.exe'
$fastNginx = Join-Path $PSScriptRoot 'fast-server.ps1'
if ((Test-Path $nginxExe) -and (Test-Path $fastNginx)) {
    & $fastNginx -Port $Port
    exit $LASTEXITCODE
}

# 2. Use XAMPP Apache + mod_php (multi-threaded WinNT MPM + persistent OPcache) if available
$apacheRoot = 'C:\xampp\apache'
$httpdExe   = Join-Path $apacheRoot 'bin\httpd.exe'
$phpDir     = 'C:\xampp\php'
$phpDll     = Join-Path $phpDir 'php8apache2_4.dll'

if ((Test-Path $httpdExe) -and (Test-Path $phpDll)) {
    $env:Path = "$phpDir;$apacheRoot\bin;$env:Path"
    $runtimeDir = Join-Path $env:TEMP 'itask-apache'
    New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
    $runtimeFwd = $runtimeDir -replace '\\', '/'
    $apacheFwd  = $apacheRoot -replace '\\', '/'
    $phpFwd     = $phpDir -replace '\\', '/'
    $confPath   = Join-Path $runtimeDir 'httpd-itask.conf'

    $httpdConf = @"
ServerRoot "$apacheFwd"
PidFile "$runtimeFwd/httpd.pid"
Listen 127.0.0.1:$Port
ServerName 127.0.0.1:$Port

LoadModule authz_core_module modules/mod_authz_core.so
LoadModule dir_module modules/mod_dir.so
LoadModule env_module modules/mod_env.so
LoadModule headers_module modules/mod_headers.so
LoadModule mime_module modules/mod_mime.so
LoadModule rewrite_module modules/mod_rewrite.so
LoadModule setenvif_module modules/mod_setenvif.so
LoadModule filter_module modules/mod_filter.so
LoadModule deflate_module modules/mod_deflate.so
LoadModule php_module "$phpFwd/php8apache2_4.dll"

PHPIniDir "$phpFwd"
AddType application/x-httpd-php .php
DirectoryIndex index.php index.html

ThreadsPerChild $Threads
MaxConnectionsPerChild 0
KeepAlive On
MaxKeepAliveRequests 200
KeepAliveTimeout 5
EnableMMAP off
EnableSendfile off

TypesConfig conf/mime.types
ErrorLog "$runtimeFwd/error.log"
LogLevel warn

DocumentRoot "$publicFwd"
<Directory "$publicFwd">
    Options FollowSymLinks
    AllowOverride All
    Require all granted
</Directory>

<IfModule mod_deflate.c>
    AddOutputFilterByType DEFLATE text/html text/plain text/css application/javascript application/json image/svg+xml
</IfModule>

<IfModule mod_headers.c>
    <FilesMatch "\.(js|css|svg|png|jpg|jpeg|webp|woff2|woff)$">
        Header set Cache-Control "public, max-age=604800"
    </FilesMatch>
</IfModule>
"@

    [System.IO.File]::WriteAllText($confPath, $httpdConf, [System.Text.UTF8Encoding]::new($false))

    Write-Host "==========================================================" -ForegroundColor Cyan
    Write-Host " iTasks Fast Multi-Threaded Server (Apache + mod_php)" -ForegroundColor Green
    Write-Host " Listening on: http://127.0.0.1:$Port ($Threads concurrent threads)" -ForegroundColor White
    Write-Host " Persistent OPcache enabled. Keep this window open." -ForegroundColor Gray
    Write-Host "==========================================================" -ForegroundColor Cyan

    & $httpdExe -f $confPath -D FOREGROUND
    exit $LASTEXITCODE
}

# 3. Fallback to single-process php artisan serve
Write-Warning "Neither portable Nginx nor XAMPP Apache found; falling back to php artisan serve."
Set-Location $backendDir
& php -d memory_limit=512M -d upload_max_filesize=25M -d post_max_size=32M artisan serve --host=127.0.0.1 --port=$Port
exit $LASTEXITCODE
