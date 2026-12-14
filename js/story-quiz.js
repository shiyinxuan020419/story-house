// Each illustrated answer is an event in the story. Index 1 is the first
// spread after the cover. Reusing the event keeps the label and picture together.
const locales = ['zh', 'en', 'fr', 'es', 'ja'];
const cards = {
  boat: [
    ['乘木船过江', 'Crossing by boat', 'Traverser en barque', 'Cruzar en barca', '舟で川をわたる'],
    ['宝剑落水', 'The sword falls in', 'L’épée tombe à l’eau', 'La espada cae al agua', '剣が川に落ちる'],
    ['在船边刻记号', 'Marking the boat', 'Faire une marque sur la barque', 'Marcar la barca', '舟にしるしをつける'],
    ['船带着记号往前走', 'The mark moves with the boat', 'La marque avance avec la barque', 'La marca avanza con la barca', 'しるしが舟と進む'],
    ['在水里找剑', 'Searching in the water', 'Chercher dans l’eau', 'Buscar en el agua', '水の中をさがす'],
    ['回头望向远处', 'Looking back into the distance', 'Regarder au loin', 'Mirar a lo lejos', '遠くをふり返る'],
  ],
  jar: [
    ['追黄蝴蝶', 'Chasing a yellow butterfly', 'Courir après un papillon jaune', 'Seguir a una mariposa amarilla', '黄色いちょうを追う'],
    ['探头看大瓮', 'Peeking into the jar', 'Regarder dans la jarre', 'Asomarse a la tinaja', 'かめをのぞく'],
    ['小伙伴掉进瓮里', 'A child falls in', 'Un enfant tombe dans la jarre', 'Un niño cae en la tinaja', '友だちがかめに落ちる'],
    ['发现大石头', 'Spotting a big rock', 'Voir une grosse pierre', 'Ver una piedra grande', '大きな石を見つける'],
    ['瓮破了，水流出来', 'Water pours out of the jar', 'L’eau jaillit de la jarre', 'El agua sale de la tinaja', 'かめが割れて水が流れる'],
    ['扶出小伙伴', 'Helping the child out', 'Aider l’enfant à sortir', 'Ayudar al niño a salir', '友だちを助け出す'],
  ],
  race: [
    ['约好赛跑', 'Agreeing to race', 'Décider de faire la course', 'Decidir hacer una carrera', 'かけっこの約束'],
    ['兔子冲出去', 'The hare dashes off', 'Le lièvre s’élance', 'La liebre sale corriendo', 'ウサギが走り出す'],
    ['兔子在树下睡觉', 'The hare naps under a tree', 'Le lièvre dort sous un arbre', 'La liebre duerme bajo un árbol', 'ウサギが木の下で眠る'],
    ['乌龟悄悄爬过去', 'The tortoise slips past', 'La tortue passe sans bruit', 'La tortuga pasa en silencio', 'カメがそっと追いこす'],
    ['乌龟冲过红丝带', 'The tortoise crosses the line', 'La tortue franchit la ligne', 'La tortuga cruza la meta', 'カメがゴールする'],
    ['一起走回家', 'Walking home together', 'Rentrer ensemble', 'Volver a casa juntos', 'いっしょに帰る'],
  ],
  crow: [
    ['飞来飞去找水', 'Flying in search of water', 'Voler en quête d’eau', 'Volar en busca de agua', '飛んで水をさがす'],
    ['发现蓝瓶子', 'Finding a blue bottle', 'Trouver une bouteille bleue', 'Encontrar una botella azul', '青いびんを見つける'],
    ['伸长嘴，够不着', 'The beak can’t reach', 'Le bec est trop court', 'El pico no llega', 'くちばしが届かない'],
    ['发现地上的小石子', 'Spotting pebbles on the ground', 'Voir les cailloux par terre', 'Ver piedritas en el suelo', '地面の小石を見つける'],
    ['往瓶里放石子，水升高', 'Adding pebbles raises the water', 'Ajouter des cailloux fait monter l’eau', 'El agua sube al echar piedritas', '小石を入れると水が上がる'],
    ['咕咚咕咚喝水', 'Taking a long drink', 'Boire à grandes gorgées', 'Beber a grandes tragos', 'ごくごく水を飲む'],
  ],
};

// The first page number in each set is the answer. The quiz shuffles the
// three cards on every attempt, independently of the question sequence.
const questions = {
  boat: [
    [[1, 5, 6],
      ['故事一开始，楚人怎么过江？', 'How did the man cross the river at first?', 'Comment l’homme traverse-t-il la rivière au début ?', '¿Cómo cruzó el río el hombre al principio?', 'はじめ、男の人はどうやって川をわたった？'],
      ['他坐着木船过江，小鱼跟着游。', 'He rode in a wooden boat, with fish swimming alongside.', 'Il monte dans une barque en bois. Des poissons nagent à côté.', 'Iba en una barca de madera y los peces nadaban a su lado.', '木の舟に乗ったよ。小さな魚もついてきたね。']],
    [[2, 3, 5],
      ['船身一晃，什么事发出了“扑通”声？', 'What made a splash when the boat rocked?', 'Qu’est-ce qui fait « plouf » quand la barque penche ?', '¿Qué hizo «chap» cuando se movió la barca?', '舟がゆれたとき、何が「ぽちゃん」と音を立てた？'],
      ['宝剑滑进江里，溅起了水花。', 'The sword slipped into the river with a splash.', 'L’épée glisse dans l’eau en faisant des éclaboussures.', 'La espada cayó al río y salpicó agua.', '剣が川にすべり落ちて、水しぶきが上がったよ。']],
    [[3, 1, 5],
      ['楚人想记住落剑的位置，他做了什么？', 'How did he try to remember where the sword fell?', 'Comment essaie-t-il de retenir où son épée est tombée ?', '¿Cómo intentó recordar dónde cayó la espada?', '剣が落ちた場所を覚えておこうと、何をした？'],
      ['他在船边刻了一道记号。', 'He made a mark on the side of the boat.', 'Il fait une marque sur le bord de la barque.', 'Hizo una marca en el borde de la barca.', '舟のふちにしるしをつけたよ。']],
    [[4, 2, 6],
      ['船开走时，记号怎么样了？', 'What happened to the mark as the boat sailed on?', 'Que devient la marque quand la barque avance ?', '¿Qué pasó con la marca al avanzar la barca?', '舟が進むと、しるしはどうなった？'],
      ['记号跟着船走了，剑却留在江底。', 'The mark moved with the boat. The sword stayed on the riverbed.', 'La marque avance avec la barque. L’épée reste au fond de l’eau.', 'La marca se movió con la barca. La espada se quedó en el fondo.', 'しるしは舟といっしょに進んだけど、剣は川の底に残ったよ。']],
    [[5, 1, 3],
      ['一靠岸，楚人就做了什么？', 'What did the man do as soon as the boat reached the bank?', 'Que fait l’homme dès que la barque arrive à la rive ?', '¿Qué hizo el hombre al llegar a la orilla?', '岸に着くと、男の人はすぐに何をした？'],
      ['他从记号旁下水，可这里已经不是落剑的地方了。', 'He searched below the mark, far from where the sword fell.', 'Il cherche sous la marque, loin de l’endroit où l’épée est tombée.', 'Buscó bajo la marca, lejos de donde había caído la espada.', 'しるしの下をさがしたけど、剣が落ちた場所はもう遠くだったね。']],
  ],
  jar: [
    [[1, 2, 4],
      ['孩子们一开始在院子里玩什么？', 'What were the children doing in the yard at first?', 'À quoi jouent les enfants dans la cour au début ?', '¿A qué jugaban los niños en el patio al principio?', 'はじめ、子どもたちは庭で何をして遊んでいた？'],
      ['一只黄蝴蝶飞来了，大家追着它跑。', 'They ran after a yellow butterfly.', 'Ils courent après un papillon jaune.', 'Corrían detrás de una mariposa amarilla.', 'みんなで黄色いちょうを追いかけていたよ。']],
    [[2, 1, 6],
      ['爬上石头后，小伙伴做了什么？', 'What did the child do after climbing onto a rock?', 'Que fait l’enfant après avoir grimpé sur une pierre ?', '¿Qué hizo el niño tras subir a una piedra?', '石にのぼった友だちは、何をした？'],
      ['小伙伴探头看大瓮，瓮里装满了水。', 'The child peeked into a jar full of water.', 'L’enfant regarde dans une jarre pleine d’eau.', 'Se asomó a una tinaja llena de agua.', '水がいっぱい入った大きなかめをのぞいたよ。']],
    [[3, 4, 5],
      ['哪一幕让大家着急起来？', 'What made the children so worried?', 'Pourquoi les enfants ont-ils si peur ?', '¿Qué preocupó tanto a los niños?', 'みんながあわてたのは、何が起きたから？'],
      ['小伙伴脚下一滑，掉进了又高又深的瓮里。', 'Their friend slipped and fell into the deep jar.', 'Leur ami glisse et tombe dans la jarre profonde.', 'Su amigo resbaló y cayó en la honda tinaja.', '友だちが足をすべらせて、深いかめに落ちたんだ。']],
    [[4, 1, 2],
      ['伸手够不着小伙伴，司马光低头看到了什么？', 'What did Sima Guang spot at his feet?', 'Que voit Sima Guang à ses pieds ?', '¿Qué vio Sima Guang a sus pies?', '司馬光が足もとに見つけたものは？'],
      ['司马光低头一看，脚边有一块大石头。', 'He looked down and saw a big rock.', 'Il baisse les yeux et voit une grosse pierre.', 'Miró hacia abajo y vio una piedra grande.', '足もとに大きな石があったよ。']],
    [[5, 2, 3],
      ['什么变化让小伙伴能喘气了？', 'What changed so the child could breathe again?', 'Que se passe-t-il pour que l’enfant puisse respirer ?', '¿Qué pasó para que el niño pudiera respirar de nuevo?', 'どうして友だちはまた息ができたの？'],
      ['瓮破了个洞，水流出去，水面降下来了。', 'Water poured through a hole in the jar and the water level fell.', 'L’eau sort par un trou dans la jarre et le niveau baisse.', 'El agua salió por un agujero de la tinaja y bajó el nivel.', 'かめに穴があいて、水がどんどん流れ出したからだよ。']],
  ],
  race: [
    [[2, 4, 5],
      ['起点的小旗一挥，谁先冲了出去？', 'Who dashed ahead when the flag waved?', 'Qui s’élance en tête au signal du départ ?', '¿Quién salió primero al ondear la bandera?', '旗がふられると、先に飛び出したのはだれ？'],
      ['兔子嗖地蹿出去，跑过了花丛。', 'The hare raced past the flowers in a flash.', 'Le lièvre file à toute vitesse devant les fleurs.', 'La liebre pasó como un rayo junto a las flores.', 'ウサギがぴょんと飛び出して、花畑を走りぬけたよ。']],
    [[3, 1, 6],
      ['看不见后面的乌龟时，兔子做了什么？', 'What did the hare do when the tortoise was out of sight?', 'Que fait le lièvre quand il ne voit plus la tortue ?', '¿Qué hizo la liebre al perder de vista a la tortuga?', 'うしろのカメが見えなくなると、ウサギは何をした？'],
      ['兔子以为还早，就在大树下睡着了。', 'The hare thought there was plenty of time and fell asleep under a tree.', 'Le lièvre pense avoir le temps et s’endort sous un arbre.', 'La liebre pensó que le sobraba tiempo y se durmió bajo un árbol.', 'まだ時間があると思って、木の下で眠ったよ。']],
    [[4, 1, 6],
      ['听到呼噜声，乌龟怎么做？', 'What did the tortoise do on hearing the snores?', 'Que fait la tortue en entendant les ronflements ?', '¿Qué hizo la tortuga al oír los ronquidos?', 'いびきが聞こえたとき、カメはどうした？'],
      ['乌龟没有停，一步一步，轻轻地爬了过去。', 'The tortoise kept going and quietly passed the hare.', 'La tortue avance sans s’arrêter et dépasse le lièvre sans bruit.', 'La tortuga siguió adelante y pasó en silencio junto a la liebre.', 'カメは止まらず、一歩ずつそっと追いこしたよ。']],
    [[5, 2, 3],
      ['哪一幕告诉我们谁赢了？', 'Which picture shows who won?', 'Quelle image montre qui a gagné ?', '¿Qué imagen muestra quién ganó?', 'どの絵を見ると、だれが勝ったかわかる？'],
      ['乌龟先到了终点，红丝带飘在它背上。', 'The tortoise finished first, with the red ribbon on its back.', 'La tortue arrive la première, le ruban rouge sur le dos.', 'La tortuga llegó primero, con la cinta roja sobre el caparazón.', 'カメが先にゴールして、背中に赤いリボンがなびいたよ。']],
    [[6, 3, 2],
      ['比赛结束，乌龟邀请兔子做什么？', 'What did the tortoise suggest after the race?', 'Que propose la tortue après la course ?', '¿Qué propuso la tortuga después de la carrera?', 'かけっこのあと、カメはウサギをどうさそった？'],
      ['乌龟伸出小手，请兔子一起走回家。', 'The tortoise held out a hand and suggested walking home together.', 'La tortue tend la main au lièvre et lui propose de rentrer ensemble.', 'La tortuga le tendió la mano a la liebre para volver juntas a casa.', 'カメは手をさし出して、いっしょに帰ろうとさそったよ。']],
  ],
  crow: [
    [[1, 4, 6],
      ['太阳火辣辣的，乌鸦起初在忙什么？', 'What was the crow doing at first in the hot sun?', 'Que fait le corbeau au début sous le soleil brûlant ?', '¿Qué hacía el cuervo al principio bajo el sol ardiente?', '暑い日ざしの中、はじめにカラスは何をしていた？'],
      ['它飞过山坡和田野，到处找水喝。', 'She flew over hills and fields looking for water.', 'Il survole les collines et les champs à la recherche d’eau.', 'Volaba sobre colinas y campos buscando agua.', '丘や野原の上を飛んで、水をさがしていたよ。']],
    [[2, 5, 6],
      ['树底下一闪一闪的是什么？', 'What caught the crow’s eye under the tree?', 'Qu’est-ce qui brille sous l’arbre ?', '¿Qué brillaba bajo el árbol?', '木の下できらきら光っていたのは何？'],
      ['一个蓝瓶子闪着光，里面有水！', 'It was a shiny blue bottle with water inside!', 'C’est une bouteille bleue avec de l’eau dedans !', '¡Era una botella azul con agua dentro!', '水の入った青いびんが光っていたよ。']],
    [[3, 5, 6],
      ['刚发现瓶子时，乌鸦遇到了什么困难？', 'What was the problem when the crow first tried to drink?', 'Pourquoi le corbeau n’arrive-t-il pas à boire au début ?', '¿Qué problema tuvo el cuervo al intentar beber?', 'はじめに飲もうとしたとき、何に困った？'],
      ['瓶口窄，水又低，乌鸦的嘴够不着水。', 'The neck was narrow and the water was too low for the crow to reach.', 'Le goulot est étroit et le bec n’atteint pas l’eau, trop basse.', 'El cuello era estrecho y el pico no llegaba al agua, que estaba muy baja.', 'びんの口がせまく、水が低くて、くちばしが届かなかったんだ。']],
    [[4, 1, 3],
      ['乌鸦低下头，在地上发现了什么？', 'What did the crow spot on the ground?', 'Que voit le corbeau par terre ?', '¿Qué vio el cuervo en el suelo?', 'カラスは下を向いて、地面に何を見つけた？'],
      ['乌鸦叼起一颗小石子，放进了瓶子。', 'She picked up a pebble and dropped it into the bottle.', 'Il prend un caillou dans son bec et le lâche dans la bouteille.', 'Tomó una piedrita con el pico y la dejó caer en la botella.', 'くちばしで小石を一つ拾って、びんに入れたよ。']],
    [[5, 2, 3],
      ['为什么乌鸦后来能喝到水了？', 'Why could the crow finally reach the water?', 'Pourquoi le corbeau peut-il enfin boire ?', '¿Por qué pudo beber el cuervo al fin?', 'どうしてカラスは水を飲めるようになったの？'],
      ['小石子占了地方，水就一点一点升到了瓶口。', 'The pebbles took up space and pushed the water up to the top.', 'Les cailloux prennent de la place et font monter l’eau jusqu’au goulot.', 'Las piedritas ocuparon espacio e hicieron subir el agua hasta la boca de la botella.', '小石を入れたぶんだけ、水がびんの口まで上がったよ。']],
  ],
};

const localized = values => Object.fromEntries(locales.map((locale, index) => [locale, values[index]]));
const speech = values => Object.fromEntries(locales.map((locale, index) => [locale, `speech:${locale}:${values[index]}`]));

export function makeQuiz(storyId) {
  return questions[storyId].map(([pages, prompt, feedback], index) => {
    const options = pages.map(page => ({
      id: `${storyId}${page}`,
      image: `immersive/materials/${storyId}${page}.webp`,
      label: localized(cards[storyId][page - 1]),
    }));
    return {
      id: `${storyId}-quiz-${index + 1}`,
      prompt: localized(prompt), audio: speech(prompt),
      options, answer: options[0].id,
      feedback: localized(feedback), feedbackAudio: speech(feedback),
    };
  });
}

