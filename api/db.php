<?php
declare(strict_types=1);

$configPath = dirname(__DIR__).'/mysql.php';
$config = is_file($configPath) ? require $configPath : [
    'host'=>'db', 'name'=>'sir', 'user'=>'sir', 'password'=>getenv('SIR_DB_PASSWORD'),
];
$dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $config['host'], $config['name']);
$db = new PDO($dsn, $config['user'], $config['password'], [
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
