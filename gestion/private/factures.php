<?php
$select="SELECT IDFacturesEssai idFacture,DATE_FORMAT(DATE,'%Y-%m-%d') dateFacture,Doit doit,Adresse adresse,Reference reference,ObjetFacture objet,Prestation prestation,Numerofacture numeroFacture,LibelleFacture libelleFacture,ArreteFacture arreteFacture,Montant+0e0 montant,DATE_FORMAT(NULLIF(dateversement,''),'%Y-%m-%d') dateVersement,quittance,Nb nb,NumeroFactureDefinitive numeroFactureDefinitive,DATE_FORMAT(NULLIF(DateFACtureDefinitive,''),'%Y-%m-%d') dateFactureDefinitive FROM facturesessai ";
$id=(int)($p['idFacture']??0);
$like=fn($name)=>'%'.field($name).'%';
$date=fn($name)=>str_replace('-','',field($name));
switch($action){
case 'SEARCH_CLIENT_FACTURE_ESSAI':
 return ['clients'=>rows('SELECT DISTINCT Doit doit,Adresse adresse FROM facturesessai WHERE Doit LIKE ? LIMIT 100',[$like('recherche')])];
case 'SEARCH_FACTURE_ESSAI':
 return ['factures'=>rows($select.'WHERE DATE BETWEEN ? AND ? AND Numerofacture LIKE ? AND Doit LIKE ? ORDER BY IDFacturesEssai DESC',[$date('dateDebut'),$date('dateFin')?:'99991231',$like('numeroFacture'),$like('client')])];
case 'LOAD_TYPE_ESSAI_OPTIONS':
 return ['typesEssais'=>rows('SELECT IDTypeEssais idTypeEssai,Designation designation,PrixUnitaire+0e0 prixUnitaire,Unites unite FROM typeessais')];
case 'SAVE_FACTURE_ESSAI':
 $num=field('numeroFacture',true);
 check(!rows('SELECT IDFacturesEssai FROM facturesessai WHERE Numerofacture=? AND IDFacturesEssai<>?',[$num,$id]),'Numéro déjà utilisé.');
 $v=['DATE'=>$date('dateFacture'),'Doit'=>field('doit',true),'Adresse'=>field('adresse'),'Reference'=>field('reference'),'ObjetFacture'=>field('objet',true),'Prestation'=>field('prestation',true),'Numerofacture'=>$num,'LibelleFacture'=>field('libelleFacture'),'dateversement'=>$date('dateVersement'),'quittance'=>field('quittance'),'Nb'=>field('nb'),'NumeroFactureDefinitive'=>field('numeroFactureDefinitive'),'DateFACtureDefinitive'=>$date('dateFactureDefinitive')];
 foreach(['DATE','dateversement','DateFACtureDefinitive'] as $k)if($k==='DATE'||$v[$k])check(DateTime::createFromFormat('!Ymd',$v[$k])?->format('Ymd')===$v[$k],'Date invalide.');
 if(!$id)$v['Montant']=0;
 $id=saveRow('facturesessai','IDFacturesEssai',$id,$v);break;
case 'DELETE_FACTURE_ESSAI':
 one('SELECT IDFacturesEssai FROM facturesessai WHERE IDFacturesEssai=?',[$id]);
 check(!rows('SELECT 1 FROM bulletinessai WHERE IDFacturesEssai=?',[$id]),'Un bulletin est lié à cette facture.');
 q('DELETE FROM lignefacture WHERE IDFacturesEssai=?',[$id]);q('DELETE FROM facturesessai WHERE IDFacturesEssai=?',[$id]);return ['message'=>'Facture supprimée.'];
case 'DELETE_FACTURE_ESSAI_LINE':
case 'SAVE_FACTURE_ESSAI_LINE':
 if($action==='DELETE_FACTURE_ESSAI_LINE')$id=one('SELECT IDFacturesEssai FROM lignefacture WHERE IDLigneFacture=?',[(int)$p['idLigne']])['IDFacturesEssai'];
 one('SELECT IDFacturesEssai FROM facturesessai WHERE IDFacturesEssai=?',[$id]);
 if($action==='DELETE_FACTURE_ESSAI_LINE')q('DELETE FROM lignefacture WHERE IDLigneFacture=?',[(int)$p['idLigne']]);
 else{
 $type=one('SELECT PrixUnitaire FROM typeessais WHERE IDTypeEssais=?',[$p['idTypeEssai']]);
 $qty=filter_var(field('quantite'),FILTER_VALIDATE_INT);check($qty>0,'Quantité invalide.');
 q('INSERT INTO lignefacture(IDFacturesEssai,IDTypeEssais,Quantite,PrixUnitaire) VALUES(?,?,?,?)',[$id,$p['idTypeEssai'],$qty,$type['PrixUnitaire']]);
 }
 q('UPDATE facturesessai SET Montant=(SELECT COALESCE(SUM(Quantite*PrixUnitaire),0) FROM lignefacture WHERE IDFacturesEssai=?) WHERE IDFacturesEssai=?',[$id,$id]);break;
case 'LOAD_FACTURE_ESSAI':break;
default:throw new DomainException('Action inconnue.');
}
return ['facture'=>one($select.'WHERE IDFacturesEssai=?',[$id]),'lignes'=>rows('SELECT IDLigneFacture idLigne,Designation designation,Unites unite,Quantite quantite,l.PrixUnitaire+0e0 prixUnitaire,Quantite*l.PrixUnitaire+0e0 total FROM lignefacture l LEFT JOIN typeessais USING(IDTypeEssais) WHERE IDFacturesEssai=?',[$id])]+($action==='LOAD_FACTURE_ESSAI'?[]:['message'=>'Facture mise à jour.']);