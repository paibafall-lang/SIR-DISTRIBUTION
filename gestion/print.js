document.getElementById('A7').onclick=async()=>{
 const id=Number(document.getElementById('A6').value)
 const bill=location.pathname.endsWith('/facturation.html')
 const w=window.open('','_blank')
 if(!w)return alert('Autorisez la fenêtre d’impression.')
 w.opener=null
 const r=await parent.senedis(bill?'LOAD_FACTURE_ESSAI':'LOAD_BULLETIN_FORM',bill?{idFacture:id}:{idBulletin:id,idFacture:Number(document.querySelector('[data-bulletin="'+id+'"]')?.dataset.facture)})
 const d=w.document
 function add(tag,text,host=d.body){const el=d.createElement(tag);el.textContent=text??'';host.append(el);return el}
 if(!r.success){add('p',r.message);return}
 d.title='SIR Distribution — '+(bill?'Facture':'Bulletin d’essai')+' '+id
 add('style','@page{size:A4 '+(bill?'portrait':'landscape')+';margin:15mm}body{font:10pt Arial;print-color-adjust:exact}img{width:22mm;float:left}h1{font-size:15pt;text-align:right;padding:8mm 0}h2{text-align:center;font-size:12pt}table{border-collapse:collapse;width:100%;margin:6mm 0}th,td{border:1px solid;padding:2mm}th{background:#c083ff}tr{break-inside:avoid}p{white-space:pre-wrap}footer{display:flex;justify-content:space-around;margin-top:18mm;font-weight:bold}aside{color:#963400;text-align:center;margin:4mm}')
 const f=r.facture,b=r.bulletin
 const money=v=>Number(v).toLocaleString('fr-FR')
 const date=v=>v?.split('-').reverse().join('/')||''
 function table(headers,lines){
 const t=add('table');const h=add('tr','',add('thead','',t))
 for(const k of headers)add('th',k,h)
 const body=add('tbody','',t)
 for(const line of lines){const tr=add('tr','',body);for(const cell of line)add('td',cell,tr)}
 }
 add('aside','Épreuve de contrôle • document à valider')
 if(bill){const banner=add('h2','FACTURE D’ESSAI ET VÉRIFICATION DES TRANSFORMATEURS TI-TP');banner.style='background:red;color:white;padding:10px'}
 const logo=add('img');logo.src=new URL('../senelec.png',location.href).href
 if(bill){
 logo.style='float:none;display:block;margin:auto'
 add('p','Direction Distribution\nDakar, le '+date(f.dateFacture)).style.textAlign='right'
 add('p','Service Administration Gestion et Logistique\nUnité Gestion et Comptabilité')
 add('h2',(f.libelleFacture||'FACTURE')+'     '+f.numeroFacture)
 for(const [label,value] of [['Doit',f.doit],['Référence',f.reference],['Objet',f.objet],['Prestation',f.prestation]])add('p',label+'     '+(value||''))
 table(['Item','Désignation','Unité','Quantité','Prix unitaire','Montant'],r.lignes.map((l,i)=>[i+1,l.designation,l.unite,l.quantite,money(l.prixUnitaire),money(l.total)]))
 const ht=Number(f.montant),tax=Math.round(ht*.18)
 add('p','Total HT     '+money(ht)+'\nTVA 18 %     '+money(tax)+'\nTotal TTC     '+money(ht+tax)+' FCFA').style.textAlign='right'
 add('p','Arrêté de la présente facture à la somme de '+(f.arreteFacture||money(ht+tax)+' FCFA'))
 add('footer','Le Chef de service')
 }else{
 add('h1','BULLETIN D’ESSAI DE TRANSFORMATEUR DE MESURE')
 add('p','N° bulletin     '+id+'     N° essai     '+(b.numeroEssai||'')+'     N° facture     '+f.numeroFacture)
 add('h2','CARACTÉRISTIQUES DU TRANSFORMATEUR')
 table(['N° TC','Appareil','Primaire','Secondaire','Classe','P (VA)','Isolement','Surtension'],[1,2].map(i=>[b.numeroTC,b.appareilUtilise,b.primaire,b['secondaire'+i],b['classe'+i],b['pva'+i],b.tensionIsolement,b.classeSurtensite]))
 table(['Item','P et masse','1 S et masse','2 S et masse','P et 1 S','P et 2 S','U essai','Observation','P1 – 1 S1','P1 – 2 S1','P / 1 S','P / 2 S'],r.essais.map((e,i)=>[i+1,e.pMasse,e.s1Masse,e.s2Masse,e.pS1,e.pS2,e.uEssai,e.observation,e.concordance,e.concordance2,e.rapport,e.rapport2]))
 add('p','Observations     '+(b.observations||''))
 const footer=add('footer');for(const s of ['LE CHEF D’UNITÉ','LE CHEF DE SERVICE',date(b.dateEssai)])add('span',s,footer)
 }
 await logo.decode();w.print()
}