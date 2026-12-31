<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header_register_callback(static function () {
    header('Cache-Control: private, no-store, no-cache, must-revalidate, max-age=0');
    header('Vary: Authorization');
    header('Pragma: no-cache');
    header('X-Accel-Expires: 0');
});
header('X-Content-Type-Options: nosniff');
if (empty($_SERVER['HTTPS']) || $_SERVER['HTTPS']==='off') {
    http_response_code(403);
    exit('{"error":"HTTPS obligatoire"}');
}
$root=__DIR__.'/private/api';
$route='/api/v1/'.($_GET['sir_route']??'');
unset($_GET['sir_route']);
$_SERVER['REQUEST_URI']=$route;
if ($route==='/api/v1/status' && $_SERVER['REQUEST_METHOD']==='GET') {
    echo '{"service":"SIR Distribution","version":1,"status":"online"}';
    exit;
}
$headers=array_change_key_case(getallheaders(),CASE_LOWER);
$_SERVER['HTTP_AUTHORIZATION']=$headers['authorization']??$_SERVER['HTTP_AUTHORIZATION']??$_SERVER['REDIRECT_HTTP_AUTHORIZATION']??'';
define('SIR_WEB_USERS',true);
require $root.'/public/index.php';
