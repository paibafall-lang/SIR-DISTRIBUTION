<?php
declare(strict_types=1);
require dirname(__DIR__).'/validate.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function encode(mixed $data): string
{
    return json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
}

function respond(mixed $body, int $status = 200): never
{
    global $db;
    $json = encode($body);
    if (isset($db) && $db->inTransaction()) $db->commit();
    http_response_code($status);
    echo $json;
    exit;
}

function report(array $row): array
{
    foreach (['answers','files'] as $key) {
        $row[$key] = json_decode($row[$key], true, flags: JSON_THROW_ON_ERROR);
    }
    return $row;
}

function payload(): array
{
    $type = explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0];
    check(in_array($type, ['application/json','multipart/form-data'], true), 'Format non pris en charge', 415);
    $raw = $type === 'application/json' ? file_get_contents('php://input', length: 262145) : ($_POST['payload'] ?? '');
    check(is_string($raw) && strlen($raw) <= 262144, 'Requête trop grande', 413);
    $body = json_decode($raw, true, 10);
    check(is_array($body), 'JSON invalide', 400);
    return $body;
}

function download(array $row, int $index): never
{
    global $db;
    $file = $row['files'][$index] ?? null;
    check($file !== null, 'Pièce introuvable', 404);
    $ext = ['image/jpeg'=>'jpg','image/png'=>'png','application/pdf'=>'pdf'][$file['mime']];
    if(!defined('SIR_WEB_USERS')) $db->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, false);
    $stream = sql('SELECT content FROM file_chunks WHERE report_id=? AND revision=? AND position_no=? ORDER BY chunk_no',
        [$row['id'], $file['revision'], $index]);
    header('Content-Type: '.$file['mime']);
    header('Content-Disposition: attachment; filename="piece-'.$index.'.'.$ext.'"');
    header('Content-Length: '.$file['size']);
    while (($chunk = $stream->fetchColumn()) !== false) echo $chunk;
    exit;
}

try {
    $mobile=defined('SIR_WEB_USERS');
    if($mobile){
        require dirname(__DIR__).'/mobile.php';
        $user=mobileUser();
    }else{
    require dirname(__DIR__).'/db.php';
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    check(preg_match('/^Bearer ([a-f0-9]{64})$/D', $auth, $token) === 1, 'Authentification requise', 401);
    $user = sql('SELECT id,name,capability,zone,expires_at FROM principals WHERE token_hash=UNHEX(?) AND active AND expires_at>UTC_TIMESTAMP()',
        [hash('sha256', $token[1])])->fetch();
    check((bool)$user, 'Accès expiré ou inconnu', 401);
    $denied = sql('SELECT operation FROM denied_operations WHERE principal_id=?', [$user['id']])->fetchAll(PDO::FETCH_COLUMN);
    $user['permissions'] = array_values(array_diff(OPERATIONS[$user['capability']], $denied));
    }
    $require = static function (string $operation) use ($user): void {
        check(in_array($operation, $user['permissions'], true), 'Opération non autorisée', 403);
    };
    $review = $user['capability'] === 'review';
    $scope = $review ? 'zone=?' : 'zone=? AND owner_id=?';
    $params = $review ? [$user['zone']] : [$user['zone'], $user['id']];
    if($mobile){$scope='owner_id=?';$params=[$user['id']];}
    $method = $_SERVER['REQUEST_METHOD'];
    $path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    if ($path === '/api/v1/me' && $method === 'GET') respond($user);
    $require('read');
    if ($path === '/api/v1/fields' && $method === 'GET') respond(['version'=>1,'fields'=>$fields]);
    if($mobile && ($path==='/api/v1/catalog'||$method==='POST')){
        require_once dirname($private,2).'/gestion/private/catalog.php';
        $refs=referenceData($web,$private);
        if($path==='/api/v1/catalog'&&$method==='GET')respond($refs);
        allowReferences($fields,$refs);
    }
    check(preg_match('~^/api/v1/interventions(?:/([1-9][0-9]*)(?:/(decision|resubmit|files/([0-9])))?)?$~D', $path, $m) === 1,
        'Route inconnue', 404);
    $id = $m[1] ?? null;
    $action = $m[2] ?? '';
    $select = "SELECT id,client_uuid,number,state,version,answers,files,created_at FROM interventions WHERE $scope";
    if ($method === 'GET') {
        if (!$id) {
            $before = filter_var($_GET['before'] ?? PHP_INT_MAX, FILTER_VALIDATE_INT);
            check($before > 0, 'Curseur invalide');
            $rows = sql("$select AND id<? ORDER BY id DESC LIMIT 50", [...$params,$before])->fetchAll();
            respond(array_map('report', $rows));
        }
        $row = sql("$select AND id=?", [...$params,$id])->fetch();
        check($row && (!$action || isset($m[3])), 'Dossier introuvable', 404);
        $row = report($row);
        if (isset($m[3])) {
            $require('files');
            download($row, (int)$m[3]);
        }
        if($mobile){
            $row['history']=sql('SELECT version,state,comment_text,happened_at,CASE WHEN actor=? THEN ? ELSE \'Responsable de validation\' END AS actor FROM events WHERE report_id=? ORDER BY version',[$user['id'],$user['name'],$id])->fetchAll();
        }else $row['history'] = sql('SELECT e.version,e.state,e.comment_text,e.happened_at,p.name AS actor
            FROM events e JOIN principals p ON p.id=e.actor WHERE report_id=? ORDER BY version', [$id])->fetchAll();
        respond($row);
    }

    check($method === 'POST' && (!$id || in_array($action, ['decision','resubmit'], true)), 'Méthode refusée', 405);
    check($review === ($action === 'decision'), 'Action interdite', 403);
    $body = payload();
    $keys = $review ? ['version','state','comment'] : [$id ? 'version' : 'uuid','answers','sha256'];
    check(!array_diff(array_keys($body), $keys), 'Propriété inattendue');
    $base = $id ? ($body['version'] ?? null) : 0;
    check(is_int($base) && $base >= ($id ? 1 : 0), 'Version invalide');
    $version = $base + 1;
    $note = '';
    $snapshot = null;
    $files = [];
    if ($review) {
        $state = $body['state'] ?? null;
        $note = $body['comment'] ?? '';
        check(is_string($state) && is_string($note) && strlen($note) <= 4000 && !$_FILES, 'Décision invalide');
        $require(match ($state) {
            'En validation' => 'review', 'À corriger' => 'return',
            'Validée' => 'validate', 'Archivée' => 'archive',
            default => throw new DomainException('Décision inconnue', 422),
        });
        check($state !== 'À corriger' || trim($note) !== '', 'Motif obligatoire');
    } else {
        $require($id ? 'resubmit' : 'submit');
        $state = 'Transmise';
        $values = answers($body['answers'] ?? null);
        check($mobile || $values[7] === $user['zone'], 'Zone non autorisée', 403);
        $files = attachments($body['sha256'] ?? null);
        foreach ($files as $i=>$file) $files[$i]['revision'] = $version;
        $snapshot = encode(['answers'=>$values,'files'=>$files]);
    }
    $hash = hash('sha256', encode([$user['id'],$state,$note,$snapshot]));
    $db->beginTransaction();
    if (!$id) {
        $uuid = $body['uuid'] ?? '';
        check(is_string($uuid) && preg_match('/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/D', $uuid) === 1, 'UUID invalide');
        // La contrainte unique sérialise les envois simultanés du même terminal.
        if($mobile){
            sql('INSERT INTO interventions(owner_id,client_uuid,zone,state,answers,files) VALUES(?,?,?,?,?,?) ON CONFLICT(owner_id,client_uuid) DO NOTHING',
                [$user['id'],$uuid,$values[7],$state,encode($values),encode($files)]);
            $id=sql('SELECT id FROM interventions WHERE owner_id=? AND client_uuid=?',[$user['id'],$uuid])->fetchColumn();
        }else{
        sql('INSERT INTO interventions(owner_id,client_uuid,zone,state,answers,files)
            VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)',
            [$user['id'],$uuid,$user['zone'],$state,encode($values),encode($files)]);
        $id = $db->lastInsertId();
        }
    }
    $row = sql("$select AND id=?".($mobile?"":" FOR UPDATE"), [...$params,$id])->fetch();
    check((bool)$row, 'Dossier introuvable', 404);
    $created = $row['number'] === null;
    if (!$created) {
        if ($base !== $row['version']) {
            $prior = sql('SELECT request_hash FROM events WHERE report_id=? AND version=?', [$id,$version])->fetchColumn();
            if ($prior === $hash) respond(report($row));
            respond(['error'=>'Conflit de version','current'=>$row['version']], 409);
        }
        $allowed = match ($row['state']) {
            'Transmise' => ['En validation','À corriger'],
            'En validation' => ['Validée','À corriger'],
            'Validée' => ['Archivée'],
            'À corriger' => ['Transmise'],
            default => []
        };
        check(in_array($state, $allowed, true) && ($review || $row['state'] === 'À corriger'), 'Transition interdite', 409);
        if ($review) check($state !== 'Transmise', 'Réservé au déposant', 403);
        sql('UPDATE interventions SET state=?,version=? WHERE id=?', [$state,$version,$id]);
        if (!$review) sql('UPDATE interventions SET answers=?,files=? WHERE id=?', [encode($values),encode($files),$id]);
    }
    sql('INSERT INTO events(report_id,version,actor,state,comment_text,request_hash,snapshot) VALUES(?,?,?,?,?,?,?)',
        [$id,$version,$user['id'],$state,$note,$hash,$snapshot]);
    foreach ($files as $i=>$file) {
        $handle = fopen($_FILES["file$i"]['tmp_name'], 'rb');
        $bytes = 0;
        for ($n=0; $bytes < $file['size']; $n++) {
            $chunk = fread($handle, 1048576);
            if (!$chunk) throw new RuntimeException('Lecture incomplète');
            sql('INSERT INTO file_chunks VALUES(?,?,?,?,?)', [$id,$version,$i,$n,$chunk]);
            $bytes += strlen($chunk);
        }
        fclose($handle);
    }
    if ($created) {
        sql('UPDATE interventions SET number=? WHERE id=?', [sprintf('IR-%s-%06d', gmdate('Y'), $id),$id]);
    }
    respond(report(sql("$select AND id=?", [...$params,$id])->fetch()), $created ? 201 : 200);
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    if ($e instanceof DomainException) respond(['error'=>$e->getMessage()], $e->getCode());
    error_log(get_class($e).' '.$e->getCode().' line '.$e->getLine());
    respond(['error'=>'Erreur interne'], 500);
}
