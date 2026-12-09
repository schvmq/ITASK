<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'ollama' => [
        'host' => rtrim((string) env('OLLAMA_HOST', 'http://127.0.0.1:11434'), '/'),
        'model' => (string) env('OLLAMA_TEXT_MODEL', env('OLLAMA_MODEL', 'llama3.2:latest')),
        'vision_model' => (string) env('OLLAMA_VISION_MODEL', 'llama3.2-vision'),
        'timeout' => (int) env('OLLAMA_TIMEOUT', 15),
        'so_timeout' => (int) env('OLLAMA_SO_TIMEOUT', 90),
        'allow_in_tests' => (bool) env('OLLAMA_ALLOW_IN_TESTS', false),
    ],

];
