/* Locale is a presentation preference; canonical game values and save records
 * remain French/internal exactly as before. Dynamic source text is translated
 * after rendering, never in the simulation's state or saved event history. */
(() => {
  'use strict';
  const KEY = 'feastborn_ui_language_v1';
  const dictionary = window.FeastbornTranslations || {};
  const norm = s => String(s).replace(/\s+/gu, ' ').trim();
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const marker = /〚(\d+)〛/g;
  const exact = new Map(), templates = [];
  for (const [source, target] of Object.entries(dictionary)) {
    if (!source.includes('〚')) { exact.set(norm(source), target); continue; }
    const ids = [], patternParts = [];
    let last = 0;
    for (const m of source.matchAll(marker)) {
      patternParts.push(esc(source.slice(last, m.index)));
      ids.push(m[1]);
      patternParts.push('(.*?)');
      last = m.index + m[0].length;
    }
    patternParts.push(esc(source.slice(last)));
    const literal = source.replace(marker, '');
    if (!/[A-Za-zÀ-ÿ]/.test(literal)) continue;
    templates.push({regex:new RegExp('^'+patternParts.join('')+'$','u'), ids, target,
      specificity:literal.length, starts:source.startsWith('〚')?'':source[0]});
  }
  templates.sort((a,b)=>b.specificity-a.specificity);
  // Names in placeholders are not localized. They are game data, not UI copy.
  let protectedNames = new Set();
  const addProtectedNames = names => { let added=false;for(const n of names||[])if(typeof n==='string'&&n.trim()&&!protectedNames.has(norm(n))){protectedNames.add(norm(n));added=true;}if(added)cache.clear(); };
  function setProtectedNames(names) { protectedNames=new Set();addProtectedNames(names);cache.clear(); }
  const cache = new Map();
  function english(raw, depth=0, capture=false) {
    const source=norm(raw);
    if(!source || depth>3 || (capture && protectedNames.has(source)))return raw;
    if(exact.has(source))return exact.get(source);
    if(!/[A-Za-zÀ-ÿ]/.test(source)||source.length>5000)return raw;
    if(depth===0&&cache.has(source))return cache.get(source);
    let result=null;
    for(const entry of templates){
      if(entry.starts&&entry.starts!==source[0])continue;
      const match=entry.regex.exec(source);if(!match)continue;
      const values={};
      let consistent=true;
      for(let j=0;j<entry.ids.length;j++){let id=entry.ids[j],v=match[j+1];if(id in values&&values[id]!==v){consistent=false;break;}values[id]=v;}
      if(!consistent)continue;
      result=entry.target.replace(marker,(_m,id)=>english(values[id]??'',depth+1,true));break;
    }
    // Standalone decorative icons precede dynamically constructed labels.
    if(result===null){
      const decorated=source.match(/^([^\p{L}\p{N}]+) (.+)$/u);
      if(decorated){const translated=english(decorated[2],depth+1,true);if(translated!==decorated[2])result=decorated[1]+' '+translated;}
    }
    // Compound UI labels are often assembled from separate phrases.
    if(result===null){
      const colon=source.match(/^(.+?)\s*:\s+(.+)$/u);
      if(colon){const a=english(colon[1],depth+1,true),b=english(colon[2],depth+1,true);
        if(a!==colon[1]||b!==colon[2])result=a+': '+b;}
    }
    if(result===null){
      const parts=source.split(/( [·•|] | — | ; )/u);
      if(parts.length>1){
        const joined=parts.map((p,i)=>i%2?p:english(p,depth+1,true)).join('');
        if(joined!==source)result=joined;
      }
    }
    // Some generated counters are built by concatenation rather than templates.
    if(result===null){
      let m=source.match(/^([+−-]?[\d\s.,]+)\s+(or|OR|pièces d’or|points d’or)$/u);
      if(m)result=m[1]+' '+(m[2]==='OR'?'GOLD':'gold');
      else if((m=source.match(/^([\d.,]+)\s+(seconde|secondes|jour|jours|heure|heures)$/u))){
        const unit={seconde:'second',secondes:'seconds',jour:'day',jours:'days',heure:'hour',heures:'hours'}[m[2]];
        result=m[1]+' '+unit;
      }
    }
    if(result===null)result=raw;
    if(depth===0){if(cache.size>5000)cache.clear();cache.set(source,result);}
    return result;
  }
  let preference=null;
  try {const saved=localStorage.getItem(KEY);if(saved==='fr'||saved==='en')preference=saved;}catch(_){}
  let locale=preference||'fr';
  const attrs=['title','aria-label','alt','placeholder'];
  const skipSelector='[data-i18n-static],script,style,textarea,code,pre,canvas,#cvName,#sideName,#npcProfileName,#publicGuildName,#guildDetailTitle,.save-card h3,.save-character-name';
  const originals=new WeakMap(), attrOriginals=new WeakMap();
  function preserveWhitespace(raw,t) {
    if(t===raw||norm(raw)===t)return raw;
    return (raw.match(/^\s*/u)||[''])[0]+t+(raw.match(/\s*$/u)||[''])[0];
  }
  function textNode(node) {
    if(!node.parentElement||node.parentElement.closest(skipSelector))return;
    const value=node.nodeValue||'', prev=originals.get(node);
    const raw=prev&&value===prev.rendered?prev.raw:value;
    // Keep an implicit <option> value canonical if any older markup did not specify one.
    if(node.parentElement.tagName==='OPTION'&&!node.parentElement.hasAttribute('value'))node.parentElement.setAttribute('value',raw);
    const protectedDisplay=protectedNames.has(norm(raw))&&node.parentElement.closest('strong,[id$=Name],.ranking-identity,.world-ranking-entry,.team-member');
    const translated=locale==='en'&&!protectedDisplay?preserveWhitespace(raw,english(norm(raw))):raw;
    if(translated!==value)node.nodeValue=translated;
    if(raw!==translated)originals.set(node,{raw,rendered:translated});else originals.delete(node);
  }
  function attributes(el) {
    if(el.closest(skipSelector))return;
    let entry=attrOriginals.get(el);
    if(!entry)entry=new Map();
    for(const name of attrs){
      const value=el.getAttribute(name);
      if(value===null){entry.delete(name);continue;}
      const prev=entry.get(name),raw=prev&&value===prev.rendered?prev.raw:value;
      const translated=locale==='en'?english(raw):raw;
      if(translated!==value)el.setAttribute(name,translated);
      if(raw!==translated)entry.set(name,{raw,rendered:translated});else entry.delete(name);
    }
    if(entry.size)attrOriginals.set(el,entry);else attrOriginals.delete(el);
  }
  function visit(node){
    if(node.nodeType===3){textNode(node);return;}
    if(node.nodeType!==1&&node.nodeType!==9&&node.nodeType!==11)return;
    if(node.nodeType===1){if(node.closest(skipSelector))return;attributes(node);}
    for(const child of node.childNodes)visit(child);
  }
  function refreshProtectedNames(){
    const nodes=[...document.querySelectorAll('.save-card h3,.save-character-name')];
    if(!document.getElementById('app')?.hidden)nodes.push(...document.querySelectorAll('#cvName,#sideName,#publicGuildName,#guildDetailTitle'));
    addProtectedNames(nodes.map(n=>n.textContent));
  }
  let watcher;
  function watch(){watcher?.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs});}
  function changed(records){
    watcher.disconnect();
    try {
      refreshProtectedNames();
      for(const r of records){
        if(r.type==='characterData')textNode(r.target);
        else if(r.type==='attributes')attributes(r.target);
        else for(const n of r.addedNodes)if(n.isConnected)visit(n);
      }
    } finally {watch();}
  }
  function syncControls() {
    document.documentElement.lang=locale;
    document.querySelectorAll('[data-feast-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.feastLang===locale)));
  }
  function setLocale(next){
    if(next!=='fr'&&next!=='en')return;
    if(watcher){
      // Process queued French mutations before changing language.
      const pending=watcher.takeRecords();if(pending.length)changed(pending);
      watcher.disconnect();
    }
    locale=next;preference=next;
    try{localStorage.setItem(KEY,next);}catch(_){}
    try{refreshProtectedNames();visit(document.body);syncControls();}
    finally{watch();}
    const gate=document.getElementById('feastLanguageGate');if(gate)gate.hidden=true;
    document.dispatchEvent(new CustomEvent('feastborn:language',{detail:{locale}}));
  }
  window.FeastbornI18n=Object.freeze({
    language:()=>locale,translate:raw=>locale==='en'?english(raw):raw,
    setLanguage:setLocale,setProtectedNames,addProtectedNames
  });
  const nativeConfirm=window.confirm.bind(window);
  window.confirm=message=>nativeConfirm(locale==='en'?english(message):message);
  // The simulation's paused-action capture guard is intentionally unchanged.
  // Intercept only our own presentation buttons at document capture, before
  // the app's guard, so the preference remains editable while paused.
  document.addEventListener('click',event=>{
    const button=event.target.closest?.('[data-feast-lang]');if(!button)return;
    event.preventDefault();event.stopImmediatePropagation();setLocale(button.dataset.feastLang);
  },true);
  watcher=new MutationObserver(changed);
  refreshProtectedNames();visit(document.body);syncControls();watch();
  const gate=document.getElementById('feastLanguageGate');if(gate)gate.hidden=!!preference;
})();
