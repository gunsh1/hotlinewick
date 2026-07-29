/**
 * 物語の文章をすべてここに置く。
 *
 * 会話も幕間のカードも 1 ファイルにまとめてあるのは、
 * あとから言い回しだけを直せるようにするため。
 * レベルデータ側には id しか書かない。
 *
 * 書き方の方針：
 *   - 説明しない。起きたことだけを置く
 *   - ジョンは短く答える。長く喋るのは常に相手側
 *   - 語り（narrator）は情景と時間の経過だけを担い、心情は書かない
 *
 * 一度見た会話は自動で飛ばされる（DialogueRunner の seen）ので、
 * リトライの多いこのゲームでも長さが邪魔にならない。
 * 逆に言うと、長く書けるのはそのおかげなので、
 * 初見で意味が通る限りは削らない。
 *
 * 出典は hotline_wick2.txt（John Wick の粗筋）。
 */

import type { Dialogue } from './dialogue';

/** 話者の表示名 */
const N = {
  john: 'ジョン',
  helen: 'ヘレン',
  winston: 'ウィンストン',
  charon: 'シャロン',
  marcus: 'マーカス',
  viggo: 'ヴィゴ',
  iosef: 'ヨセフ',
  perkins: 'パーキンス',
  aurelio: 'アウレリオ',
  thug: '若い男',
  bouncer: '用心棒',
  guest: '客',
  vet: '獣医',
  daisy: 'デイジー',
  narrator: '',
} as const;

function line(who: keyof typeof N, text: string): Dialogue[number] {
  return { who: who === 'narrator' ? 'narrator' : who, name: N[who], text };
}

/** 幕間のテキストカード */
export const CARDS: Record<string, string[]> = {
  m1: [
    'ジョン・ウィックは、最愛の妻を失い',
    '失意のどん底にいた。',
    '',
    '葬儀の翌日。',
    '雨の中に立っていた男に、旧い友人が傘を差し出した。',
    'ジョンは何も言わなかった。',
    '',
    'そんな彼の元に、一件の荷物が届く。',
  ],
  m1_raid: [
    'その夜、三人は彼の家へ乗り込み',
    '暴行の限りを尽くした。',
    '',
    '男たちは車の鍵を奪い、',
    '床に血を残して出ていった。',
    '',
    'そして、犬が命を落とした。',
  ],
  m1_dig: [
    '妻と自分を繋ぐ唯一のものを失った男は、',
    'とある決心を固める。',
    '',
    '地下室の床の、この一角だけが新しい。',
    '五年前、自分の手でコンクリートを流した場所だった。',
    '',
    '闇の世界へと帰る決心だった。',
  ],
  m2: [
    '若者のうち一人の父親は、',
    'ロシアンマフィアのボス、ヴィゴだった。',
    '',
    'ヴィゴは息子に手を上げ、こう言った。',
    '「お前が盗んだのは車ではない。',
    '　あれは私が引退を認めた、ただ一人の男だ」',
    '',
    'ジョンからの復讐を恐れたヴィゴは、',
    '部下を総動員した。',
  ],
  m2_end: [
    '十二人が送り込まれ、十二人が運び出された。',
    '',
    'ヴィゴは二百万ドルの懸賞金を賭けた。',
    'この街の裏側にいる全員が、同じ紙を受け取った。',
    '',
    'それでも尚、ジョンは息子を諦めなかった。',
  ],
  m3: [
    'コンチネンタル・ホテル。',
    '',
    '裏社会の人間だけが泊まれる宿がある。',
    '支払いはドルではなく、金貨で行う。',
    '',
    '「絶対にホテル内では仕事をしない」',
    'その掟のもと、多くの裏社会の住民が出入りする。',
  ],
  m3_club: [
    'ヴィゴの息子ヨセフがいるのは',
    'レッド・サークルという地下の浴場だった。',
    '',
    '上の階では音楽が鳴り、人が踊っている。',
    '銃声は、そこまで届かない。',
  ],
  m4: [
    '一度ホテルへ戻ったジョンを、',
    'ライフルのスコープ越しに覗く男がいた。',
    '',
    'マーカス。ジョンの友人であり、',
    'ヴィゴから抹殺指令を受けた殺し屋。',
    '',
    'マーカスは引き金を引かなかった。',
    'そのまま、朝まで屋上に座っていた。',
  ],
  m5: [
    '教会の地下には、ヴィゴの個人資産が',
    'すべて蓄えられていた。',
    '',
    '現金、証書、写真。',
    'この街の半分を握るための、四十年ぶんの後ろ暗さ。',
  ],
  m5_end: [
    '資産を失ったヴィゴは、初めて声を荒らげた。',
    '',
    '怒り狂ったヴィゴはジョンを車で轢き、',
    'とうとう彼を捉えることに成功する。',
  ],
  m6: [
    'ヴィゴはジョンの始末を部下に任せ、',
    'その場を去った。',
    '',
    '縛られ、床に転がされ、',
    'スーツも銃もすべて奪われた。',
    '',
    'しかし、再びマーカスがジョンに手を貸す。',
  ],
  m7: [
    'ヴィゴが息子を殺され黙っているはずはなかった。',
    '',
    '彼はまず、ジョンに手を貸したマーカスを狙う。',
    '',
    '電話が鳴った。ジョンは出た。',
    '相手は何も言わず、そのまま切れた。',
  ],
  m7_end: [
    '雨は止まなかった。',
    '',
    '命辛々、動物病院へ。',
  ],
  ending: [
    '傷を縫い終えたジョンは、',
    '檻の並ぶ廊下をゆっくり歩いた。',
    '',
    'ジョンは一匹を引き取ると、',
    '自宅へと戻って行った。',
    '',
    '',
    'HOTLINE WICK',
  ],
};

/** 会話 */
export const DIALOGUES: Record<string, Dialogue> = {
  // ---------------------------------------------------------------- M1 あの夜
  m1a1_intro: [
    line('narrator', '妻が死んで、五日が過ぎた。'),
    line('narrator', '家の中のものは、どれも彼女が置いた場所のままだった。'),
    line('narrator', '玄関に荷物が届いている。差出人の欄に、見覚えのある字。'),
    line('helen', '……あなたが悲しみに向き合えるように。'),
    line('helen', 'ひとりにしないでおくから。'),
    line('helen', '愛してる、ジョン。'),
    line('narrator', '箱の中で、小さな犬が眠っていた。'),
  ],
  daisy: [
    line('narrator', 'デイジーが足元にまとわりついてくる。'),
    line('john', '……ああ。分かってる。'),
    line('john', '腹が減ったんだろう。'),
    line('narrator', '尾が床を叩く音だけが、この家で唯一の音だった。'),
  ],
  daisy_again: [
    line('narrator', 'デイジーはまだついてくる。'),
    line('john', 'そんなに見るな。'),
    line('john', '……行くぞ。'),
  ],
  m1a1_car: [
    line('narrator', '一九六九年式マスタング。'),
    line('narrator', '彼女が「うるさい車」と呼んで、それでも助手席に座った車だ。'),
    line('narrator', '直しても直しても、まだ足りない気がする。'),
    line('john', '……エンジンだけは、まだ生きてる。'),
  ],
  m1a1_photo: [
    line('narrator', '棚の写真。海辺で、彼女が笑っている。'),
    line('narrator', '撮ったのは自分だ。手ぶれしている。'),
    line('john', '……。'),
    line('narrator', 'ジョンは写真を伏せ、それからまた元に戻した。'),
  ],
  m1a1_kitchen: [
    line('narrator', '流しに皿が二枚。'),
    line('narrator', '一枚は五日前から洗われていない。'),
    line('john', '明日でいい。'),
  ],
  m1a1_gas: [
    line('narrator', 'ガソリンスタンド。給油の間、若い男が寄ってきた。'),
    line('thug', 'いい車だ。いくらで売る。'),
    line('john', '売らない。'),
    line('thug', '何でも値段はつくもんだぜ、爺さん。'),
    line('john', 'この車は違う。'),
    line('thug', 'そうかい。'),
    line('narrator', '男は仲間のところへ戻り、何かを言った。'),
    line('narrator', '笑い声が三つ、聞こえた。'),
  ],

  m1a2_raid: [
    line('narrator', '午前二時。玄関の錠が壊される音で目が覚めた。'),
    line('thug', 'よう。値段の話をしに来た。'),
    line('john', '……。'),
    line('thug', '断ったのはあんただ。'),
    line('thug', 'この街じゃ、断るのにも金がいる。'),
  ],
  m1a2_dog: [
    line('narrator', '床に押さえつけられた。'),
    line('narrator', '何度も踏まれた。'),
    line('thug', '行くぞ。鍵も貰っていく。'),
    line('narrator', '犬が吠えた。'),
    line('narrator', '一度だけ。'),
  ],
  m1a2_after: [
    line('narrator', '朝になった。'),
    line('narrator', '床に残っていたのは、車の消えた跡と、'),
    line('narrator', '乾いた血だけだった。'),
    line('narrator', 'ジョンは犬を毛布に包み、庭に運んだ。'),
    line('narrator', 'それから、地下室の扉を開けた。'),
  ],

  m1a3_intro: [
    line('narrator', '地下室。コンクリートの床の、この一角だけが新しい。'),
    line('john', '……五年ぶりだ。'),
    line('narrator', '壁にハンマーが立てかけてある。'),
    line('narrator', 'それも、五年前に自分で置いたものだった。'),
  ],
  m1a3_dig: [
    line('narrator', 'ハンマーを何度も振り下ろす。'),
    line('narrator', 'コンクリートが割れ、油紙に包まれたものが出てきた。'),
    line('narrator', '銃。金貨。そして、黒いスーツ。'),
    line('narrator', 'どれも、埋めた日のままだった。'),
    line('john', '戻る。'),
  ],
  m1a3_aurelio: [
    line('narrator', '整備工場。シャッターが半分だけ上がっている。'),
    line('aurelio', '……ジョン。何しに来た。'),
    line('john', '車を取り返す。'),
    line('aurelio', 'マスタングか。今朝、持ち込まれた。'),
    line('aurelio', '書類を偽装しろとさ。'),
    line('john', '誰だ。'),
    line('aurelio', 'ヨセフ・タラソフだ。ヴィゴの息子。'),
    line('aurelio', '……あんた、あの犬のこと聞いたよ。'),
    line('john', 'そうか。'),
    line('aurelio', '俺は殴った。息子だろうが関係ない。'),
    line('aurelio', 'ジョン。あんたが戻ると、この街の値段が変わる。'),
  ],

  // ---------------------------------------------------------------- M2 返り討ち
  m2a1_intro: [
    line('narrator', '電話が鳴った。'),
    line('viggo', 'ジョン。息子のことは謝る。'),
    line('viggo', '若い。何も分かっていない。'),
    line('john', '……。'),
    line('viggo', '金でも土地でも出す。何が要る。'),
    line('john', '……。'),
    line('viggo', '黙って切るな。ジョン。ジョン！'),
    line('narrator', '受話器を置いた。'),
    line('narrator', '玄関の外に、十二人の足音がある。'),
  ],
  m2a1_first: [
    line('narrator', '五年ぶりの一発だった。'),
    line('narrator', '手は、覚えていた。'),
  ],
  m2a2_intro: [
    line('narrator', '二階から音がする。'),
    line('narrator', '寝室のドアが、内側から閉められた。'),
  ],
  m2a2_bedroom: [
    line('narrator', '寝室。ベッドの片側だけが、まだ整えられている。'),
    line('john', '……ここではやりたくなかった。'),
  ],
  m2a3_garage: [
    line('narrator', 'ガレージ。空いた区画に、油の染みだけが残っている。'),
    line('john', '取り返す。'),
  ],
  m2a3_outro: [
    line('narrator', 'ヴィゴのもとへ、報告が入った。'),
    line('viggo', '十二人送った。全員だ。'),
    line('viggo', '……そうか。'),
    line('viggo', '二百万ドル出す。ジョン・ウィックの首に。'),
    line('viggo', 'この街の全員に伝えろ。'),
  ],

  // ---------------------------------------------------------------- M3 赤い円
  winston: [
    line('winston', 'ジョナサン。まさか君がここに現れるとは。'),
    line('john', '部屋を頼む。'),
    line('winston', '空いている。いつでも空けてある。'),
    line('winston', '……戻ったのか。'),
    line('john', '戻った。'),
    line('winston', '五年前、君は不可能と言われた仕事を一晩で終えた。'),
    line('winston', 'それと引き換えに、あの女性と生きることを許された。'),
    line('winston', '私はあの契約を、この目で見た。'),
    line('john', '契約は終わった。'),
    line('winston', '……ヨセフ・タラソフはレッド・サークルにいる。'),
    line('winston', '地下の浴場だ。上は客で埋まっている。'),
    line('winston', 'ひとつだけ言っておく。この館内では仕事をしない。'),
    line('winston', '例外はない。誰であっても。'),
  ],
  charon: [
    line('charon', 'おかえりなさいませ、ウィックさま。'),
    line('charon', 'お荷物はお預かりしております。'),
    line('charon', '金貨をお持ちでしたら、何なりと。'),
    line('charon', '仕立て屋も、医者も、この時間なら起きております。'),
  ],
  charon_again: [
    line('charon', 'ご入用のものがあれば、E を。'),
    line('charon', '……お怪我は、お早めに。'),
  ],
  winston_again: [
    line('winston', 'まだここにいるのか。'),
    line('winston', '掟は掟だ。館内では何もするな。'),
    line('winston', '扉を一歩出れば、この街は君を狙う。'),
  ],

  m3a2_intro: [
    line('narrator', 'レッド・サークル。入口に赤い光が回っている。'),
    line('narrator', '奥の扉の前に、ヨセフの用心棒が立っている。'),
    line('narrator', '殺してしまえば、居場所は永遠に分からない。'),
    line('narrator', '生かしたまま、聞き出すしかない。'),
  ],
  redcircle_bouncer: [
    line('john', 'ヨセフはどこだ。'),
    line('bouncer', '……し、知らねえ。'),
    line('john', 'もう一度聞く。'),
    line('bouncer', '知らねえって言ってんだろ！'),
    line('narrator', 'ジョンは銃口を下げ、男の膝に当てた。'),
    line('bouncer', '下だ！　浴場だ！　いつも下にいる！'),
    line('bouncer', '扉の鍵は俺が持ってる、持ってるから……！'),
    line('john', '賢明だ。'),
    line('narrator', '奥の扉が開いた。'),
  ],
  m3a2_guest: [
    line('guest', 'なあ、あんた、今の見た？'),
    line('guest', '……ちょっと、こっち来ないで。'),
    line('narrator', '客は壁際に張り付いたまま動かない。'),
  ],
  m3a3_intro: [
    line('narrator', '浴場。湯気で三歩先が見えない。'),
    line('narrator', '相手も同じだ。'),
    line('narrator', 'ここでは、先に音を出した方が負ける。'),
  ],
  m3a3_empty: [
    line('narrator', '湯船は空だった。'),
    line('narrator', '湯だけが、まだ温かい。'),
    line('john', '……逃げたか。'),
  ],
  m3a4_intro: [
    line('narrator', 'ダンスフロア。音が大きすぎる。'),
    line('narrator', '銃声は誰にも届かない。'),
    line('narrator', 'ここで撃っても、隣の部屋は気づかない。'),
    line('narrator', '踊っている人間も、まだ気づいていない。'),
  ],
  m3a4_panic: [
    line('narrator', '悲鳴が上がった。'),
    line('narrator', '客が一斉に出口へ走る。'),
    line('john', '……どけ。'),
  ],
  m3a5_intro: [
    line('narrator', 'VIP ルーム。奥のソファに、若い男が座っている。'),
    line('narrator', '手には携帯。画面は真っ暗だ。'),
  ],
  m3a5_iosef: [
    line('iosef', '来るなよ！　来るなって言ってんだろ！'),
    line('john', 'ヨセフ・タラソフ。'),
    line('iosef', 'あんた、たかが犬だろ！'),
    line('iosef', 'たかが……犬じゃないか！'),
    line('john', 'そうだ。'),
    line('john', 'たかが犬だ。'),
    line('narrator', 'ヨセフは人混みに紛れて消えた。'),
    line('narrator', '追えなかった。'),
  ],

  // ---------------------------------------------------------------- M4 掟
  winston_rules: [
    line('winston', '顔色が悪いな、ジョナサン。'),
    line('john', '休む。'),
    line('winston', 'ここでは安全だ。掟がある限りは。'),
    line('winston', '掟は二つしかない。'),
    line('winston', 'ひとつ、館内では仕事をしない。'),
    line('winston', 'ふたつ、必ず借りは返す。'),
    line('winston', '……だが、二百万ドルは大金だ。'),
    line('winston', '大金は、時々、掟より重くなる。'),
  ],
  m4a1_intro: [
    line('narrator', 'ロビーで銃を抜けば、それで終わりだ。'),
    line('narrator', '掟を破った者に、この街の居場所はない。'),
    line('narrator', '今この場では、引き金は引けない。'),
  ],
  m4a1_perkins_lobby: [
    line('perkins', 'ジョン・ウィック。'),
    line('perkins', '生きてるうちに会えるとは思わなかった。'),
    line('john', '……。'),
    line('perkins', '怖い顔しないで。ここでは何もできない。'),
    line('perkins', 'お互いにね。'),
  ],
  m4a2_perkins: [
    line('narrator', '客室。鍵は掛けたはずだった。'),
    line('perkins', 'ごめんなさいね、ジョン。'),
    line('perkins', '二百万は、掟より重かった。'),
    line('john', 'ここでやるのか。'),
    line('perkins', 'ここでしか勝てないもの。'),
  ],
  m4a2_marcus: [
    line('narrator', '窓ガラスが割れた。'),
    line('narrator', '外から一発。狙いは、こちらではない。'),
    line('john', '……マーカス。'),
    line('narrator', '向かいのビルの屋上に、灯りはない。'),
  ],
  m4a2_after: [
    line('narrator', '館内で銃が鳴った。'),
    line('narrator', '掟は、こちらから破ったわけではない。'),
    line('john', '……もう遅い。'),
  ],
  m4a3_intro: [
    line('narrator', '廊下。どの扉も開いている。'),
    line('narrator', '掟が破られた以上、この館の中も外と同じだ。'),
  ],
  m4a3_outro: [
    line('winston', '館内での殺しだ。分かっているな。'),
    line('john', '分かっている。'),
    line('winston', '……もっとも、破ったのは彼女の方だが。'),
    line('winston', 'テーブルの決定は、彼女に下る。'),
    line('winston', '始末はこちらでつける。行け。'),
    line('winston', 'それと、ジョナサン。'),
    line('winston', '君の部屋は、そのままにしておく。'),
  ],

  // ---------------------------------------------------------------- M5 教会
  marcus_lobby: [
    line('marcus', 'ジョン。'),
    line('john', 'さっきの弾は君か。'),
    line('marcus', 'さあな。'),
    line('marcus', '俺は仕事を受けた。断ってはいない。'),
    line('john', 'なら、なぜ撃たなかった。'),
    line('marcus', '……好きにさせてくれ。'),
    line('marcus', 'ヴィゴの金と書類は教会の地下だ。'),
    line('marcus', '神父も雇われている。祈りはついでだ。'),
    line('marcus', 'あれを失えば、あの男は何者でもなくなる。'),
    line('john', '燃やす。'),
    line('marcus', 'そうだろうな。'),
  ],
  m5a2_intro: [
    line('narrator', '教会。ステンドグラスから色が落ちてくる。'),
    line('narrator', '祈る者はもういない。'),
    line('narrator', '長椅子の間に、番をしている男たちが立っている。'),
  ],
  m5a2_priest: [
    line('narrator', '祭壇の裏に、金庫室へ降りる階段がある。'),
    line('narrator', '神に隠すつもりも無かったらしい。'),
  ],
  m5a3_burn: [
    line('narrator', '資産庫。壁一面の棚。'),
    line('narrator', '書類。現金。写真。四十年ぶんの後ろ暗さ。'),
    line('narrator', '写真の中には、まだ若いヴィゴがいた。'),
    line('john', '……全部だ。'),
    line('narrator', '火が回った。'),
  ],
  m5a3_viggo_call: [
    line('viggo', 'ジョン。何をした。'),
    line('john', '燃やした。'),
    line('viggo', '……何を燃やしたか分かっているのか。'),
    line('john', 'あんたが何者かを、だ。'),
  ],
  m5a4_caught: [
    line('narrator', '路上。ヘッドライトが正面から来た。'),
    line('narrator', '受け身は取れなかった。'),
    line('viggo', '知っているか、ジョン。'),
    line('viggo', 'お前を最初に見た時、私は思った。'),
    line('viggo', '「この男は、意志そのものだ」と。'),
    line('viggo', '……車に轢かれても、まだ立とうとする。'),
    line('viggo', 'なぜだ。妻はもういない。犬もいない。'),
    line('john', '……。'),
    line('viggo', '始末しておけ。'),
  ],

  // ---------------------------------------------------------------- M6 復讐
  m6a1_intro: [
    line('narrator', '脇腹が痛む。スーツも銃も奪われている。'),
    line('narrator', '倉庫。出口は分からない。'),
    line('narrator', '手首の縄だけは、車の中で解いておいた。'),
    line('john', '……素手で十分だ。'),
  ],
  m6a1_marcus: [
    line('narrator', '遠くで一発。'),
    line('narrator', '目の前の男が崩れ落ちた。'),
    line('narrator', '弾の来た方角に、窓はひとつしかない。'),
    line('john', '借りができた。'),
  ],
  m6a1_gun: [
    line('narrator', '床に落ちた銃を拾う。'),
    line('narrator', '重さが、手に戻ってきた。'),
  ],
  m6a2_iosef: [
    line('narrator', '奥の部屋。若い男が壁際まで下がっている。'),
    line('iosef', '来るなよ……来るなって言ってるだろ！'),
    line('iosef', '親父が守ってくれる！　俺は！'),
    line('iosef', '俺はヴィゴ・タラソフの息子だぞ！'),
    line('john', 'お前の親父はもう来ない。'),
    line('iosef', '……嘘だ。'),
    line('john', '車を返せとは言わない。'),
  ],
  m6a2_done: [
    line('narrator', '終わった。'),
    line('narrator', 'だが、何ひとつ戻ってはこなかった。'),
    line('narrator', '外に出ると、まだ夜だった。'),
  ],

  // ---------------------------------------------------------------- M7 決着
  m7a1_intro: [
    line('narrator', 'マーカスの家。灯りがついている。'),
    line('narrator', '玄関は開いたままだった。'),
    line('john', '……間に合え。'),
  ],
  m7a1_dead: [
    line('narrator', '間に合わなかった。'),
    line('narrator', 'マーカスは椅子に座ったままだった。'),
    line('narrator', '手には、まだ撃っていないライフル。'),
    line('john', '……すまない。'),
    line('john', '借りは返す。'),
  ],
  m7a1_phone: [
    line('narrator', 'テーブルの上で、携帯が鳴っている。'),
    line('narrator', 'ジョンは出た。'),
    line('viggo', 'マーカスは友人を選んだ。'),
    line('viggo', '悪い選択だ。'),
    line('john', 'どこにいる。'),
    line('viggo', '……水辺だ。雨に濡れて待っている。'),
  ],
  m7a2_intro: [
    line('narrator', '雨。ヴィゴは水辺にいる。'),
    line('narrator', '最後まで、部下を前に立たせて。'),
    line('narrator', '足元の水たまりが、赤くなり始めている。'),
  ],
  m7a3_viggo: [
    line('narrator', 'ヴィゴが車から降りてきた。'),
    line('narrator', '手にはナイフ一本。'),
    line('viggo', 'ジョン。'),
    line('viggo', 'お前と私は、同じ穴の底にいる。'),
    line('john', '違う。'),
    line('viggo', 'どこが違う。'),
    line('viggo', 'お前も私も、殺すことでしか話ができない。'),
    line('john', '俺には帰る家がある。'),
    line('viggo', '……そうか。'),
    line('viggo', 'なら、それも壊してやる。'),
  ],
  m7a3_stabbed: [
    line('narrator', '刃が脇腹に入った。'),
    line('narrator', 'それでも、手は止まらなかった。'),
  ],
  m7a3_end: [
    line('viggo', '……終わりか。'),
    line('john', 'ああ。'),
    line('viggo', 'ジョン。犬は……'),
    line('narrator', '最後まで、言い終わらなかった。'),
  ],
  m7a4_clinic: [
    line('narrator', '動物病院。無人の処置室。'),
    line('narrator', '棚からステープラーを取り、傷を留める。'),
    line('narrator', '数えたのは、七回。'),
    line('john', '……これでいい。'),
  ],
  m7a4_vet: [
    line('vet', '……もう、閉めるところだったんだけど。'),
    line('john', 'すまない。'),
    line('vet', '謝らなくていいわ。'),
    line('vet', '見なかったことにする。それが仕事だから。'),
    line('vet', '奥に、行き場のない子が何匹かいる。'),
  ],
  m7a4_dog: [
    line('narrator', '檻の中から、こちらを見ている一匹がいる。'),
    line('narrator', '尾は振っていない。ただ、見ている。'),
    line('john', '……行くか。'),
    line('narrator', 'ジョンは檻を開けた。'),
  ],
};

/** テストが「参照先が実在するか」を確かめるために使う */
export function dialogueIds(): string[] {
  return Object.keys(DIALOGUES);
}
