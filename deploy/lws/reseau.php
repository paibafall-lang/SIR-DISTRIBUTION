<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Cache-Control: private, no-cache, no-store, max-age=0');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('Cross-Origin-Resource-Policy: same-origin');
$nonce=bin2hex(random_bytes(16));
header("Content-Security-Policy: default-src 'none'; script-src 'nonce-$nonce'; frame-ancestors 'none'; base-uri 'none'");
if (empty($_SERVER['HTTPS']) || $_SERVER['HTTPS']==='off'||$_SERVER['REQUEST_METHOD']!=='POST') {
    http_response_code(403);exit;
}
define('SIR_NETWORK',true);
$cfg=require __DIR__.'/private/reseau.php';
$key=$_POST['ticket']??'';
if(!is_string($key)||time()>$cfg['until']||!hash_equals($cfg['digest'],hash('sha256',$key))){
    http_response_code(403);exit("Accès expiré ou incorrect.");
}
header('Content-Type: text/html; charset=utf-8');
?><!doctype html><html lang="fr"><meta charset="utf-8"><title>SIR Distribution</title>
<p id="info">Chargement du réseau…</p>
<script nonce="<?= $nonce ?>">
const data=<?=json_encode($cfg['branches'],JSON_HEX_TAG|JSON_HEX_AMP|JSON_THROW_ON_ERROR)?>;
const storage='sir-distribution:/:network-v1';
try {
 const next=JSON.stringify(data),old=localStorage.getItem(storage);
 if(!old||old===next||confirm('Un réseau est déjà enregistré dans ce navigateur. Remplacer ses rattachements par ceux des classeurs ? Les interventions sont conservées.')){
 localStorage.setItem(storage,next);
 }
 location.replace('/');
} catch {
 document.getElementById('info').textContent="Stockage local indisponible. Autorisez le stockage pour ce site et réessayez.";
}
</script></html>