<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('Cross-Origin-Resource-Policy: same-origin');
$root='C:/wamp64/projets-prives/SIR-DISTRIBUTION/api';
$path=parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH);
if (!is_string($path) || !str_starts_with($path,'/SIR-API/v1/')) {
    http_response_code(404);
    exit('{"error":"Route inconnue"}');
}
if ($path==='/SIR-API/v1/health') {
    if ($_SERVER['REQUEST_METHOD']!=='GET') {
        header('Allow: GET');
        http_response_code(405);
        exit('{"error":"Utilisez GET"}');
    }
    try {
        require $root.'/db.php';
        sql('SELECT 1 FROM interventions LIMIT 1');
        echo '{"service":"SIR Distribution","version":1,"status":"ok"}';
    } catch (Throwable $e) {
        http_response_code(503);
        echo '{"status":"unavailable"}';
    }
    exit;
}
$_SERVER['REQUEST_URI']='/api'.substr($_SERVER['REQUEST_URI'],strlen('/SIR-API'));
$headers = array_change_key_case(getallheaders(), CASE_LOWER);
$_SERVER['HTTP_AUTHORIZATION'] = $headers['authorization'] ?? $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
require $root.'/public/index.php';
