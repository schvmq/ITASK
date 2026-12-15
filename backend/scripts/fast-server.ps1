param(
    [int]$Workers = 8,
    [int]$Port = 8000,
    [int]$BaseFastCgiPort = 9001
)

$ErrorActionPreference = 'Stop'

$phpDir = Join-Path $env:LOCALAPPDATA 'Programs\php'
$phpExe = Join-Path $phpDir 'php.exe'
$phpCgi = Join-Path $phpDir 'php-cgi.exe'
$nginxDir = Join-Path $env:LOCALAPPDATA 'Programs\nginx'
$nginxExe = Join-Path $nginxDir 'nginx.exe'
$backendDir = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$publicDir = (Resolve-Path (Join-Path $backendDir 'public')).Path

if (-not (Test-Path $phpExe)) {
    $cmd = Get-Command php -ErrorAction SilentlyContinue
    if ($cmd) { $phpExe = $cmd.Source; $phpDir = Split-Path $phpExe -Parent; $phpCgi = Join-Path $phpDir 'php-cgi.exe' }
}

if (-not (Test-Path $nginxExe) -or -not (Test-Path $phpCgi)) {
    Write-Warning "Portable Nginx or php-cgi.exe not found; falling back to php artisan serve."
    Set-Location $backendDir
    & $phpExe -d memory_limit=512M -d upload_max_filesize=25M -d post_max_size=32M artisan serve --host=127.0.0.1 --port=$Port
    exit $LASTEXITCODE
}

$env:Path = "$phpDir;$env:LOCALAPPDATA\Programs\pgsql\bin;$env:Path"
$env:PHP_FCGI_MAX_REQUESTS = '500'

$publicNginxPath = $publicDir -replace '\\', '/'
$upstreamLines = for ($i = 0; $i -lt $Workers; $i++) {
    "        server 127.0.0.1:$($BaseFastCgiPort + $i) max_fails=2 fail_timeout=5s;"
}

$nginxConf = @"
worker_processes 4;

events {
    worker_connections 1024;
}

http {
    include       mime.types;
    default_type  application/octet-stream;

    sendfile        on;
    keepalive_timeout  65;
    client_max_body_size 32M;

    gzip on;
    gzip_min_length 1024;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript image/svg+xml;

    upstream php_pool {
        least_conn;
$($upstreamLines -join "`n")
    }

    server {
        listen 127.0.0.1:$Port;
        server_name localhost 127.0.0.1;

        root "$publicNginxPath";
        index index.php index.html;

        charset utf-8;

        location / {
            try_files `$uri `$uri/ /index.php?`$query_string;
        }

        location ~* \.(?:css|js|mjs|jpg|jpeg|gif|png|ico|svg|woff2|woff|ttf|webp|pdf)`$ {
            try_files `$uri /index.php?`$query_string;
            expires 7d;
            access_log off;
        }

        location ~ \.php`$ {
            try_files `$uri =404;
            fastcgi_split_path_info ^(.+\.php)(/.+)`$;
            fastcgi_pass php_pool;
            fastcgi_index index.php;
            fastcgi_param SCRIPT_FILENAME `$document_root`$fastcgi_script_name;
            include fastcgi_params;
            fastcgi_buffers 16 32k;
            fastcgi_buffer_size 64k;
            fastcgi_busy_buffers_size 128k;
            fastcgi_read_timeout 60;
        }

        location ~ /\.(?!well-known).* {
            deny all;
        }
    }
}
"@

$confPath = Join-Path $nginxDir 'conf\nginx-itask.conf'
[System.IO.File]::WriteAllText($confPath, $nginxConf, [System.Text.UTF8Encoding]::new($false))

# Clean up any leftover php-cgi/nginx processes bound to our ports
Get-Process -Name 'nginx' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Get-Process -Name 'php-cgi' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

$workerProcs = @{}
function Start-FastCgiWorker([int]$p) {
    $args = "-b 127.0.0.1:$p -d memory_limit=512M -d upload_max_filesize=25M -d post_max_size=32M"
    return Start-Process -FilePath $phpCgi -ArgumentList $args -WorkingDirectory $backendDir -WindowStyle Hidden -PassThru
}

$nginxProc = $null
try {
    for ($i = 0; $i -lt $Workers; $i++) {
        $p = $BaseFastCgiPort + $i
        $workerProcs[$p] = Start-FastCgiWorker $p
    }

    Write-Host "Started $Workers php-cgi.exe FastCGI workers on ports $BaseFastCgiPort..$($BaseFastCgiPort + $Workers - 1)."
    $nginxProc = Start-Process -FilePath $nginxExe -ArgumentList "-p `"$nginxDir`" -c conf/nginx-itask.conf -g `"daemon off;`"" -WorkingDirectory $nginxDir -WindowStyle Hidden -PassThru
    Write-Host "Nginx listening on http://127.0.0.1:$Port (PID $($nginxProc.Id))."

    while (-not $nginxProc.HasExited) {
        Start-Sleep -Seconds 1
        foreach ($p in @($workerProcs.Keys)) {
            $proc = $workerProcs[$p]
            if ($null -eq $proc -or $proc.HasExited) {
                $workerProcs[$p] = Start-FastCgiWorker $p
            }
        }
    }
} finally {
    if ($nginxProc -and -not $nginxProc.HasExited) {
        Stop-Process -Id $nginxProc.Id -Force -ErrorAction SilentlyContinue
    }
    Get-Process -Name 'nginx' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    foreach ($proc in $workerProcs.Values) {
        if ($proc -and -not $proc.HasExited) {
            Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
        }
    }
}
