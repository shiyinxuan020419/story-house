// Entries start on the first story spread where the object can be selected.
// After the target and page number, each pair is a word and a child-friendly explanation.
const entries = {
  boat: [
    ['boat',1,['木船','用木头做成、在水上行驶的船。','mù chuán'],
      ['wooden boat','A boat made of wood.'],['barque','Petit bateau pour se déplacer sur l’eau.'],
      ['barca','Embarcación pequeña para viajar por el agua.'],['舟','水の上を進む乗り物。','ふね']],
    ['guest',1,['楚人','古时候楚国的人。','chǔ rén'],
      ['man from Chu','A traveller from an ancient state called Chu.'],['homme du pays de Chu','Un voyageur venu de l’ancien pays de Chu.'],
      ['hombre del reino de Chu','Un viajero del antiguo reino de Chu.'],['楚の国の人','むかし、楚という国に住んでいた人。','そのくにのひと']],
    ['sword',2,['宝剑','故事里楚人很珍爱的那把剑。','bǎo jiàn'],
      ['sword','The man’s most treasured possession.'],['épée','L’objet précieux que le voyageur perd dans le fleuve.'],
      ['espada','El objeto que el viajero tanto quería y perdió en el río.'],['つるぎ','旅の人がとても大事にしていたもの。','つるぎ']],
    ['fish',2,['小鱼','生活在水里，摆动尾巴游泳的小动物。','xiǎo yú'],
      ['fish','An animal that swims with fins and a tail.'],['petit poisson','Animal qui nage grâce à ses nageoires et à sa queue.'],
      ['pececito','Animal que nada con sus aletas y su cola.'],['魚','ひれやしっぽを動かして水の中を泳ぐ生き物。','さかな']],
    ['mark',3,['刻痕','在东西的表面刻出来的印子。','kè hén'],
      ['mark','A little line cut into the side of the boat.'],['entaille','Petite coupure faite dans le bois.'],
      ['marca','Señal que el viajero hizo en la madera.'],['印','あとで場所がわかるようにつけた目じるし。','しるし']],
  ],
  jar: [
    ['guang',1,['司马光','故事里想出办法救朋友的孩子，姓司马，名光。','sī mǎ guāng'],
      ['Sima Guang','The boy who finds a way to save his friend.'],['Sima Guang','Le garçon qui trouve comment sauver son ami.'],
      ['Sima Guang','El niño que descubre cómo salvar a su amigo.'],['しばこう','友だちを助ける方法を思いついた男の子。','しばこう']],
    ['butterfly',1,['蝴蝶','有两对翅膀、常在花间飞舞的昆虫。','hú dié'],
      ['butterfly','An insect with two pairs of wings.'],['papillon','Insecte qui a deux paires d’ailes.'],
      ['mariposa','Insecto con dos pares de alas.'],['ちょうちょ','四まいのはねで花から花へ飛ぶ虫。','ちょうちょ']],
    ['kid',2,['小伙伴','和自己一起玩的小朋友。','xiǎo huǒ bàn'],
      ['friend','Someone you like to play with.'],['ami','Quelqu’un avec qui on aime jouer.'],
      ['amigo','Alguien con quien te gusta jugar.'],['友だち','いっしょに遊ぶ仲間。','ともだち']],
    ['jar',2,['水瓮','肚子圆圆的、用来盛水的大陶器。','shuǐ wèng'],
      ['jar','A big round pot for keeping water.'],['jarre','Grand pot en terre cuite qui peut contenir de l’eau.'],
      ['tinaja','Recipiente grande de barro para guardar agua.'],['かめ','水をためておく大きな入れ物。','かめ']],
    ['stone',4,['石头','从岩石上分出来的硬块。','shí tou'],
      ['stone','A hard piece of rock.'],['pierre','Morceau de roche dure.'],
      ['piedra','Trozo de roca dura.'],['石','岩から分かれたかたいかたまり。','いし']],
    ['water',5,['水花','水撞在东西上，飞溅出来的小水滴。','shuǐ huā'],
      ['splash','Drops that fly up when water hits something.'],['éclaboussures','Gouttes qui jaillissent quand l’eau heurte quelque chose.'],
      ['salpicaduras','Gotitas que saltan cuando el agua choca con algo.'],['水しぶき','水がぶつかって飛びちる小さなつぶ。','みずしぶき']],
  ],
  race: [
    ['rabbit',1,['兔子','耳朵长、后腿有力，能蹦得很远的小动物。','tù zi'],
      ['hare','A long-eared animal that runs very fast.'],['lièvre','Animal aux longues oreilles qui court très vite.'],
      ['liebre','Animal de orejas largas que corre muy rápido.'],['ウサギ','長い耳と強い後ろ足をもつ動物。','うさぎ']],
    ['turtle',1,['乌龟','背上有硬壳，走路慢悠悠的动物。','wū guī'],
      ['tortoise','A slow-moving land animal with a hard shell.'],['tortue','Animal qui porte une carapace sur le dos.'],
      ['tortuga','Animal que lleva un caparazón en el lomo.'],['カメ','せなかにかたいこうらがある動物。','かめ']],
    ['start',2,['起点','赛跑开始的地方。','qǐ diǎn'],
      ['start','Where a race begins.'],['départ','Endroit où la course commence.'],
      ['salida','Lugar donde empieza la carrera.'],['スタート','競走を始めるところ。','すたーと']],
    ['tree',3,['大树','树干粗、枝叶多，能给人遮阴的树。','dà shù'],
      ['big tree','A tall plant with a woody trunk and leafy branches.'],['grand arbre','Un arbre dont les branches donnent de l’ombre.'],
      ['árbol','Planta con un tronco y ramas que dan sombra.'],['大きな木','枝や葉を広げて、かげをつくる木。','おおきなき']],
    ['finish',5,['终点','赛跑结束的地方。','zhōng diǎn'],
      ['finish line','The line runners cross at the end of a race.'],['arrivée','Endroit où la course se termine.'],
      ['meta','Lugar donde termina la carrera.'],['ゴール','競走の最後にたどり着くところ。','ごーる']],
  ],
  crow: [
    ['crow',1,['乌鸦','一种羽毛乌黑、叫声响亮的鸟。','wū yā'],
      ['crow','A black bird with a loud call.'],['corbeau','Oiseau noir qui pousse un cri puissant.'],
      ['cuervo','Ave de plumas negras que grazna fuerte.'],['カラス','黒い羽をもち、大きな声で鳴く鳥。','からす']],
    ['sun',1,['太阳','白天给我们带来光和热的星星。','tài yáng'],
      ['sun','The star that gives us light and warmth.'],['soleil','Étoile qui nous donne de la lumière et de la chaleur.'],
      ['sol','Estrella que nos da luz y calor.'],['お日さま','光とあたたかさをとどけてくれる星。','おひさま']],
    ['bottle',2,['瓶子','口小肚子大，能装水的容器。','píng zi'],
      ['bottle','A container with a narrow opening for holding liquids.'],['bouteille','Récipient à goulot étroit pour garder un liquide.'],
      ['botella','Recipiente de boca estrecha para guardar líquidos.'],['びん','口がせまく、水などを入れるもの。','びん']],
    ['water',2,['水','装在瓶子里、乌鸦想喝的透明液体。','shuǐ'],
      ['water','The clear liquid the thirsty crow wants to drink.'],['eau','Liquide transparent que le corbeau veut boire.'],
      ['agua','Líquido transparente que el cuervo quiere beber.'],['水','のどがかわいたカラスが飲みたい、すきとおったもの。','みず']],
    ['beak',3,['鸟嘴','鸟用来啄食、叼东西的硬嘴，也叫喙。','niǎo zuǐ'],
      ['beak','The hard part of a bird’s mouth that can pick things up.'],['bec','Partie dure de la bouche d’un oiseau qui lui permet de saisir des objets.'],
      ['pico','Parte dura de la boca de un ave con la que puede agarrar cosas.'],['くちばし','鳥が食べ物をつまむ、かたい口。','くちばし']],
    ['stone',4,['小石子','一颗小小的石头。','xiǎo shí zi'],
      ['pebble','A little stone.'],['caillou','Petite pierre.'],
      ['piedrecita','Piedra pequeña.'],['小石','小さな石。','こいし']],
  ],
};

const languages = ['zh','en','fr','es','ja'];
export function makeVocab(storyId) {
  return (entries[storyId] ?? []).map(([target, page, ...translations]) => {
    const labels = Object.fromEntries(translations.map(([word, gloss, pronunciation = ''], index) => {
      const locale = languages[index];
      return [locale, { word, gloss, pronunciation, audio: 'speech:' + locale + ':' + word }];
    }));
    return { id: storyId + '-' + target, pageId: storyId + page, target, labels };
  });
}
