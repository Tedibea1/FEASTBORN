const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const source=file=>fs.readFileSync(path.join(root,file),'utf8');

test('placeholder integrity, game values unchanged, and dedicated locale storage',()=>{
  const context={window:{}};
  vm.runInNewContext(source('js/i18n-dictionary.js'),context);
  const d=context.window.FeastbornTranslations;
  assert.ok(Object.keys(d).length>1500);
  for(const [fr,en] of Object.entries(d)){
    const placeholders=text=>(text.match(/〚\d+〛/g)||[]).sort();
    assert.deepEqual(placeholders(en),placeholders(fr),fr);
    assert.ok(en.trim(),fr);
  }
  assert.equal(d['Épéiste'],'Swordswoman');
  assert.equal(d['Bagarreuse'],'Brawler');
  assert.equal(d['Partie sauvegardée.'],'Game saved.');
  const html=source('index.html');
  assert.ok(html.indexOf('js/i18n-dictionary.js')<html.indexOf('js/i18n.js'));
  assert.ok(html.indexOf('js/i18n.js')<html.indexOf('js/game.js'));
  assert.match(html,/<option value="Épéiste">/);
  assert.match(source('js/i18n.js'),/feastborn_ui_language_v1/);
  assert.match(source('js/game.js'),/feastborn_v1_world_/);
});
