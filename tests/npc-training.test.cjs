const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/game.js'), 'utf8');
// Charge le moteur réel dans un contexte sans navigateur ni stockage.
const boot = "  $('gameMode').addEventListener('change',updateModeDescription);";
assert.ok(source.includes(boot), 'Point de démarrage du moteur introuvable');
const checks = `
  game=createCharacter('Test','Bagarreuse','Femme','free','power');
  game.guilds=initialGuilds(game.population);game.guildNews=[];
  const setOpen=(keys)=>{for(const key of Object.keys(TRAINING_ACTIVITIES))game.establishments[key]={owned:true,open:keys.includes(key)};};
  const permutations=new Set();
  for(const n of game.population){
    const first=npcMorphPreference(n);
    const order=npcMorphPreferences(n);
    assert.equal(order[0],first);
    assert.equal(order.length,3);
    assert.equal(new Set(order).size,3);
    permutations.add(order.join(','));
    const restored=JSON.parse(JSON.stringify(n));
    ensureNpcLife(restored,game.worldMinutes);
    assert.equal(npcMorphPreferences(restored).join(','),order.join(','));
    const guild=findGuildByMember(n.id);
    for(let mask=0;mask<8;mask++){
      const open=Object.keys(TRAINING_ACTIVITIES).filter((_,i)=>mask&(1<<i));
      setOpen(open);
      const expected=order.map(r=>MORPH_ACTIVITIES[r]).find(k=>open.includes(k))||null;
      assert.equal(availableNpcTrainingKey(n),expected);
      if(guild){
        const directive=MORPH_ACTIVITIES[guildMorphPreference(guild)];
        assert.equal(availableNpcTrainingKey(n,guild),open.includes(directive)?directive:expected);
      }
    }
  }
  assert.equal(permutations.size,6,'Les six ordres doivent exister');
  // Ancienne sauvegarde : conserver le premier choix et générer un repli stable.
  const legacy={id:'legacy',morphPreference:'frail'};
  assert.equal(npcMorphPreferences(legacy)[0],'frail');
  const malformed={id:'bad',morphPreference:'muscle',morphPreferences:['bogus','obese','obese']};
  assert.equal(npcMorphPreferences(malformed).join(','),'muscle,obese,frail');
  const free=game.population.find(n=>!findGuildByMember(n.id));
  free.morphPreference='frail';free.morphPreferences=['frail','muscle','obese'];
  free.gold=10000;free.hunger=100;free.rank='A';free.morph='frail';free.morphProgress=5000;
  setOpen(['study']);
  assert.ok(npcBeginTraining(free,true));
  assert.equal(free.npcTraining.key,'study');
  game.worldMinutes=free.npcTraining.endsAt;
  assert.ok(npcFinishTraining(free));
  assert.equal(free.rank,'A');
  assert.equal(free.morphProgress,5023);
  assert.equal(npcFinishTraining(free),false);
  setOpen(['gym','buffet']);
  assert.ok(npcBeginTraining(free,true));assert.equal(free.npcTraining.key,'gym');
  setOpen(['buffet']); // Une fermeture ne supprime pas la séance entamée.
  game.worldMinutes=free.npcTraining.endsAt;
  assert.ok(npcFinishTraining(free));assert.ok(free.morphReset>0);
  assert.ok(npcBeginTraining(free,true));assert.equal(free.npcTraining.key,'buffet');
  game.worldMinutes=free.npcTraining.endsAt;assert.ok(npcFinishTraining(free));
  setOpen([]);assert.equal(npcBeginTraining(free,true),false);
  setOpen(['study','gym','buffet']);assert.equal(availableNpcTrainingKey(free),'study');
  // Deux membres de la même guilde choisissent des replis différents.
  const g=game.guilds.find(g=>guildMorphPreference(g)==='frail');
  g.gold=100000;
  const members=g.memberIds.map(npcById);
  members.forEach((n,i)=>{
    n.hunger=100;n.rank='A';n.morph='frail';n.injuryRemainingMs=0;n.npcTraining=null;
    n.morphPreference='frail';n.morphPreferences=i===1?['frail','obese','muscle']:['frail','muscle','obese'];
  });
  setOpen(['gym','buffet']);g.trainingCursor=0;
  assert.ok(guildFundTraining(g));assert.equal(members[0].npcTraining.key,'gym');
  assert.ok(guildFundTraining(g));assert.equal(members[1].npcTraining.key,'buffet');
  assert.equal(npcDesiredFood(members[0],false)[0],'chicken');
  assert.equal(npcDesiredFood(members[1],false)[0],'boar');
  setOpen(['buffet']);
  assert.ok(guildFundTraining(g));assert.equal(members[2].npcTraining.key,'buffet');
  setOpen([]);
  members.forEach(n=>n.npcTraining=null);
  assert.equal(guildFundTraining(g),false);
  setOpen(['study','gym','buffet']);
  assert.equal(availableNpcTrainingKey(members[1],g),'study');
  members[0].injuryRemainingMs=10000;g.trainingCursor=0;
  assert.ok(guildFundTraining(g));
  assert.equal(members[0].npcTraining,null);
  assert.equal(members[1].npcTraining.key,'study');
  console.log('OK : 50 PNJ, 6 ordres, 8 combinaisons, sauvegardes, rang A, guildes, blessures et réouverture.');
`;
vm.runInNewContext(source.slice(0,source.indexOf(boot))+checks+'\n})();', {
  assert, console, performance, document:{addEventListener(){},getElementById(){return {addEventListener(){}};}},
  window:{addEventListener(){}}
});
