<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $password = Hash::make('password');

        // 1. System Administrator
        User::updateOrCreate(
            ['email' => 'admin@carsu.edu.ph'],
            [
                'name' => 'ITASK Administrator',
                'password' => $password,
                'email_verified_at' => now(),
                'is_admin' => true,
            ]
        );

        // 2. 19 Verified Faculty & Student Users (General system peer accounts)
        // 2. Verified Institutional Faculty / Personnel Accounts (CarSU CCIS Pilot Cohort)
        $users = [
            ['name' => 'Bryan Jay Oja', 'email' => 'bryanjay.oja@carsu.edu.ph', 'position_title' => 'Faculty Coordinator', 'department' => 'College of Computing and Information Sciences'],
            ['name' => 'Juan Dela Cruz', 'email' => 'juan.delacruz@carsu.edu.ph', 'position_title' => 'Instructor I', 'department' => 'Department of Information Technology'],
            ['name' => 'Maria Santos', 'email' => 'maria.santos@carsu.edu.ph', 'position_title' => 'Assistant Professor II', 'department' => 'Department of Computer Science'],
            ['name' => 'Mark Anthony Reyes', 'email' => 'mark.reyes@carsu.edu.ph', 'position_title' => 'Instructor III', 'department' => 'Department of Information Systems'],
            ['name' => 'Angelica Flores', 'email' => 'angelica.flores@carsu.edu.ph', 'position_title' => 'Assistant Professor I', 'department' => 'Department of Information Technology'],
            ['name' => 'Christian Bautista', 'email' => 'christian.bautista@carsu.edu.ph', 'position_title' => 'Instructor II', 'department' => 'Department of Computer Science'],
            ['name' => 'Bea Alonzo', 'email' => 'bea.alonzo@carsu.edu.ph', 'position_title' => 'Assistant Professor III', 'department' => 'Department of Information Systems'],
            ['name' => 'John Paul Garcia', 'email' => 'john.garcia@carsu.edu.ph', 'position_title' => 'Instructor I', 'department' => 'Department of Information Technology'],
            ['name' => 'Claire Mendoza', 'email' => 'claire.mendoza@carsu.edu.ph', 'position_title' => 'Assistant Professor II', 'department' => 'Department of Computer Science'],
            ['name' => 'Paolo Torres', 'email' => 'paolo.torres@carsu.edu.ph', 'position_title' => 'Instructor III', 'department' => 'Department of Information Systems'],
            ['name' => 'Dianne Ramos', 'email' => 'dianne.ramos@carsu.edu.ph', 'position_title' => 'Assistant Professor I', 'department' => 'Department of Information Technology'],
            ['name' => 'Kenneth Navarro', 'email' => 'kenneth.navarro@carsu.edu.ph', 'position_title' => 'Instructor II', 'department' => 'Department of Computer Science'],
            ['name' => 'Alyssa Valdez', 'email' => 'alyssa.valdez@carsu.edu.ph', 'position_title' => 'Instructor I', 'department' => 'Department of Information Systems'],
            ['name' => 'Gabriel Castillo', 'email' => 'gabriel.castillo@carsu.edu.ph', 'position_title' => 'Assistant Professor I', 'department' => 'Department of Information Technology'],
            ['name' => 'Patricia Aquino', 'email' => 'patricia.aquino@carsu.edu.ph', 'position_title' => 'Instructor II', 'department' => 'Department of Computer Science'],
            ['name' => 'Miguel Villanueva', 'email' => 'miguel.villanueva@carsu.edu.ph', 'position_title' => 'Instructor I', 'department' => 'Department of Information Systems'],
            ['name' => 'Joshua Tan', 'email' => 'joshua.tan@carsu.edu.ph', 'position_title' => 'Assistant Professor I', 'department' => 'Department of Information Technology'],
            ['name' => 'Sarah Geronimo', 'email' => 'sarah.geronimo@carsu.edu.ph', 'position_title' => 'Instructor III', 'department' => 'Department of Computer Science'],
            ['name' => 'Carlos Yulo', 'email' => 'carlos.yulo@carsu.edu.ph', 'position_title' => 'Assistant Professor II', 'department' => 'Department of Information Systems'],
        ];

        foreach ($users as $userData) {
            User::updateOrCreate(
                ['email' => $userData['email']],
                [
                    'name' => $userData['name'],
                    'password' => $password,
                    'email_verified_at' => now(),
                    'is_admin' => false,
                    'position_title' => $userData['position_title'],
                    'department' => $userData['department'],
                ]
            );
        }

        // 3. Standardized Skills Catalog (18 Skills across 4 Categories)
        $this->call(StandardizedSkillsSeeder::class);
    }
}
