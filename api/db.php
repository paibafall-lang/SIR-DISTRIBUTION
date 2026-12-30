<?php
declare(strict_types=1);

$db = new PDO('mysql:host=db;dbname=sir;charset=utf8mb4', 'sir', getenv('SIR_DB_PASSWORD'), [
    PDO::ATTR_EMULATE_PREPARES => false,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
]);
$db->exec("SET time_zone = '+00:00'");
$fields = json_decode(file_get_contents(dirname(__DIR__).'/fields.json'), true, flags: JSON_THROW_ON_ERROR);

function sql(string $query, array $args = []): PDOStatement
{
    global $db;
    $stmt = $db->prepare($query);
    $stmt->execute($args);
    return $stmt;
}

const OPERATIONS = [
    'submit' => ['read','files','submit','resubmit'],
    'review' => ['read','files','review','return','validate','archive'],
];
