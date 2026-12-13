<?php

namespace App\Exceptions;

use RuntimeException;

class DuplicateEntityException extends RuntimeException
{
    public function __construct(
        string $message,
        public readonly array $conflict = [],
        public readonly string $field = 'title',
    ) {
        parent::__construct($message);
    }
}
