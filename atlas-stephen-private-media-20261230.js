/* Optional, user-selected Stephen private collection. No network transfer of imported bytes. */
(function(){
  "use strict";
  const personId="stephen_reed", schema="atlas-private-person-media-v1", dbName="atlas-private-person-media-v1";
  let items=[], urls=[], opening=null, loaded=false, generation=0, persisted=false;
  function database(){
    return new Promise((resolve,reject)=>{
      if(!window.indexedDB){reject(new Error("Local storage unavailable"));return;}
      const req=indexedDB.open(dbName,1);
      req.onupgradeneeded=()=>req.result.createObjectStore("collections");
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
    });
  }
  async function transaction(mode,action){
    const db=await database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("collections",mode), req=action(tx.objectStore("collections"));
      tx.oncomplete=()=>{db.close();resolve(req.result);};
      tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||req.error);};
    });
  }
  function validate(pack){
    if(!pack||pack.schema!==schema||pack.personId!==personId||!Array.isArray(pack.items)||pack.items.length!==20) throw Error("This is not Stephen’s 20-item private collection.");
    const seen=new Set(), clean=[];
    const fields=["id","title","date","place","sourceReference","summary","transcription","originalFilename","originalSha256"];
    for(const row of pack.items){
      if(!row||row.kind!=="document"||typeof row.id!=="string"||!row.id||seen.has(row.id)||typeof row.title!=="string"||!row.title)throw Error("The collection contains an invalid record.");
      if(typeof row.image!=="string"||!/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(row.image)||row.image.length>16000000)throw Error("The collection contains an invalid image.");
      if(typeof row.transcription!=="string"||!row.transcription.startsWith("Original: ")||!row.transcription.includes("\nTranslation: ")||!row.sourcePage||!row.originalAsset)throw Error("Missing document transcription or provenance.");
      const next={kind:row.kind,image:row.image,sourceLevel:row.sourceLevel==="viewer-capture"?"viewer-capture":"original"};
      for(const field of fields){
        if(row[field]!==undefined){if(typeof row[field]!=="string"||row[field].length>100000)throw Error("Invalid record text.");next[field]=row[field];}
      }
      for(const field of ["sourcePage","originalAsset"]){
        if(row[field]===undefined)continue;
        const u=new URL(row[field]);
        if(u.protocol!=="https:"||!["www.familysearch.org","www.sos.mo.gov","www.findagrave.com","mdh.contentdm.oclc.org","fromthepage.com","beta.fromthepage.com","chatgpt.com","shsmo.newspapers.com"].includes(u.hostname))throw Error("Unrecognized original-record link.");
        next[field]=u.href;
      }
      seen.add(row.id);clean.push(next);
    }

    return {schema,personId,items:clean};
  }
  function apply(pack){
    const nextUrls=[];let nextItems;
    try{
      nextItems=pack.items.map(row=>{
        const comma=row.image.indexOf(","), mime=row.image.slice(5,row.image.indexOf(";")), raw=atob(row.image.slice(comma+1));
        const bytes=new Uint8Array(raw.length); for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
        const url=URL.createObjectURL(new Blob([bytes],{type:mime}));nextUrls.push(url);
        const {image,...meta}=row;
        return {...meta,thumb:url,full:url,privateLocal:true,personId};
      });
    }catch(error){nextUrls.forEach(x=>URL.revokeObjectURL(x));throw error;}
    urls.forEach(x=>URL.revokeObjectURL(x));urls=nextUrls;items=nextItems;
  }
  function ensureLoaded(){
    if(loaded)return Promise.resolve(false);
    if(opening)return opening;
    const mark=generation;
    opening=transaction("readonly",s=>s.get(personId)).then(pack=>{
      if(mark!==generation||!pack)return false;
      apply(validate(pack));persisted=true;return true;
    }).catch(()=>false).finally(()=>{loaded=true;opening=null;});
    return opening;
  }
  function story(n){
    const dialog=document.createElement("dialog");dialog.setAttribute("aria-label",n.name+" life story");
    dialog.style.cssText="background:#102331;color:#eaf2f8;border:1px solid #68839a;border-radius:14px;padding:20px;width:min(720px,calc(100% - 30px));max-height:85dvh;overflow:auto;box-sizing:border-box;line-height:1.65;";
    const close=document.createElement("button");close.type="button";close.textContent="Close story";close.style.cssText="display:block;margin:0 0 14px auto;border:1px solid #68839a;color:#fff;background:#203b4c;padding:9px 14px;border-radius:8px";
    const h=document.createElement("h2");h.textContent=n.name+" — Life story";h.style.cssText="font-size:22px;margin:0 0 12px";
    dialog.append(close,h);
    for(const para of String(n.biography||"").split(/\n{2,}/).filter(Boolean)){
      const p=document.createElement("p");p.textContent=para;p.style.cssText="margin:0 0 14px;font-size:15px";dialog.append(p);
    }
    close.onclick=()=>dialog.close();dialog.addEventListener("close",()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
  }
  function mount(wrap,n,refresh){
    if(n.id!==personId)return;
    const section=document.createElement("section");section.style.cssText="border:1px solid #35516a;border-radius:9px;padding:12px;margin:10px 0;color:#dbe8f0;font-size:13px;line-height:1.45";
    section.setAttribute("aria-label","Stephen’s private collection");
    const heading=document.createElement("strong");heading.textContent="Private document collection";
    const status=document.createElement("p");status.style.cssText="margin:7px 0 10px";
    status.setAttribute("role","status");
    const setStatus=()=>{status.textContent=items.length?items.filter(x=>x.kind==="document").length+" document images loaded "+(persisted?"on this device.":"for this session."):"Load the private collection file to view readable original scans. Originals are not included in the publicly served Atlas.";};
    setStatus();
    const btn=(label)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.style.cssText="background:#163444;color:#e5eff7;border:1px solid #52728a;border-radius:7px;padding:10px;margin:3px 6px 3px 0;font-size:13px;";return b;};
    const input=document.createElement("input");input.type="file";input.accept=".json,application/json";input.hidden=true;
    const load=btn(items.length?"Replace private collection":"Load private originals"), read=btn("Read life story");
    const forget=btn("Remove private media from this device");
    const explain=document.createElement("p");explain.textContent="Selected media stays in this browser’s local storage, not on the Atlas server. Removing the local collection does not delete your Library originals.";explain.style.cssText="font-size:11px;color:#a9c0d1;margin:8px 0 0";
    const current=()=>section.isConnected&&document.getElementById("card")?.dataset.atlasPersonId===personId;
    load.onclick=()=>input.click();read.onclick=()=>story(n);
    input.onchange=async()=>{
      const file=input.files?.[0];if(!file)return;
      const mark=++generation;load.disabled=true;status.textContent="Reading private collection…";
      try{
        if(file.size>80000000)throw Error("Collection file is too large.");
        const pack=validate(JSON.parse(await file.text()));
        if(mark!==generation)return;
        apply(pack);loaded=true;persisted=false;
        try{await transaction("readwrite",s=>s.put(pack,personId));persisted=true;}catch(_){}
        if(current())refresh();
      }catch(error){status.textContent=error.message||"Could not load the private collection.";}
      finally{load.disabled=false;input.value="";}
    };
    forget.onclick=async()=>{
      ++generation;forget.disabled=true;
      try{await transaction("readwrite",s=>s.delete(personId));}catch(error){if(persisted){status.textContent="Unable to remove stored collection. Try again or clear this site’s browser data.";forget.disabled=false;return;}}
      urls.forEach(x=>URL.revokeObjectURL(x));urls=[];items=[];persisted=false;loaded=true;
      if(current())refresh();
    };
    section.append(heading,status,load,read,input);
    if(items.length)section.append(forget);
    section.append(explain);wrap.append(section);
    ensureLoaded().then(changed=>{if(changed&&current())refresh();});
  }
  window.AtlasStephenPrivate={mount,media:()=>items.slice()};
})();
