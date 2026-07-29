/**
 * 全バランス値の集約。
 * 手触りの調整はこのファイルだけを触れば済むようにする。
 * ワールド単位は「1 = 1px 相当」、時間はすべて秒。
 */

export const TUNING = {
  /**
   * 照準。
   * ポインタロックはカーソルをウィンドウ外へ逃がさないためだけに使い、
   * 狙うのはあくまで「カーソルのある位置」。
   */
  aim: {
    /** 感度倍率。1 で実カーソルと同じ移動量 */
    sensitivity: 1.0,
  },

  /** プレイヤー */
  player: {
    radius: 11,
    /** 通常移動速度 (px/s) */
    speed: 235,
    /** スーツガード中の移動速度倍率 */
    guardSpeedMul: 0.42,
    /** 右クリックをこの時間より長く押すと「投げる」ではなく「落とす」 */
    dropHoldTime: 0.2,
    /** 加速・減速。1 フレームで到達する割合ではなく指数減衰の係数 */
    accelSmoothing: 0.0005,
    /** 死亡後、リスタート入力を受け付けるまでの猶予 */
    deathInputDelay: 0.18,
    /**
     * 負傷中の移動速度倍率。
     * 車に轢かれた後・脇腹を刺された後の場面で使う。
     * ここを下げすぎると理不尽になるので、走れないが歩けるくらいに留める。
     */
    woundedSpeedMul: 0.66,
    /** 1 / 2 での持ち替えに掛かる時間 */
    swapTime: 0.16,
  },

  /** 防弾スーツ。素の被弾は即死なので、これが実質の HP */
  suit: {
    /** 最大耐久。ダメージ単位は weapons.ts の suitDamage */
    maxIntegrity: 100,
    /** 正面判定の半角（度）。この範囲内から来た弾のみ防ぐ */
    frontArcDeg: 62,
    /** ガード構え完了までの時間。これ以前の被弾は防げない */
    raiseTime: 0.12,
    /** 崩れ（ブレイク）してから再度構えられるまで */
    breakRecovery: 1.1,
    /** 崩れた直後の硬直 */
    breakStun: 0.35,
    /** エリア開始時に全回復するか（戦闘中の自然回復はしない） */
    restoreOnAreaStart: true,
  },

  /** 全行動を接続する共通硬直。専用の連携仕様は作らず、これだけで連続性を作る */
  recovery: {
    shoot: 0.0, // 射撃レートは武器側で管理
    melee: 0.22,
    pickup: 0.14,
    throw: 0.18,
    doorKick: 0.2,
    gunfuDeflect: 0.18,
    gunfuStrike: 0.2,
    disarm: 0.24,
    grab: 0.16,
    finish: 0.3,
    /** 硬直の何割を過ぎたら次の入力でキャンセルできるか */
    cancelAfter: 0.55,
  },

  /** ガンフー（近接での銃口逸らし・掴み・奪取） */
  gunfu: {
    /** これ以内の距離でガンフーが成立する */
    range: 34,
    /** 銃口逸らしが成立する角度の半角（度） */
    arcDeg: 75,
    /** 逸らされた敵の硬直 */
    deflectStun: 0.75,
    /** 打撃で敵が怯む時間 */
    strikeStun: 0.6,
    /** 転倒時間 */
    knockdownTime: 1.6,
    /** 怯み中の敵からのみ武器を奪える */
    disarmRequiresStun: true,
    /** 奪取時に予備マガジンを何本もらえるか */
    disarmSpareMags: 1,
    /** 打撃のノックバック */
    strikeKnockback: 210,
  },

  /**
   * とどめ。
   *
   * 一撃で終わらせず、馬乗りになって数回殴る。
   * その間こちらは完全に無防備なので、「今とどめを刺すか、
   * 後回しにして次の部屋へ行くか」という判断がここで生まれる。
   * 演出のためだけの間ではない。
   */
  finisher: {
    /** 通常の敵を仕留めるのに要する打撃回数 */
    hits: 3,
    /** ボスは長い。近接でしか倒せない相手なので、ここが山場になる */
    bossHits: 6,
    /** 打撃の間隔 */
    interval: 0.19,
    /** 最初の一撃までの溜め */
    windup: 0.16,
    /** 1 打ごとのカメラ揺れ */
    shake: 5.5,
    /** 1 打ごとのヒットストップ */
    hitStop: 0.05,
  },

  /** 人間盾。短時間のみで、数秒で振りほどかれる */
  humanShield: {
    /** 掴み継続時間の上限 */
    duration: 2.6,
    /** 掴み中の移動速度倍率 */
    moveSpeedMul: 0.45,
    /** 盾が受けられるダメージ量。超えると盾が死んで解除 */
    shieldHp: 3,
    /** 振りほどかれた後、同じ敵を再度掴めるまで */
    regrabCooldown: 1.2,
    /** 掴み中に投げ飛ばせるか（F） */
    canThrow: true,
    /** 投げ飛ばし速度 */
    throwSpeed: 430,
  },

  /** 弾丸（実体弾） */
  bullet: {
    radius: 2.4,
    /** 画面外・壁に当たらなくても消える最大寿命 */
    maxLife: 2.5,
    /** 高速弾のトンネリング防止のためのサブステップ最大距離 */
    maxStepDist: 6,
  },

  /** 投擲武器 */
  throwing: {
    speed: 620,
    /** 回転速度（見た目） */
    spin: 16,
    /** 命中時に与える気絶時間 */
    stunTime: 1.5,
    /** 刃物は即死、鈍器は気絶 */
    lethalIfBlade: true,
    /** 壁に当たった後に落ちて拾えるようになる */
    dropOnImpact: true,
  },

  /** 近接攻撃 */
  melee: {
    /** 素手のリーチ */
    fistRange: 30,
    fistArcDeg: 70,
  },

  /** ドア */
  door: {
    /**
     * キックが成立する距離（体の表面からの余裕）。
     * 専用キーは持たず、閉じたドアへ歩いてぶつかると蹴り開ける。
     * 「当たったら開く」感覚にしたいので、触れる手前で既に成立させる。
     */
    kickRange: 16,
    /**
     * ドアの方を向いていると見なす下限（-1..1 の内積）。
     * 0 に近いほど緩い。0.15 なら真横から 8 割ほどの角度までは開く。
     */
    kickFacing: 0.15,
    /** 蹴った後、同じドアで再び判定しないための待ち時間 */
    kickCooldown: 0.5,
    /** キックで吹き飛ぶ敵の距離判定（ドアの向こう側） */
    kickHitRange: 40,
    kickKnockback: 460,
    kickKnockdown: 1.8,
    /** キック音の伝播半径 */
    kickSoundRadius: 430,
    openSoundRadius: 140,
    /** ドアの開閉アニメ時間 */
    swingTime: 0.18,
  },

  /** 音の伝播。半径内の敵が調査行動を起こす */
  sound: {
    /** 壁 1 枚を挟むごとに半径に掛かる減衰 */
    wallAttenuation: 0.55,
    /** 遮蔽判定に使うレイの本数 */
    occlusionRays: 1,
    /** 足音（プレイヤーがダッシュ中のみ発生） */
    footstepRadius: 95,
    footstepInterval: 0.28,
  },

  /** 敵の共通パラメータ。難易度プリセットが一部を上書きする */
  enemy: {
    radius: 11,
    /** 巡回速度 */
    patrolSpeed: 78,
    /** 調査（音の方へ向かう）速度 */
    investigateSpeed: 120,
    /** 戦闘時の移動速度 */
    combatSpeed: 150,
    /**
     * 視界の距離。
     * ドット絵化で表示範囲が概ね 640x360 ワールド単位になったため、
     * 「画面外から一方的に撃たれる」ことがないよう
     * 視界と交戦距離を画面の縦半分（180）を意識した値まで詰めてある。
     */
    viewDistance: 320,
    /** 視界の半角（度） */
    viewArcDeg: 55,
    /** 至近距離は視界外でも気づく（背後に密着されたら分かる） */
    proximityAwareness: 26,
    /** 視認してから撃つまでの反応時間 */
    reactionTime: 0.34,
    /** 旋回速度 (rad/s) */
    turnSpeed: 7.0,
    /** 射撃のばらつき（度） */
    accuracySpreadDeg: 5.5,
    /** プレイヤーを見失ってから警戒解除までの時間 */
    loseSightTime: 4.5,
    /** 最後に見た位置まで来てから周囲を探す時間 */
    searchTime: 3.5,
    /** 調査行動中の到達判定距離 */
    arriveDist: 22,
    /** 死体を見つけたら警戒する距離 */
    corpseNoticeDist: 90,
    /** 戦闘中に保とうとする距離（近接敵以外） */
    preferredRange: 165,
    /** これより近いと後退する */
    tooCloseRange: 95,
    /** 重装敵の正面装甲が働く半角（度）。この範囲からの弾は弾かれる */
    heavyArmorArcDeg: 72,
    /** 重装敵の移動速度倍率 */
    heavySpeedMul: 0.72,
    /** 近接敵の突進速度倍率 */
    meleeChargeMul: 1.35,
    /** 連射武器のバースト弾数 */
    burstMin: 2,
    burstMax: 5,
    /** バースト間の休止 */
    burstPauseMin: 0.35,
    burstPauseMax: 0.8,
    /** 敵の近接攻撃の間隔 */
    meleeSwingInterval: 0.85,
    /** 敵の近接攻撃の振りかぶり時間。ここが視覚的な回避猶予になる */
    meleeWindup: 0.3,
    /** 敵の近接攻撃の間合い */
    meleeReach: 30,
    /**
     * 転倒した敵が這って逃げる速さ。
     * 遅いが確実に離れていくので、とどめを刺すなら追う必要がある。
     */
    crawlSpeed: 38,
    /** 這っている間、血の跡を落とす間隔 */
    crawlBleedInterval: 0.14,
  },

  /** 仲間への警戒伝達 */
  alert: {
    /** 発見した敵が叫ぶ。その伝播半径 */
    shoutRadius: 520,
    /** 叫びのクールダウン */
    shoutCooldown: 2.2,
    /** 伝達を受けた敵が持つ「プレイヤー位置」の鮮度 */
    infoFreshness: 5.0,
  },

  /** コンボ */
  combo: {
    /** この時間内に次の撃破をするとコンボ継続 */
    window: 3.0,
    /** コンボ 1 段あたりのスコア倍率加算 */
    multiplierStep: 0.25,
  },

  /** カメラ */
  camera: {
    /** 照準方向へどれだけ寄るか 0..1 */
    aimLead: 0.55,
    /** 寄り幅の上限 (px)。視界の狭さを向いている方向で補う */
    aimLeadMax: 78,
    /** 追従の指数減衰係数 */
    smoothing: 0.0000015,
    /** 通常ズーム */
    zoom: 1.0,
    /**
     * 見渡し（Shift）のズーム。
     *
     * ステージ全体が見えてしまうと、その一瞬で敵の配置がすべて分かり、
     * 部屋を覗きながら進むという遊びが丸ごと消える。
     * ここは「いつもより少し遠くまで見える」程度に留める。
     */
    overviewZoom: 0.66,
    /** ズーム遷移の速さ */
    zoomSmoothing: 0.0002,
    /** シェイクの減衰 */
    shakeDecay: 7.5,
    shakeMax: 26,
  },

  /** 演出 */
  fx: {
    // 一撃で死ぬゲームなので、死の重さは血の量でしか出せない。
    // 参考にしている見た目でも、血は人物より大きく描かれている
    bloodParticles: 22,
    glassParticles: 14,
    casingLife: 6.0,
    bloodPoolLife: 999,
    /** ヒットストップ（秒）。効きすぎるとテンポを殺すので控えめ */
    hitStopKill: 0.045,
    hitStopFinish: 0.09,
  },
} as const;

export type Tuning = typeof TUNING;

/** ランタイムで書き換え可能なコピー（デバッグ調整用） */
export const T: DeepMutable<Tuning> = structuredClone(TUNING) as DeepMutable<Tuning>;

export type DeepMutable<Q> = {
  -readonly [K in keyof Q]: Q[K] extends object ? DeepMutable<Q[K]> : Q[K];
};
