<?php
declare(strict_types=1);
require __DIR__.'/db.php';

if (PHP_SAPI !== 'cli') exit(1);
if ($argc === 4 && in_array($argv[1], ['deny','allow'], true)
    && in_array($argv[3], array_merge(...array_values(OPERATIONS)), true)) {
    $principal = sql('SELECT id, capability FROM principals WHERE name=?', [$argv[2]])->fetch();
    if (!$principal || !in_array($argv[3], OPERATIONS[$principal['capability']], true)) exit(1);
    sql($argv[1] === 'deny'
        ? 'INSERT IGNORE INTO denied_operations (principal_id, operation) VALUES (?,?)'
        : 'DELETE FROM denied_operations WHERE principal_id=? AND operation=?',
        [$principal['id'], $argv[3]]);
    exit;
}
if ($argc === 3 && in_array($argv[1], ['rotate','revoke'], true)) {
    $token = bin2hex(random_bytes(32));
    $rotate = $argv[1] === 'rotate';
    $q = sql('UPDATE principals SET active=?,token_hash=UNHEX(?),expires_at=UTC_TIMESTAMP()+INTERVAL 8 HOUR WHERE name=?',
        [(int)$rotate, hash('sha256', $token), $argv[2]]);
    if (!$q->rowCount()) exit(1);
    if ($rotate) echo $token, PHP_EOL;
    exit;
}

if ($argc !== 4 || !in_array($argv[2], ['submit','review'], true)
    || !in_array($argv[3], $fields[6]['options'], true) || $argv[3] === 'Autre'
    || !preg_match('/^[a-z0-9._-]{1,96}$/iD', $argv[1])) {
    exit("Usage: php api/access.php identifiant submit|review SDDV\n");
}
$token = bin2hex(random_bytes(32));
sql('INSERT INTO principals(name,capability,zone,token_hash,expires_at)
     VALUES(?,?,?,UNHEX(?),UTC_TIMESTAMP()+INTERVAL 8 HOUR)',
    [$argv[1], $argv[2], $argv[3], hash('sha256', $token)]);
echo $token, PHP_EOL;
