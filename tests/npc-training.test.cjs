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
  assert.equal(free.rank,'S');
  assert.equal(free.morphProgress,4503);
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

  // Déblocage S : progression exacte, bonus, images et maintien au rang maximal.
  for(const cls of Object.keys(CLASSES)){
    for(const route of MORPH_KEYS){
      const p=createCharacter('Test',cls,'Femme','free','power').player;
      for(const [rank,points,next] of [['E',100,'D'],['D',180,'C'],['C',260,'B'],['B',380,'A'],['A',520,'S']]){
        assert.equal(p.rank,rank);
        morphProgress(p,route,points-1,false);
        assert.equal(p.rank,rank);
        const before=p.power;
        morphProgress(p,route,1,false);
        assert.equal(p.rank,next);
        assert.ok(p.power>before);
      }
      assert.equal(p.morphProgress,0);
      for(const key of STAT_KEYS)assert.equal(morphBonusStats(p)[key],(MORPHS[route].bonuses[key]||0)*5);
      assert.equal(spriteAssetPaths(p).primary,'assets/characters/'+CLASS_SPRITE_DIRS[cls]+'/'+MORPH_SPRITE_DIRS[route]+'/S.png');
      assert.ok(morphSummaryHtml(p).includes('width:100%'));
      assert.ok(!morphSummaryHtml(p).includes('Infinity'));
      morphProgress(p,route,999,false);
      assert.equal(p.rank,'S');assert.equal(p.morphProgress,999);
      ensureMorph(p);assert.equal(p.rank,'S');
      assert.ok(qualifiedForDungeon([p,p,p],'S'));
      assert.ok(Number.isFinite(guildSuccessChance('S',[p,p,p])));
      const available=SHOP_ITEMS.filter(i=>i.rank==='S');
      assert.ok(available.length>0);
      assert.ok(available.every(i=>getRankIndex(i.rank)<=getRankIndex(p.rank)));
      const alternative=MORPH_KEYS.find(r=>r!==route);
      morphProgress(p,alternative,120,false);
      assert.equal(p.rank,'E');assert.equal(p.morph,null);
    }
  }
  // Un PNJ riche de rang S peut réellement acheter et porter des équipements S.
  const buyer=game.population.find(n=>npcGearStyle(n)==='optimiseur');
  assert.ok(buyer);
  buyer.rank='S';buyer.morph='muscle';buyer.gold=100000;
  buyer.inventory=[];buyer.equipment=emptyEquipment();recalcPower(buyer);
  for(let i=0;i<3;i++)assert.ok(npcBuyEquipment(buyer));
  assert.ok(SLOTS.every(slot=>ITEM_BY_ID[buyer.equipment[slot]]?.rank==='S'));
  const guildTeam=[buyer,buyer,buyer];
  g.gold=1000000;g.style='audacieuse';
  assert.equal(guildRankFor(g,guildTeam),'S');
  // Les points conservés au rang A passent au rang S dès le chargement.
  const old=game.player;
  old.rank='A';old.morph='obese';old.morphProgress=585;
  const oldNpc=game.population[0];
  oldNpc.rank='A';oldNpc.morph='muscle';oldNpc.morphProgress=520;
  const notYet=game.population[1];notYet.rank='A';notYet.morph='frail';notYet.morphProgress=519;
  game=JSON.parse(JSON.stringify(game));
  normalizeGame(game);
  assert.equal(game.player.rank,'S');assert.equal(game.player.morphProgress,65);
  assert.equal(game.population[0].rank,'S');assert.equal(game.population[0].morphProgress,0);
  assert.equal(game.population[1].rank,'A');assert.equal(game.population[1].morphProgress,519);
  normalizeGame(game);assert.equal(game.player.rank,'S');assert.equal(game.player.morphProgress,65);
  console.log('OK : rang S pour les 18 combinaisons classe/morphologie, progression, équipement, donjons, sauvegardes et réinitialisation.');
  console.log('OK : 50 PNJ, 6 ordres, 8 combinaisons, sauvegardes, rang S, guildes, blessures et réouverture.');
`;
vm.runInNewContext(source.slice(0,source.indexOf(boot))+checks+'\n})();', {
  assert, console, performance, document:{addEventListener(){},getElementById(){return {addEventListener(){}};}},
  window:{addEventListener(){}}
});
