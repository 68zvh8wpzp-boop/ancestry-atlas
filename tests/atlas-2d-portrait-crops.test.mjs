import assert from "node:assert/strict";
import {readFile,stat} from "node:fs/promises";
import {test} from "node:test";
import vm from "node:vm";
import {createHash} from "node:crypto";
import {canonicalGraph,installCanonical} from "./atlas-test-graph.mjs";
const root=new URL("../",import.meta.url);
const read=p=>readFile(new URL(p,root),"utf8");
async function images(){
 const [registry,main,map,snapshot,layoutSource]=await Promise.all([
  read("atlas-2d-portrait-index-20261123.js"),read("atlas-v3.9.63.html"),
  read("atlas-2d-map.js"),read("atlas-canonical-family-data.js"),
  read("atlas-2d-layout.js")
 ]);
 const context={window:{}};vm.runInNewContext(registry,context);
 vm.runInNewContext(snapshot,context);vm.runInNewContext(layoutSource,context);
 return {portrait:context.window.ATLAS_2D_PORTRAITS,data:context.window.AtlasCanonicalGraph.read(),
  layout:context.window.Atlas2DLayout.create(context.window.AtlasCanonicalGraph.read(),"you"),
  map,registry,main};
}
test("25 person-linked portraits with untouched family relationships",async()=>{
 const {portrait,data,layout,registry,main}=await images();
 assert.equal(Object.keys(portrait).length,25);
 assert.equal(data.nodes.length,123);
 assert.equal(data.edges.length,127);
 assert.ok(!('moses_roberts' in portrait),'No verified portrait of Moses; do not invent one');
 for(const id of Object.keys(portrait)){
  assert.ok(data.nodes.some(x=>x.id===id),id+" must be a known Atlas person");
  assert.ok(layout.positions.has(id),id+" must be plotted in connected Tree");
  assert.ok(portrait[id].url&&portrait[id].title&&portrait[id].provenance,id+" needs source metadata");
  assert.ok(!portrait[id].url.includes("data:image"),"Original URL must remain preserved");
 }
 assert.ok(!/DATA\.nodes\.(push|splice)|DATA\.edges\.(push|splice)/.test(registry));
 assert.match(main,/const DATA = window\.AtlasCanonicalGraph\.read\(\)/);
});
test("all 19 presentation crops source real bundled images; coordinates stay inside original image",async()=>{
 const {portrait}=await images();
 const cropEntries=Object.entries(portrait).filter(([_,v])=>v.crop);
 assert.equal(cropEntries.length,19);
 for(const [id,v] of cropEntries){
  assert.ok(Array.isArray(v.crop)&&v.crop.length===4,"Missing crop rectangle: "+id);
  const [x,y,w,h]=v.crop;
  for(const n of v.crop)assert.ok(Number.isFinite(n)&&n>=0&&n<=1,id+" normalised bounds");
  assert.ok(w>0&&h>0&&x+w<=1.00000001&&y+h<=1.00000001,id+" rectangle within source");
  assert.ok(v.identityEvidence&&v.sourceStatus,id+" must record identity claim");
  assert.ok(v.type==="identified-solo-crop"||v.type==="identified-group-crop");
  assert.ok(!/^https?:/.test(v.url),"New crops must use preserved local image");
  const file=await stat(new URL(v.url,root));
  assert.ok(file.size>1000,"Actual bundled photograph: "+v.url);
 }
 assert.equal(cropEntries.filter(([_,v])=>v.type==="identified-group-crop").length,7);
 assert.equal(cropEntries.filter(([_,v])=>v.type==="identified-solo-crop").length,12);
});
test("group positions are explicitly caption-identifiable; distinct Isaiahs not conflated",async()=>{
 const {portrait}=await images();
 for(const id of ["james_sheldon","inez_karen","sarah_carling","charles_albert","jonathan_henry","della_ray","marion_brenay"]){
  assert.equal(portrait[id].type,"identified-group-crop");
  assert.equal(portrait[id].sourceStatus,"captioned");
  assert.match(portrait[id].identityEvidence,/left|right|central|caption/i);
 }
 assert.equal(portrait.james_sheldon.url,portrait.inez_karen.url);
 assert.equal(portrait.jonathan_henry.url,portrait.della_ray.url);
 assert.ok(!("isaiah_hill" in portrait),
  "The Isaiah with Lydia Ross is not the older direct ancestor; do not show his face there");
 assert.ok(!("russell_hill" in portrait),"An uncertain collateral image cannot be his portrait");
 assert.ok(!("isaac_carling" in portrait),"No invented Isaac Carling portrait");
 assert.equal(portrait.grace_hill.url,"assets/inez-life-story/image2.jpeg");
 assert.equal(portrait.grace_hill.sourceBlobSha,"60f036df64337f19afe59c8f99639e1b4f89004c");
 assert.match(portrait.grace_hill.identityEvidence,/Inez.*manuscript/);
});
test("Canvas draws proportional real crops and retains silhouettes when photo fails",async()=>{
 const {map}=await images();
 assert.doesNotThrow(()=>new vm.Script(map));
 // Both cards and Canvas now use the shared, read-only crop/contain implementation.
 const helper=await read("atlas-family-portrait-ui-20261123.js");
 const sandbox={window:{},document:{readyState:"loading",addEventListener(){}}};
 vm.runInNewContext(helper,sandbox);
 const ui=sandbox.window.AtlasFamilyPortraitUI;
 const bounds=ui.portraitBounds({crop:[0.25,0.125,0.5,0.75]},800,400);
 assert.deepEqual({...bounds},{sx:200,sy:50,sw:400,sh:300});
 const fit=ui.fitPortrait(bounds.sw,bounds.sh,100,100);
 assert.deepEqual({...fit},{w:100,h:75,x:0,y:12.5});
 const tall=ui.fitPortrait(100,400,120,120);
 assert.deepEqual({...tall},{w:30,h:120,x:45,y:0});
 assert.deepEqual({...ui.portraitBounds({crop:[0.9,0,0.5,1]},800,400)},{sx:0,sy:0,sw:800,sh:400});
 assert.match(map,/lib\?\.portraitBounds\(meta,iw,ih\)/);
 assert.match(map,/lib\?\.fitPortrait\(b\.sw,b\.sh,width,height\)/);
 assert.match(map,/ctx\.drawImage\(img,b\.sx,b\.sy,b\.sw,b\.sh,x\+f\.x,y\+f\.y,f\.w,f\.h\)/);
 assert.match(map,/img\.onerror=function\(\)\{/);
 assert.match(map,/state\.index\+1<state\.choices\.length/);
 assert.match(map,/photo\.activeEntry\|\|portraits\[id\]/);
 assert.match(map,/ctx\.ellipse/);
 assert.match(map,/Portrait: /);
 assert.match(map,/selected-photo-source/);
 assert.match(map,/photoLink.href=portraitMeta.fullSourceUrl\|\|portraitMeta.url/);
 assert.match(map,/Photo attribution is independent of genealogical confidence/);
});
test("installed app and 2D Tree load fresh crop revision",async()=>{
 const [main,tree,index,pwa,shell]=await Promise.all([
  read("atlas-v3.9.63.html"),read("atlas-2d-journey-preview.html"),
  read("index.html"),read("manifest.webmanifest"),read("atlas-four-doors-20261123.js")
 ]);
 const release=index.match(/iphone-refresh=([A-Za-z0-9-]+)/)?.[1];
 assert.ok(release);
 assert.equal(new URL(JSON.parse(pwa).start_url,"https://example.test").searchParams.get("iphone-refresh"),release);
 assert.ok(shell.includes('var release="'+release+'"'));
 assert.ok(main.includes("atlas-four-doors-20261123.js?v="+release));
 for(const page of [main,tree]){
  assert.match(page,/atlas-2d-portrait-index-20261123\.js\?v=20261124-portrait-contain-v1/);
  assert.match(page,/atlas-family-portrait-ui-20261123\.js\?v=20261124-portrait-contain-v1/);
  assert.ok(page.includes("atlas-canonical-family-data.js?v="+release));
 }
 assert.match(tree,/atlas-2d-map\.js\?v=20261124-reader-viewport-v1/);
 assert.ok(tree.indexOf("atlas-2d-portrait-index-20261123.js")<tree.indexOf("atlas-family-portrait-ui-20261123.js"));
 assert.ok(tree.indexOf("atlas-family-portrait-ui-20261123.js")<tree.indexOf("atlas-2d-map.js"));
});

test("primary and fallback portraits have immutable image hashes and are person-specific",async()=>{
 const {portrait}=await images();
 const alternatives=Object.entries(portrait).flatMap(([id,v])=>(v.alternatePortraits||[]).map(a=>({id,...a})));
 assert.equal(alternatives.length,5);
 assert.equal(portrait.marion_brenay.alternatePortraits[0].url.startsWith("https://"),true);
 assert.ok(alternatives.some(x=>x.id==="jonathan_henry"&&x.url.includes("sarah_children_1891")));
 assert.ok(alternatives.some(x=>x.id==="della_ray"&&x.url.includes("1947-original.jpg")));
 assert.ok(alternatives.some(x=>x.id==="marian_skinner"&&x.url.includes("50th-anniversary")));
 const files=[...Object.entries(portrait).map(([id,v])=>({id,...v})),...alternatives];
 for(const v of files){
   if(v.url.startsWith("http"))continue;
   assert.match(v.sourceBlobSha,/^[a-f0-9]{40}$/,v.id+" source hash");
   const bytes=await readFile(new URL(v.url,root));
   const sha=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
   assert.equal(sha,v.sourceBlobSha,v.id+" original file preserved");
 }
 const [primary,alternative]=[portrait.jonathan_henry,portrait.jonathan_henry.alternatePortraits[0]];
 assert.notEqual(primary.url,alternative.url);
 assert.match(alternative.identityEvidence,/left to right/);
});
