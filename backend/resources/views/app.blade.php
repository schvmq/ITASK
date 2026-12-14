<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <link rel="icon" type="image/svg+xml" href="/icon.svg">
    <link rel="shortcut icon" type="image/svg+xml" href="/icon.svg">
    <title inertia>{{ config('app.name', 'iTasks') }}</title>
    <link rel="preconnect" href="https://fonts.bunny.net">
    <link href="https://fonts.bunny.net/css?family=montserrat:400,500,600,700,800|jetbrains-mono:400,500,600,700&display=swap" rel="stylesheet" />
    <script>
        (function() {
            try {
                var storedTheme = localStorage.getItem('itask_theme');
                var systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
                var theme = storedTheme === 'dark' || (!storedTheme && systemDark) || (storedTheme === 'system' && systemDark) ? 'dark' : 'light';
                document.documentElement.setAttribute('data-theme', theme);
                if (theme === 'dark') {
                    document.documentElement.classList.add('dark');
                } else {
                    document.documentElement.classList.remove('dark');
                }
                var storedFontSize = localStorage.getItem('itask_font_size');
                var validSizes = { 'very-small': 1, 'small': 1, 'normal': 1, 'large': 1, 'very-large': 1 };
                var fontSize = storedFontSize && validSizes[storedFontSize] ? storedFontSize : 'normal';
                document.documentElement.setAttribute('data-font-size', fontSize);
            } catch (e) {}
        })();
    </script>
    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.tsx'])
    @inertiaHead
</head>
<body class="font-sans antialiased text-[color:var(--text)] bg-[color:var(--background)] min-h-screen selection:bg-[color:var(--primary)] selection:text-white">
    @inertia
</body>
</html>
