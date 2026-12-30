<?php
declare(strict_types=1);

function check(bool $ok, string $message, int $code = 422): void
{
    if (!$ok) {
        throw new DomainException($message, $code);
    }
}

function answers(mixed $data): array
{
    global $fields;
    check(is_array($data), 'Réponses manquantes');
    $out = [];
    foreach ($fields as $f) {
        $k = $f['id'];
        if ($k === '21') continue;
        $value = $data[$k] ?? '';
        check(is_string($value) && strlen($value) <= 8000, "Champ $k invalide");
        $value = trim($value);
        check(!$f['required'] || $value !== '', "Champ $k requis");
        if ($value === '') continue;
        if ($f['type'] === 'select') {
            check(in_array($value, $f['options'], true), "Choix $k inconnu");
        }
        if ($k === '15') {
            $items = array_map('trim', explode(',', $value));
            check(!array_diff($items, $f['options']) && count(array_unique($items)) === count($items)
                && (count($items) === 1 || !in_array('Aucun', $items, true)), 'Conducteurs incompatibles');
            $value = implode(', ', $items);
        }
        if ($value === 'Autre' || ($k === '15' && in_array('Autre', $items, true))) {
            $detail = $data[$k.'x'] ?? null;
            check(is_string($detail) && trim($detail) !== '' && strlen($detail) <= 2000, "Précision $k requise");
            $out[$k.'x'] = trim($detail);
        }
        $out[$k] = $value;
    }
    check(!array_diff_key($data, $out, [9=>true,12=>true]), 'Clé inattendue ou précision obsolète');
    check(preg_match('/^(\d{4})-(\d\d)-(\d\d)$/D', $out[1], $date) === 1
        && checkdate((int)$date[2], (int)$date[3], (int)$date[1]), 'Date invalide');
    check(preg_match('/^([01]\d|2[0-3]):[0-5]\d$/D', $out[2]) === 1, 'Heure invalide');
    check(preg_match('/^[+-]?\d+([.,]\d+)?$/D', $out[14]) === 1, 'Tension invalide');
    $out[14] = str_replace(',', '.', $out[14]);
    return $out;
}

function attachments(mixed $hashes): array
{
    check(is_array($hashes) && array_is_list($hashes) && count($hashes) <= 10
        && count($_FILES) === count($hashes), 'Manifeste incomplet ou trop de pièces');
    $files = [];
    $mime = new finfo(FILEINFO_MIME_TYPE);
    foreach ($hashes as $i=>$expected) {
        $f = $_FILES["file$i"] ?? null;
        check($f && $f['error'] === UPLOAD_ERR_OK && $f['size'] > 0 && $f['size'] <= 100000000,
            "Pièce $i inaccessible ou trop grande");
        $path = $f['tmp_name'];
        $type = $mime->file($path);
        check(in_array($type, ['image/jpeg','image/png','application/pdf'], true)
            && ($type === 'application/pdf' || @getimagesize($path)), "Format refusé pour la pièce $i");
        check(hash_file('sha256', $path) === $expected, "Empreinte incorrecte pour la pièce $i");
        $files[] = ['mime'=>$type, 'size'=>$f['size'], 'sha256'=>$expected, 'name'=>basename($f['name'])];
    }
    return $files;
}
