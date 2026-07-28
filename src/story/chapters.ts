/**
 * 物語の文章をすべてここに置く。
 *
 * 会話も幕間のカードも 1 ファイルにまとめてあるのは、
 * あとから言い回しだけを直せるようにするため。
 * レベルデータ側には id しか書かない。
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
    'そんな彼の元に、一件の荷物が届く。',
  ],
  m1_raid: [
    'その夜、三人は彼の家へ乗り込み',
    '暴行の限りを尽くした。',
    '',
    'そして、犬が命を落とした。',
  ],
  m1_dig: [
    '妻と自分を繋ぐ唯一のものを失った男は、',
    'とある決心を固める。',
    '',
    '闇の世界へと帰る決心だった。',
  ],
  m2: [
    '若者のうち一人の父親は、',
    'ロシアンマフィアのボス、ヴィゴだった。',
    '',
    'ジョンからの復讐を恐れたヴィゴは、',
    '部下を総動員した。',
  ],
  m2_end: [
    'ヴィゴは二百万ドルの懸賞金を賭けた。',
    '',
    'それでも尚、ジョンは息子を諦めなかった。',
  ],
  m3: [
    'コンチネンタル・ホテル。',
    '',
    '「絶対にホテル内では仕事をしない」',
    'その掟のもと、多くの裏社会の住民が出入りする。',
  ],
  m3_club: [
    'ヴィゴの息子ヨセフがいるのは',
    'レッド・サークルという地下の浴場だった。',
  ],
  m4: [
    '一度ホテルへ戻ったジョンを、',
    'ライフルのスコープ越しに覗く男がいた。',
    '',
    'マーカス。ジョンの友人であり、',
    'ヴィゴから抹殺指令を受けた殺し屋。',
  ],
  m5: [
    '教会の地下には、ヴィゴの個人資産が',
    'すべて蓄えられていた。',
  ],
  m5_end: [
    '怒り狂ったヴィゴはジョンを車で轢き、',
    'とうとう彼を捉えることに成功する。',
  ],
  m6: [
    'ヴィゴはジョンの始末を部下に任せ、',
    'その場を去った。',
    '',
    'しかし、再びマーカスがジョンに手を貸す。',
  ],
  m7: [
    'ヴィゴが息子を殺され黙っているはずはなかった。',
    '',
    '彼はまず、ジョンに手を貸したマーカスを狙う。',
  ],
  m7_end: [
    '命辛々、動物病院へ。',
  ],
  ending: [
    'ジョンは一匹を引き取ると、',
    '自宅へと戻って行った。',
    '',
    '',
    'HOTLINE WICK',
  ],
};

/** 会話 */
export const DIALOGUES: Record<string, Dialogue> = {
  // ---------------------------------------------------------------- M1
  m1a1_intro: [
    line('narrator', '妻が死んで、五日が過ぎた。'),
    line('helen', '……あなたが悲しみに向き合えるように。'),
    line('helen', '愛してる、ジョン。'),
  ],
  daisy: [
    line('narrator', 'デイジーが足元にまとわりついてくる。'),
    line('john', '……ああ。分かってる。'),
  ],
  m1a1_car: [
    line('narrator', '一九六九年式マスタング。'),
    line('narrator', '直しても直しても、まだ足りない気がする。'),
  ],
  m1a1_photo: [
    line('narrator', '写真の中の彼女が笑っている。'),
    line('john', '……。'),
  ],
  m1a1_gas: [
    line('thug', 'いい車だ。いくらで売る。'),
    line('john', '売らない。'),
    line('thug', '何でも値段はつくもんだぜ、爺さん。'),
    line('john', 'この車は違う。'),
  ],

  m1a2_raid: [
    line('thug', 'よう。値段の話をしに来た。'),
    line('john', '……。'),
    line('thug', '断ったのはあんただ。'),
  ],
  m1a2_dog: [
    line('thug', '行くぞ。鍵も貰っていく。'),
    line('narrator', '犬が吠えた。'),
  ],
  m1a2_after: [
    line('narrator', '朝になった。'),
    line('narrator', '床に残っていたのは、車の消えた跡と、'),
    line('narrator', '乾いた血だけだった。'),
  ],

  m1a3_intro: [
    line('narrator', '地下室。コンクリートの床の、この一角だけが新しい。'),
    line('john', '……五年ぶりだ。'),
  ],
  m1a3_dig: [
    line('narrator', 'ハンマーで叩き割ると、油紙に包まれたものが出てきた。'),
    line('narrator', '銃。金貨。そして、黒いスーツ。'),
    line('john', '戻る。'),
  ],
  m1a3_aurelio: [
    line('aurelio', '……ジョン。何しに来た。'),
    line('john', '車を取り返す。'),
    line('aurelio', 'ヨセフ・タラソフだ。ヴィゴの息子。'),
    line('aurelio', 'あんた、あの犬のこと聞いたよ。'),
    line('john', 'そうか。'),
  ],

  // ---------------------------------------------------------------- M2
  m2a1_intro: [
    line('viggo', 'ジョン。息子のことは謝る。'),
    line('john', '……。'),
    line('viggo', '黙って切るな。ジョン。ジョン！'),
    line('narrator', '受話器を置いた。'),
    line('narrator', '玄関の外に、十二人の足音がある。'),
  ],
  m2a2_intro: [
    line('narrator', '二階から音がする。'),
  ],
  m2a3_outro: [
    line('viggo', '十二人送った。全員だ。'),
    line('viggo', '二百万ドル出す。ジョン・ウィックの首に。'),
  ],

  // ---------------------------------------------------------------- M3
  winston: [
    line('winston', 'ジョナサン。まさか君がここに現れるとは。'),
    line('john', '部屋を頼む。'),
    line('winston', '戻ったのか。'),
    line('john', '戻った。'),
    line('winston', '……ヨセフ・タラソフはレッド・サークルにいる。'),
    line('winston', '地下の浴場だ。'),
    line('winston', 'ひとつだけ言っておく。この館内では仕事をしない。'),
    line('winston', '例外はない。誰であっても。'),
  ],
  charon: [
    line('charon', 'おかえりなさいませ、ウィックさま。'),
    line('charon', '金貨をお持ちでしたら、何なりと。'),
  ],
  winston_again: [
    line('winston', 'まだここにいるのか。'),
    line('winston', '掟は掟だ。館内では何もするな。'),
  ],

  m3a2_intro: [
    line('narrator', '入口には、ヨセフの用心棒が立っている。'),
    line('narrator', '殺してしまえば、居場所は永遠に分からない。'),
  ],
  redcircle_bouncer: [
    line('john', 'ヨセフはどこだ。'),
    line('bouncer', '……し、知らねえ。'),
    line('john', 'もう一度聞く。'),
    line('bouncer', '下だ！　浴場だ！　いつも下にいる！'),
    line('john', '賢明だ。'),
    line('narrator', '奥の扉が開いた。'),
  ],
  m3a3_intro: [
    line('narrator', '湯気で視界が利かない。'),
    line('narrator', '相手も同じだ。'),
  ],
  m3a4_intro: [
    line('narrator', 'ダンスフロア。音が大きすぎる。'),
    line('narrator', '銃声は誰にも届かない。'),
  ],
  m3a5_iosef: [
    line('iosef', 'あんた、たかが犬だろ！'),
    line('iosef', 'たかが……犬じゃないか！'),
    line('narrator', 'ヨセフは人混みに紛れて消えた。'),
  ],

  // ---------------------------------------------------------------- M4
  winston_rules: [
    line('winston', '顔色が悪いな、ジョナサン。'),
    line('john', '休む。'),
    line('winston', 'ここでは安全だ。掟がある限りは。'),
    line('winston', '……だが、二百万ドルは大金だ。'),
  ],
  m4a1_intro: [
    line('narrator', 'ロビーで銃を抜けば、それで終わりだ。'),
    line('narrator', '掟を破った者に、この街の居場所はない。'),
  ],
  m4a2_perkins: [
    line('perkins', 'ごめんなさいね、ジョン。'),
    line('perkins', '二百万は、掟より重かった。'),
  ],
  m4a2_marcus: [
    line('narrator', '窓ガラスが割れた。'),
    line('narrator', '外から一発。狙いは、こちらではない。'),
    line('john', '……マーカス。'),
  ],
  m4a3_outro: [
    line('winston', '館内での殺しだ。分かっているな。'),
    line('winston', '……もっとも、破ったのは彼女の方だが。'),
    line('winston', '始末はこちらでつける。行け。'),
  ],

  // ---------------------------------------------------------------- M5
  marcus_lobby: [
    line('marcus', 'ジョン。'),
    line('john', 'さっきの弾は君か。'),
    line('marcus', 'さあな。'),
    line('marcus', 'ヴィゴの金と書類は教会の地下だ。'),
    line('marcus', 'あれを失えば、あの男は何者でもなくなる。'),
    line('john', '燃やす。'),
  ],
  m5a2_intro: [
    line('narrator', '教会。ステンドグラスから色が落ちてくる。'),
    line('narrator', '祈る者はもういない。'),
  ],
  m5a3_burn: [
    line('narrator', '書類。現金。写真。四十年ぶんの後ろ暗さ。'),
    line('john', '……全部だ。'),
    line('narrator', '火が回った。'),
  ],
  m5a4_caught: [
    line('viggo', '知っているか、ジョン。'),
    line('viggo', 'お前を最初に見た時、私は思った。'),
    line('viggo', '「この男は、意志そのものだ」と。'),
    line('viggo', '……車に轢かれても、まだ立とうとする。'),
    line('viggo', '始末しておけ。'),
  ],

  // ---------------------------------------------------------------- M6
  m6a1_intro: [
    line('narrator', '脇腹が痛む。スーツも銃も奪われている。'),
    line('narrator', '倉庫。出口は分からない。'),
    line('john', '……素手で十分だ。'),
  ],
  m6a1_marcus: [
    line('narrator', '遠くで一発。'),
    line('narrator', '目の前の男が崩れ落ちた。'),
    line('john', '借りができた。'),
  ],
  m6a2_iosef: [
    line('iosef', '来るなよ……来るなって言ってるだろ！'),
    line('iosef', '親父が守ってくれる！　俺は！'),
    line('john', 'お前の親父はもう来ない。'),
  ],
  m6a2_done: [
    line('narrator', '終わった。'),
    line('narrator', 'だが、何ひとつ戻ってはこなかった。'),
  ],

  // ---------------------------------------------------------------- M7
  m7a1_intro: [
    line('narrator', 'マーカスの家。灯りがついている。'),
    line('john', '……間に合え。'),
  ],
  m7a1_dead: [
    line('narrator', '間に合わなかった。'),
    line('john', '……すまない。'),
  ],
  m7a2_intro: [
    line('narrator', '雨。ヴィゴは水辺にいる。'),
    line('narrator', '最後まで、部下を前に立たせて。'),
  ],
  m7a3_viggo: [
    line('viggo', 'ジョン。'),
    line('viggo', 'お前と私は、同じ穴の底にいる。'),
    line('john', '違う。'),
    line('viggo', 'どこが違う。'),
    line('john', '俺には帰る家がある。'),
  ],
  m7a3_stabbed: [
    line('narrator', '刃が脇腹に入った。'),
    line('narrator', 'それでも、手は止まらなかった。'),
  ],
  m7a4_clinic: [
    line('narrator', '動物病院。無人の処置室。'),
    line('narrator', 'ステープラーで傷を留める。'),
    line('john', '……これでいい。'),
  ],
  m7a4_dog: [
    line('narrator', '檻の中から、こちらを見ている一匹がいる。'),
    line('john', '……行くか。'),
  ],
};

/** テストが「参照先が実在するか」を確かめるために使う */
export function dialogueIds(): string[] {
  return Object.keys(DIALOGUES);
}
