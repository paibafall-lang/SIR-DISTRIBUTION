document.getElementById('A4').onclick=async()=>{
 const a=document.getElementById('A3'),d=document.getElementById('A5')
 if(!parent.senedis){location.replace('../');return}
 try{
 const {action,payload}=a.value.trim().startsWith('{')?JSON.parse(a.value):{action:a.value,payload:JSON.parse(d.value||'{}')}
 if(action==='LOGIN_USER')a.value=''
 d.value=''
 const r=await parent.senedis(action,payload)
 d.value=JSON.stringify(r)
 }catch{d.value=JSON.stringify({success:false,message:'Demande illisible'})}
}
