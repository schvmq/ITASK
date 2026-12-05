<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TaskEvidence extends Model
{
    use HasFactory;

    protected $table = 'task_evidences';

    protected $fillable = [
        'task_id',
        'uploaded_by',
        'original_name',
        'file_path',
        'file_size',
        'mime_type',
        'remarks',
        'is_shared_event_wide',
        'shared_by',
        'shared_at',
    ];

    protected function casts(): array
    {
        return [
            'file_size' => 'integer',
            'is_shared_event_wide' => 'boolean',
            'shared_at' => 'datetime',
        ];
    }

    public function task(): BelongsTo
    {
        return $this->belongsTo(Task::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    public function sharedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'shared_by');
    }
}
